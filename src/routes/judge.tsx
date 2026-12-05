import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Hash,
  Lock,
  LogOut,
  Scale,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  fetchJudgeDashboardClient,
  portalLoginClient,
  submitJudgeEvaluationClient,
  type JudgeScoreInput,
} from "@/lib/fest-api";
import {
  getEvaluatableEntries,
  getZoneLabel,
  sortEntriesByCodeLetter,
  type ZoneId,
} from "@/lib/fest-data";
import { useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/judge")({
  head: () => ({
    meta: [
      { title: "Judge Evaluation Portal — Arts alive Blaze 8.0" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: JudgePortalPage,
});

interface SavedJudgeAuth {
  identifier: string;
  password: string;
  displayName: string;
  role: "judge1" | "judge2";
}

const JUDGE_STORAGE_KEY = "blaze8_judge_session_v2";

function JudgePortalPage() {
  const { state } = useFestData();
  const queryClient = useQueryClient();

  // Stage-only competitions for Judge Portal (Off-Stage is entered directly by Admin)
  const stageCompetitions = state.competitions.filter((c) => c.stage === "stage");

  const [session, setSession] = useState<SavedJudgeAuth | null>(null);
  const [identifierInput, setIdentifierInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [zoneFilter, setZoneFilter] = useState<ZoneId | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "submitted">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCompId, setSelectedCompId] = useState<string>(
    stageCompetitions[0]?.id ?? "",
  );

  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(JUDGE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedJudgeAuth;
        if (
          parsed.identifier &&
          parsed.password &&
          (parsed.role === "judge1" || parsed.role === "judge2")
        ) {
          setSession(parsed);
        }
      }
    } catch {
      // Ignore corrupted session
    }
  }, []);

  const dashboardQuery = useQuery({
    queryKey: ["judge-dashboard", session?.identifier],
    queryFn: () => fetchJudgeDashboardClient(session!.identifier, session!.password),
    enabled: Boolean(session),
    refetchInterval: 4_000,
  });

  const submissions = dashboardQuery.data?.submissions ?? {};
  const allCodeLetters = dashboardQuery.data?.codeLetters ?? {};

  const selectedComp =
    stageCompetitions.find((c) => c.id === selectedCompId) ?? stageCompetitions[0];

  const compCodeMap = selectedComp ? allCodeLetters[selectedComp.id] : undefined;
  const hasCodeLetters = Boolean(compCodeMap && Object.keys(compCodeMap).length > 0);

  const rawEntries = selectedComp ? getEvaluatableEntries(selectedComp, state) : [];
  // Sort strictly A -> B -> C -> D when Code Letters have been generated!
  const entries = sortEntriesByCodeLetter(rawEntries, compCodeMap);
  const existingSubmission = selectedComp ? submissions[selectedComp.id] : undefined;

  useEffect(() => {
    if (!selectedComp) return;
    const sub = submissions[selectedComp.id];
    if (sub) {
      const lockedMap: Record<string, string> = {};
      for (const s of sub.scores) {
        lockedMap[s.entryKey] = String(s.mark);
      }
      setMarksDraft(lockedMap);
    } else {
      setMarksDraft((prev) => {
        const next: Record<string, string> = {};
        for (const entry of getEvaluatableEntries(selectedComp, state)) {
          next[entry.entryKey] = prev[entry.entryKey] ?? "";
        }
        return next;
      });
    }
  }, [selectedComp?.id, Boolean(existingSubmission)]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await portalLoginClient(identifierInput, passwordInput);
      if (!res.ok || !res.role) {
        toast.error(res.error || "Invalid judge username or password.");
        return;
      }
      if (res.role === "admin") {
        toast.error("This is an Organizer account. Please sign in at /admin instead.");
        return;
      }
      const nextSession: SavedJudgeAuth = {
        identifier: identifierInput.trim(),
        password: passwordInput.trim(),
        displayName: res.displayName || (res.role === "judge1" ? "Judge 1" : "Judge 2"),
        role: res.role,
      };
      setSession(nextSession);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(JUDGE_STORAGE_KEY, JSON.stringify(nextSession));
      }
      setPasswordInput("");
      toast.success(`Signed in as ${nextSession.displayName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    setSession(null);
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(JUDGE_STORAGE_KEY);
    }
    toast.info("Signed out of Judge Portal");
  };

  const validateAndPrepareScores = (): JudgeScoreInput[] | null => {
    if (!selectedComp) return null;
    const prepared: JudgeScoreInput[] = [];
    for (const entry of entries) {
      const codeTag = compCodeMap?.[entry.entryKey];
      const displayRef = codeTag ? `Code ${codeTag} (${entry.label})` : entry.label;
      const raw = (marksDraft[entry.entryKey] ?? "").trim();
      if (raw === "") {
        toast.error(`Please enter marks (0–10) for ${displayRef} (enter 0 if absent).`);
        return null;
      }
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > 10) {
        toast.error(`Invalid mark "${raw}" for ${displayRef}. Marks must be between 0 and 10.`);
        return null;
      }
      prepared.push({
        entryKey: entry.entryKey,
        label: entry.label,
        studentCode: entry.studentCode,
        studentCodes: entry.studentCodes,
        teamId: entry.teamId,
        mark: Math.round(num * 100) / 100,
      });
    }
    return prepared;
  };

  const handleOpenConfirm = (e: FormEvent) => {
    e.preventDefault();
    if (existingSubmission) return;
    const valid = validateAndPrepareScores();
    if (!valid) return;
    setConfirmOpen(true);
  };

  const handleFinalSubmit = async () => {
    if (!session || !selectedComp) return;
    const scores = validateAndPrepareScores();
    if (!scores) return;

    setSubmitting(true);
    try {
      const res = await submitJudgeEvaluationClient({
        identifier: session.identifier,
        password: session.password,
        competitionId: selectedComp.id,
        scores,
      });
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["judge-dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["fest-data"] });
      toast.success(
        res.bothJudgesCompleted
          ? "Marks locked! Both judges have completed — 1st, 2nd & 3rd automatically nominated in Admin Dashboard!"
          : "Marks submitted and permanently locked!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  // ================= LOGIN GATE =================
  if (!session) {
    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-[88vh] max-w-md flex-col justify-center px-5 pt-28 pb-24"
      >
        <div className="rounded-3xl border border-primary/30 bg-card p-8 shadow-2xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary">
            <Scale className="h-7 w-7" />
          </div>
          <p className="mt-4 text-center text-xs font-bold uppercase tracking-widest text-primary">
            Arts alive — Blaze 8.0
          </p>
          <h1 className="font-display mt-1 text-center text-4xl uppercase">
            Stage Judge Portal
          </h1>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Sign in with your assigned Judge 1 or Judge 2 credentials to evaluate On-Stage
            competitions in Code Letter order (A, B, C...) out of 10 marks.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Judge Username / ID
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifierInput}
                onChange={(e) => setIdentifierInput(e.target.value)}
                placeholder="judge1 or judge2"
                className="mt-1.5 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter judge password"
                className="mt-1.5 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-full py-5 font-semibold"
            >
              {authBusy ? "Authenticating..." : "Sign In to Stage Judge Desk"}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            Chief Organizer?{" "}
            <Link to="/admin" className="font-semibold text-primary underline underline-offset-4">
              Open Admin Dashboard →
            </Link>
          </p>
        </div>
      </main>
    );
  }

  const submittedStageCount = stageCompetitions.filter((c) => Boolean(submissions[c.id])).length;
  const filteredCompetitions = stageCompetitions.filter((c) => {
    if (zoneFilter !== "all" && c.zone !== zoneFilter) return false;
    const isSub = Boolean(submissions[c.id]);
    if (statusFilter === "pending" && isSub) return false;
    if (statusFilter === "submitted" && !isSub) return false;
    if (!searchQuery.trim()) return true;
    return c.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const previewRows = entries
    .map((entry) => {
      const val = Number(marksDraft[entry.entryKey]);
      return {
        entry,
        codeLetter: compCodeMap?.[entry.entryKey],
        mark:
          Number.isFinite(val) && (marksDraft[entry.entryKey] ?? "").trim() !== "" ? val : null,
      };
    })
    .filter((r) => r.mark !== null && r.mark > 0)
    .sort((a, b) => (b.mark ?? 0) - (a.mark ?? 0));

  return (
    <main id="main-content" className="mx-auto max-w-[1650px] px-5 pt-32 pb-28 md:px-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-primary/25 bg-card p-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <Scale className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-primary/20 px-2.5 py-0.5 text-xs font-bold uppercase text-primary">
                {session.role === "judge1" ? "Judge 1" : "Judge 2"} · Stage Programmes
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Live Code Sync
              </span>
            </div>
            <h1 className="font-display mt-0.5 text-3xl uppercase sm:text-4xl">
              {dashboardQuery.data?.displayName ?? session.displayName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-2xl border border-border bg-background/60 px-4 py-2 text-xs">
            <span className="text-muted-foreground">Stage Events Evaluated: </span>
            <strong className="font-display text-lg text-primary">{submittedStageCount}</strong>
            <span className="text-muted-foreground"> / {stageCompetitions.length}</span>
          </div>
          <Button variant="outline" size="sm" className="rounded-full" onClick={handleLogout}>
            <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign Out
          </Button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[380px_1fr]">
        {/* Stage Competition Selector */}
        <aside className="rounded-3xl border border-border bg-card p-5">
          <h2 className="font-display text-2xl uppercase">Stage Competitions</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Showing On-Stage programmes ({stageCompetitions.length}). Off-Stage results are managed
            directly by the Organizer.
          </p>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search stage competition..."
              className="w-full rounded-full border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(["all", "higher", "upper", "lower", "kids", "general"] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
                  zoneFilter === z
                    ? "bg-primary text-primary-foreground"
                    : "border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {z}
              </button>
            ))}
          </div>

          <div className="mt-2 flex gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "pending", label: "Pending" },
                { id: "submitted", label: "Locked ✓" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`flex-1 rounded-xl py-1.5 text-xs font-semibold ${
                  statusFilter === st.id
                    ? "border border-primary/40 bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {filteredCompetitions.map((comp) => {
              const isLocked = Boolean(submissions[comp.id]);
              const codesReady = Boolean(
                allCodeLetters[comp.id] && Object.keys(allCodeLetters[comp.id]!).length > 0,
              );
              const isActive = selectedComp?.id === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setSelectedCompId(comp.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition-colors ${
                    isActive
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-background/50 text-foreground/85 hover:border-primary/40"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold">{comp.name}</p>
                    <span className="text-xs text-muted-foreground">
                      {getZoneLabel(comp.zone)}
                      {codesReady ? " · Codes A–Z Ready" : ""}
                    </span>
                  </div>
                  {isLocked ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-amber-300">
                      <Clock className="h-3 w-3" /> Open
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Evaluation Sheet */}
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl">
          {!selectedComp ? (
            <p className="text-muted-foreground">Select a stage competition to evaluate.</p>
          ) : (
            <form onSubmit={handleOpenConfirm}>
              {/* Sheet Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                      {getZoneLabel(selectedComp.zone)}
                    </span>
                    <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                      Stage Program
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                      <Users className="h-3 w-3" />{" "}
                      {selectedComp.isGroup ? "Group Ensemble" : "Individual"}
                    </span>
                    {hasCodeLetters && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                        <Hash className="h-3 w-3" /> Ordered by Code Letter (A → Z)
                      </span>
                    )}
                  </div>
                  <h2 className="font-display mt-3 text-4xl uppercase sm:text-5xl">
                    {selectedComp.name}
                  </h2>
                </div>

                <div className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-right">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-primary">
                    Scoring Standard
                  </span>
                  <span className="font-display text-2xl text-foreground">Marks out of 10</span>
                  <span className="block text-[11px] text-muted-foreground">
                    1st = 10 pts · 2nd = 7 pts · 3rd = 4 pts
                  </span>
                </div>
              </div>

              {/* Code Letter Status Banner */}
              {!existingSubmission && !hasCodeLetters && (
                <div className="mt-5 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs text-primary">
                  <strong>Note:</strong> Stage Code Letters (A, B, C...) have not been generated by
                  the Organizer yet. As soon as the Organizer generates Code Letters on the Call
                  List, this sheet automatically re-orders <strong>A → B → C</strong> in real time!
                </div>
              )}

              {/* Locked Notice or Instructions */}
              {existingSubmission ? (
                <div className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-semibold text-emerald-300">
                      Final Evaluation Submitted & Permanently Locked
                    </p>
                    <p className="mt-0.5 text-xs opacity-90">
                      Submitted on {new Date(existingSubmission.submittedAt).toLocaleString()}. Marks
                      are final and cannot be modified.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-100">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                  <div>
                    <p className="font-semibold text-amber-300">
                      Evaluate Performers in Stage Order ({hasCodeLetters ? "Code A, B, C..." : "0–10 Marks"})
                    </p>
                    <p className="mt-0.5 text-xs opacity-90">
                      Enter a score from <strong>0 to 10</strong> for each entry (enter{" "}
                      <strong>0</strong> if absent). Once submitted, marks are permanently locked.
                    </p>
                  </div>
                </div>
              )}

              {/* Participants Evaluation Table (Ordered A -> B -> C...) */}
              <div className="mt-6 space-y-3">
                {entries.map((entry, idx) => {
                  const val = marksDraft[entry.entryKey] ?? "";
                  const codeLetter = compCodeMap?.[entry.entryKey];
                  return (
                    <div
                      key={entry.entryKey}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        {codeLetter ? (
                          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-primary bg-primary/20 text-center shadow-sm">
                            <div>
                              <span className="block text-[9px] font-bold uppercase tracking-wider text-primary/80">
                                Code
                              </span>
                              <span className="font-display text-2xl leading-none text-primary">
                                {codeLetter}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border bg-card font-mono text-xs text-muted-foreground">
                            #{idx + 1}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {entry.chestCode && (
                              <span className="rounded-lg bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-bold text-primary">
                                Chest #{entry.chestCode}
                              </span>
                            )}
                            <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                              {entry.teamName}
                            </span>
                          </div>
                          <p className="mt-1 text-base font-bold text-foreground sm:text-lg">
                            {entry.label}
                          </p>
                          {entry.memberNames && entry.memberNames.length > 0 && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Members: {entry.memberNames.join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          required
                          disabled={Boolean(existingSubmission)}
                          value={val}
                          onChange={(e) =>
                            setMarksDraft((prev) => ({
                              ...prev,
                              [entry.entryKey]: e.target.value,
                            }))
                          }
                          placeholder="0 - 10"
                          aria-label={`Marks out of 10 for ${codeLetter ? `Code ${codeLetter} ` : ""}${entry.label}`}
                          className="w-28 rounded-xl border border-primary/40 bg-card px-3.5 py-2.5 text-right font-display text-2xl text-primary focus:border-primary focus:outline-none disabled:opacity-75"
                        />
                        <span className="font-display text-lg text-muted-foreground">/ 10</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Judge's Own Top-3 Preview before Lock */}
              {!existingSubmission && previewRows.length > 0 && (
                <div className="mt-6 rounded-2xl border border-border bg-background/40 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                    <Award className="h-3.5 w-3.5" /> Your Current Top Scores Preview
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {previewRows.slice(0, 3).map((r, i) => (
                      <span
                        key={r.entry.entryKey}
                        className="rounded-full border border-border bg-card px-3 py-1"
                      >
                        <strong>#{i + 1}</strong>{" "}
                        {r.codeLetter ? `[Code ${r.codeLetter}] ` : ""}
                        {r.entry.label} ({r.mark}/10)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {!existingSubmission && (
                <div className="mt-8 flex justify-end">
                  <Button
                    type="submit"
                    className="rounded-full px-8 py-6 text-sm font-bold shadow-lg"
                  >
                    <Lock className="mr-2 h-4 w-4" /> Submit & Permanently Lock Evaluation
                  </Button>
                </div>
              )}
            </form>
          )}
        </section>
      </div>

      {/* Final Confirmation Modal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-lg rounded-3xl border border-primary/35 bg-card p-6 sm:p-8">
          <DialogTitle className="font-display text-3xl uppercase">
            Confirm Final Marks
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm text-muted-foreground">
            You are submitting final marks for <strong>{selectedComp?.name}</strong> as{" "}
            <strong>{session.role === "judge1" ? "Judge 1" : "Judge 2"}</strong>. Once locked,
            marks cannot be changed by you or the organizer.
          </DialogDescription>

          <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto rounded-2xl border border-border bg-background/60 p-4 text-sm">
            {entries.map((entry) => {
              const cl = compCodeMap?.[entry.entryKey];
              return (
                <div key={entry.entryKey} className="flex items-center justify-between">
                  <span className="truncate pr-3">
                    {cl ? <strong className="text-primary">[{cl}] </strong> : null}
                    {entry.chestCode ? `#${entry.chestCode} ` : ""}
                    {entry.label}
                  </span>
                  <strong className="font-mono text-primary">
                    {marksDraft[entry.entryKey] || "0"} / 10
                  </strong>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Review Again
            </Button>
            <Button
              type="button"
              className="rounded-full font-semibold"
              disabled={submitting}
              onClick={handleFinalSubmit}
            >
              <Lock className="mr-1.5 h-4 w-4" />
              {submitting ? "Locking Marks..." : "Confirm & Lock Forever"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
