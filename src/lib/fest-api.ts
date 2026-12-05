import { createClient } from "@supabase/supabase-js";
import { createInitialFestState, type FestState, type PlacementWinner } from "./fest-data";

// Public publishable Supabase credentials (protected by RLS + private schema bcrypt RPCs)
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

export function getFestSupabaseClient() {
  if (cachedClient) return cachedClient;
  const { url, key } = resolveSupabaseConfig();

  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: {
      params: {
        eventsPerSecond: 20,
      },
    },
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
        // Prevent intermediate browser/CDN caching on REST reads so results are always fresh
        headers.set("cache-control", "no-cache");
        return fetch(input, { ...init, headers });
      },
    },
  });

  return cachedClient;
}

type RpcCaller = <T>(
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: T | null; error: { message: string } | null }>;

function callRpc<T>(fn: string, args: Record<string, unknown>) {
  const supabase = getFestSupabaseClient();
  return (supabase.rpc as unknown as RpcCaller)<T>(fn, args);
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

// ================= AUTHENTICATION & PORTAL API =================

export interface PortalAuthResult {
  ok: boolean;
  username?: string;
  role?: "admin" | "judge1" | "judge2";
  displayName?: string;
  error?: string;
}

export async function portalLoginClient(identifier: string, password: string): Promise<PortalAuthResult> {
  const { data, error } = await callRpc<PortalAuthResult>("portal_login", {
    p_identifier: identifier.trim(),
    p_password: password.trim(),
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return data ?? { ok: false, error: "Unable to verify credentials." };
}

// ================= JUDGE PORTAL API =================

export interface JudgeScoreInput {
  entryKey: string;
  label: string;
  studentCode?: string | undefined;
  studentCodes?: string[] | undefined;
  teamId: string | null;
  mark: number;
}

export interface JudgeSubmissionRecord {
  scores: JudgeScoreInput[];
  submittedAt: string;
}

export interface JudgeDashboardResponse {
  judgeNo: 1 | 2;
  displayName: string;
  submissions: Record<string, JudgeSubmissionRecord>;
  codeLetters?: Record<string, Record<string, string>>;
}

export async function fetchJudgeDashboardClient(
  identifier: string,
  password: string,
): Promise<JudgeDashboardResponse> {
  const { data, error } = await callRpc<JudgeDashboardResponse>("get_judge_dashboard", {
    p_identifier: identifier.trim(),
    p_password: password.trim(),
  });
  if (error || !data) {
    throw new Error(error?.message || "Failed to load Judge Portal");
  }
  return data;
}

export async function submitJudgeEvaluationClient(input: {
  identifier: string;
  password: string;
  competitionId: string;
  scores: JudgeScoreInput[];
}): Promise<{ ok: boolean; judgeNo: number; bothJudgesCompleted: boolean }> {
  const { data, error } = await callRpc<{
    ok: boolean;
    judgeNo: number;
    bothJudgesCompleted: boolean;
  }>("submit_judge_evaluation", {
    p_identifier: input.identifier.trim(),
    p_password: input.password.trim(),
    p_competition_id: input.competitionId,
    p_scores: input.scores,
  });

  if (error || !data) {
    throw new Error(error?.message || "Could not submit evaluation");
  }
  return data;
}

// ================= ADMIN DASHBOARD API =================

export interface ScoreBreakdownRow {
  entryKey: string;
  label: string;
  studentCode?: string | null;
  studentCodes?: string[] | null;
  teamId: string | null;
  j1Mark: number;
  j2Mark: number;
  totalMark: number;
  avgMark: number;
  rank: number;
  points: number;
}

export interface AdminCompetitionResult {
  placements: PlacementWinner[];
  breakdown: ScoreBreakdownRow[];
  judgeLocked: boolean;
  savedInAdmin: boolean;
  published: boolean;
  notes?: string | null;
  updatedAt?: string;
  publishedAt?: string | null;
}

export interface JudgeCompletionStatus {
  judge1Submitted: boolean;
  judge1At?: string | null;
  judge2Submitted: boolean;
  judge2At?: string | null;
}

export interface AdminDashboardResponse {
  displayName: string;
  results: Record<string, AdminCompetitionResult>;
  judgeStatus: Record<string, JudgeCompletionStatus>;
  codeLetters?: Record<string, Record<string, string>>;
}

export async function fetchAdminDashboardClient(
  identifier: string,
  password: string,
): Promise<AdminDashboardResponse> {
  const { data, error } = await callRpc<AdminDashboardResponse>("get_admin_dashboard", {
    p_identifier: identifier.trim(),
    p_password: password.trim(),
  });
  if (error || !data) {
    throw new Error(error?.message || "Failed to load Admin Dashboard");
  }
  return data;
}

export async function adminSaveResultClient(input: {
  identifier: string;
  password: string;
  competitionId: string;
  notes?: string;
}): Promise<{ ok: boolean; savedAt: string }> {
  const { data, error } = await callRpc<{ ok: boolean; savedAt: string }>("admin_save_result", {
    p_identifier: input.identifier.trim(),
    p_password: input.password.trim(),
    p_competition_id: input.competitionId,
    p_notes: input.notes ?? "",
  });
  if (error || !data) {
    throw new Error(error?.message || "Failed to save in Admin Dashboard");
  }
  return data;
}

export async function adminPublishResultClient(input: {
  identifier: string;
  password: string;
  competitionId: string;
  notes?: string;
}): Promise<{ ok: boolean; publishedAt: string }> {
  const { data, error } = await callRpc<{ ok: boolean; publishedAt: string }>(
    "admin_publish_result",
    {
      p_identifier: input.identifier.trim(),
      p_password: input.password.trim(),
      p_competition_id: input.competitionId,
      p_notes: input.notes ?? "",
    },
  );
  if (error || !data) {
    throw new Error(error?.message || "Failed to publish live result");
  }
  return data;
}

export async function adminUpdateAnnouncementClient(input: {
  identifier: string;
  password: string;
  announcement: string;
}): Promise<{ ok: boolean }> {
  const { data, error } = await callRpc<{ ok: boolean }>("admin_update_announcement", {
    p_identifier: input.identifier.trim(),
    p_password: input.password.trim(),
    p_announcement: input.announcement,
  });
  if (error || !data) {
    throw new Error(error?.message || "Failed to update announcement");
  }
  return data;
}

export async function adminSaveOffstageScoresClient(input: {
  identifier: string;
  password: string;
  competitionId: string;
  scores: JudgeScoreInput[];
  notes?: string;
}): Promise<{ ok: boolean; savedAt: string }> {
  const { data, error } = await callRpc<{ ok: boolean; savedAt: string }>(
    "admin_save_offstage_scores",
    {
      p_identifier: input.identifier.trim(),
      p_password: input.password.trim(),
      p_competition_id: input.competitionId,
      p_scores: input.scores,
      p_notes: input.notes ?? "",
    },
  );
  if (error || !data) {
    throw new Error(error?.message || "Failed to save Off-Stage scores");
  }
  return data;
}

export async function adminResetOffstageResultClient(input: {
  identifier: string;
  password: string;
  competitionId: string;
}): Promise<{ ok: boolean; resetAt: string }> {
  const { data, error } = await callRpc<{ ok: boolean; resetAt: string }>(
    "admin_reset_offstage_result",
    {
      p_identifier: input.identifier.trim(),
      p_password: input.password.trim(),
      p_competition_id: input.competitionId,
    },
  );
  if (error || !data) {
    throw new Error(error?.message || "Failed to reset Off-Stage competition");
  }
  return data;
}

export async function adminSaveCodeLettersClient(input: {
  identifier: string;
  password: string;
  competitionId: string;
  codeMap: Record<string, string>;
}): Promise<{ ok: boolean; generatedAt: string }> {
  const { data, error } = await callRpc<{ ok: boolean; generatedAt: string }>(
    "admin_save_code_letters",
    {
      p_identifier: input.identifier.trim(),
      p_password: input.password.trim(),
      p_competition_id: input.competitionId,
      p_code_map: input.codeMap,
    },
  );
  if (error || !data) {
    throw new Error(error?.message || "Failed to save Code Letters");
  }
  return data;
}
