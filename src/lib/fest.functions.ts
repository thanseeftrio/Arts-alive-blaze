import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  createInitialFestState,
  publishResultSchema,
  updateSettingsSchema,
  upsertCompetitionSchema,
  upsertStudentSchema,
  type FestState,
} from "./fest-data";

let memoryStateCache: FestState | null = null;

function getExpectedPasscode(): string {
  return (process.env["ADMIN_PASSCODE"] || "blaze8").trim();
}

function assertPasscode(passcode: string) {
  if (passcode.trim() !== getExpectedPasscode()) {
    throw new Error("Incorrect organizer passcode.");
  }
}

function createSupabaseFestClient() {
  const url = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

async function readLocalState(): Promise<FestState | null> {
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const storePath = path.resolve(process.cwd(), "data", "fest-state.json");
    const raw = await fs.readFile(storePath, "utf8");
    const parsed = JSON.parse(raw) as FestState;
    if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.competitions)) {
      memoryStateCache = parsed;
      return parsed;
    }
  } catch {
    // Fallback to in-memory cache in serverless/edge environments
  }
  return memoryStateCache;
}

async function writeLocalState(state: FestState): Promise<void> {
  memoryStateCache = state;
  try {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const storePath = path.resolve(process.cwd(), "data", "fest-state.json");
    await fs.mkdir(path.dirname(storePath), { recursive: true });
    await fs.writeFile(storePath, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Ignore read-only filesystem errors in edge runtimes when Supabase is used
  }
}

async function loadStateWithStatus(): Promise<{
  state: FestState;
  supabaseConnected: boolean;
  supabaseError?: string;
}> {
  const supabase = createSupabaseFestClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("fest_state")
        .select("state")
        .eq("id", "blaze-8")
        .maybeSingle();

      if (!error && data?.state) {
        const remoteState = data.state as FestState;
        await writeLocalState(remoteState);
        return { state: remoteState, supabaseConnected: true };
      }

      if (!error && !data) {
        const local = (await readLocalState()) ?? createInitialFestState();
        await writeLocalState(local);
        return { state: local, supabaseConnected: true };
      }

      if (error) {
        const local = (await readLocalState()) ?? createInitialFestState();
        await writeLocalState(local);
        return {
          state: local,
          supabaseConnected: false,
          supabaseError: error.message,
        };
      }
    } catch (err) {
      const local = (await readLocalState()) ?? createInitialFestState();
      await writeLocalState(local);
      return {
        state: local,
        supabaseConnected: false,
        supabaseError: err instanceof Error ? err.message : "Unable to reach Supabase",
      };
    }
  }

  const local = (await readLocalState()) ?? createInitialFestState();
  await writeLocalState(local);
  return { state: local, supabaseConnected: false };
}

async function persistState(
  nextState: FestState,
  passcode: string,
): Promise<{ state: FestState; supabaseSynced: boolean; supabaseMessage?: string }> {
  nextState.updatedAt = new Date().toISOString();
  await writeLocalState(nextState);

  const supabase = createSupabaseFestClient();
  if (!supabase) {
    return { state: nextState, supabaseSynced: false, supabaseMessage: "Supabase URL/key not configured." };
  }

  try {
    const { error } = await supabase.rpc("upsert_fest_state", {
      p_passcode: passcode,
      p_expected_hash: "",
      p_state: nextState,
    });
    if (error) {
      return { state: nextState, supabaseSynced: false, supabaseMessage: error.message };
    }
    return { state: nextState, supabaseSynced: true };
  } catch (err) {
    return {
      state: nextState,
      supabaseSynced: false,
      supabaseMessage: err instanceof Error ? err.message : "Supabase sync failed",
    };
  }
}

export const getFestData = createServerFn({ method: "GET" }).handler(async () => {
  return loadStateWithStatus();
});

export const verifyOrganizerPasscode = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ passcode: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const ok = data.passcode.trim() === getExpectedPasscode();
    const status = await loadStateWithStatus();
    return {
      ok,
      supabaseConnected: status.supabaseConnected,
      supabaseError: status.supabaseError,
    };
  });

export const publishCompetitionResult = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => publishResultSchema.parse(input))
  .handler(async ({ data }) => {
    assertPasscode(data.passcode);
    const { state } = await loadStateWithStatus();

    const idx = state.competitions.findIndex((c) => c.id === data.competitionId);
    if (idx === -1) throw new Error("Competition not found.");

    const existing = state.competitions[idx]!;
    state.competitions[idx] = {
      ...existing,
      status: data.status,
      placements: data.placements,
      notes: data.notes,
      publishedAt: data.status === "published" ? new Date().toISOString() : existing.publishedAt,
    };

    return persistState(state, data.passcode);
  });

export const upsertCompetition = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => upsertCompetitionSchema.parse(input))
  .handler(async ({ data }) => {
    assertPasscode(data.passcode);
    const { state } = await loadStateWithStatus();

    const slug =
      data.id && data.id.length > 0
        ? data.id
        : `${data.zone}-${data.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")}-${Date.now().toString(36).slice(-4)}`;

    const existingIdx = state.competitions.findIndex((c) => c.id === slug);
    if (existingIdx >= 0) {
      const prev = state.competitions[existingIdx]!;
      state.competitions[existingIdx] = {
        ...prev,
        name: data.name,
        zone: data.zone,
        stage: data.stage,
        isGroup: data.isGroup,
        participants: data.participants,
      };
    } else {
      state.competitions.push({
        id: slug,
        name: data.name,
        zone: data.zone,
        stage: data.stage,
        isGroup: data.isGroup,
        participants: data.participants,
        status: "upcoming",
        placements: [],
      });
    }

    return persistState(state, data.passcode);
  });

export const deleteCompetition = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ passcode: z.string().min(1), competitionId: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data }) => {
    assertPasscode(data.passcode);
    const { state } = await loadStateWithStatus();
    state.competitions = state.competitions.filter((c) => c.id !== data.competitionId);
    return persistState(state, data.passcode);
  });

export const upsertStudent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => upsertStudentSchema.parse(input))
  .handler(async ({ data }) => {
    assertPasscode(data.passcode);
    const { state } = await loadStateWithStatus();
    const idx = state.students.findIndex((s) => s.code.toLowerCase() === data.code.toLowerCase());

    const record = {
      code: data.code.toUpperCase(),
      name: data.name,
      shortName: data.shortName,
      zone: data.zone,
      teamId: data.teamId && data.teamId.length > 0 ? data.teamId : null,
    };

    if (idx >= 0) {
      state.students[idx] = record;
    } else {
      state.students.push(record);
      state.students.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    }

    return persistState(state, data.passcode);
  });

export const updateFestSettings = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => updateSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    assertPasscode(data.passcode);
    const { state } = await loadStateWithStatus();
    state.announcement = data.announcement;
    for (const bonus of data.teamBonuses) {
      const team = state.teams.find((t) => t.id === bonus.teamId);
      if (team) team.bonusPoints = bonus.bonusPoints;
    }
    return persistState(state, data.passcode);
  });

export const syncStateToSupabase = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ passcode: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => {
    assertPasscode(data.passcode);
    const { state } = await loadStateWithStatus();
    return persistState(state, data.passcode);
  });
