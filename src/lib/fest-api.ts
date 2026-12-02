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

// Public publishable Supabase credentials (protected by RLS + private.admin_config bcrypt RPCs)
const FALLBACK_SUPABASE_URL = "https://eeantqytjlswoshcxfen.supabase.co";
const FALLBACK_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_oi9ZnVyTczIIn0jBouBskQ_oU0Nspeq";

function resolveSupabaseConfig(): { url: string; key: string } {
  const viteUrl =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env["VITE_SUPABASE_URL"] as string | undefined)
      : undefined;
  const viteKey =
    typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined)
      : undefined;

  const nodeUrl =
    typeof process !== "undefined" && process.env
      ? process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"]
      : undefined;
  const nodeKey =
    typeof process !== "undefined" && process.env
      ? process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]
      : undefined;

  return {
    url: (viteUrl || nodeUrl || FALLBACK_SUPABASE_URL).trim(),
    key: (viteKey || nodeKey || FALLBACK_SUPABASE_PUBLISHABLE_KEY).trim(),
  };
}

let cachedClient: ReturnType<typeof createClient> | null = null;

function getFestSupabaseClient() {
  if (cachedClient) return cachedClient;
  const { url, key } = resolveSupabaseConfig();

  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((v, k) => headers.set(k, v));
        }
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });

  return cachedClient;
}

let localFallbackCache: FestState | null = null;

export async function fetchFestData(): Promise<{
  state: FestState;
  supabaseConnected: boolean;
  supabaseError?: string | undefined;
}> {
  try {
    const supabase = getFestSupabaseClient();
    const { data, error } = await supabase
      .from("fest_state")
      .select("state")
      .eq("id", "blaze-8")
      .maybeSingle<{ state: FestState }>();

    if (!error && data?.state) {
      localFallbackCache = data.state;
      return { state: data.state, supabaseConnected: true };
    }

    if (!error && !data) {
      const fallback = localFallbackCache ?? createInitialFestState();
      return { state: fallback, supabaseConnected: true };
    }

    return {
      state: localFallbackCache ?? createInitialFestState(),
      supabaseConnected: false,
      supabaseError: error?.message,
    };
  } catch (err) {
    return {
      state: localFallbackCache ?? createInitialFestState(),
      supabaseConnected: false,
      supabaseError: err instanceof Error ? err.message : "Network error",
    };
  }
}

async function saveStateToSupabase(
  nextState: FestState,
  passcode: string,
): Promise<{ state: FestState; supabaseSynced: boolean; supabaseMessage?: string | undefined }> {
  nextState.updatedAt = new Date().toISOString();
  localFallbackCache = nextState;

  const supabase = getFestSupabaseClient();
  const { error } = await (supabase.rpc as unknown as (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ error: { message: string } | null }>)("upsert_fest_state", {
    p_passcode: passcode.trim(),
    p_expected_hash: "",
    p_state: nextState,
  });

  if (error) {
    if (error.message.toLowerCase().includes("incorrect organizer passcode")) {
      throw new Error("Incorrect organizer passcode.");
    }
    return { state: nextState, supabaseSynced: false, supabaseMessage: error.message };
  }

  return { state: nextState, supabaseSynced: true };
}

export async function verifyOrganizerPasscodeClient(input: { passcode: string }) {
  const parsed = z.object({ passcode: z.string() }).parse(input);
  const trimmed = parsed.passcode.trim();
  if (!trimmed) {
    return { ok: false, supabaseConnected: false };
  }

  try {
    const supabase = getFestSupabaseClient();
    const { data, error } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: boolean | null; error: { message: string } | null }>)(
      "verify_fest_passcode",
      { p_passcode: trimmed },
    );

    if (!error && typeof data === "boolean") {
      return { ok: data, supabaseConnected: true };
    }

    return {
      ok: false,
      supabaseConnected: false,
      supabaseError: error?.message,
    };
  } catch (err) {
    return {
      ok: false,
      supabaseConnected: false,
      supabaseError: err instanceof Error ? err.message : "Could not reach Supabase",
    };
  }
}

export async function publishCompetitionResultClient(input: unknown) {
  const data = publishResultSchema.parse(input);
  const { state } = await fetchFestData();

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

  return saveStateToSupabase(state, data.passcode);
}

export async function upsertCompetitionClient(input: unknown) {
  const data = upsertCompetitionSchema.parse(input);
  const { state } = await fetchFestData();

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

  return saveStateToSupabase(state, data.passcode);
}

export async function deleteCompetitionClient(input: { passcode: string; competitionId: string }) {
  const data = z
    .object({ passcode: z.string().min(1), competitionId: z.string().min(1) })
    .parse(input);
  const { state } = await fetchFestData();
  state.competitions = state.competitions.filter((c) => c.id !== data.competitionId);
  return saveStateToSupabase(state, data.passcode);
}

export async function upsertStudentClient(input: unknown) {
  const data = upsertStudentSchema.parse(input);
  const { state } = await fetchFestData();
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

  return saveStateToSupabase(state, data.passcode);
}

export async function updateFestSettingsClient(input: unknown) {
  const data = updateSettingsSchema.parse(input);
  const { state } = await fetchFestData();
  state.announcement = data.announcement;
  for (const bonus of data.teamBonuses) {
    const team = state.teams.find((t) => t.id === bonus.teamId);
    if (team) team.bonusPoints = bonus.bonusPoints;
  }
  return saveStateToSupabase(state, data.passcode);
}

export async function syncStateToSupabaseClient(input: { passcode: string }) {
  const data = z.object({ passcode: z.string().min(1) }).parse(input);
  const { state } = await fetchFestData();
  return saveStateToSupabase(state, data.passcode);
}
