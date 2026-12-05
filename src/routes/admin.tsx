import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Clock,
  Gamepad2,
  Image as ImageIcon,
  Lock,
  LogOut,
  Palette,
  Printer,
  Radio,
  RotateCcw,
  Save,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Shuffle,
  Trophy,
  Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PosterGenerator } from "@/components/poster-generator";
import { Button } from "@/components/ui/button";
import {
  adminPublishResultClient,
  adminResetOffstageResultClient,
  adminSaveCodeLettersClient,
  adminSaveOffstageScoresClient,
  adminSaveResultClient,
  adminUpdateAnnouncementClient,
  fetchAdminDashboardClient,
  portalLoginClient,
  type JudgeScoreInput,
} from "@/lib/fest-api";
import {
  compareCodeLetters,
  computeTeamStandings,
  computeZoneChampions,
  festMeta,
  generateRandomCodeLetterMap,
  getEvaluatableEntries,
  getZoneLabel,
  type Competition,
  type ZoneId,
} from "@/lib/fest-data";
import { useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Chief Organizer Dashboard — Arts alive Blaze 8.0" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDashboardPage,
});

interface SavedAdminAuth {
  identifier: string;
  password: string;
  displayName: string;
}

const ADMIN_STORAGE_KEY = "blaze8_admin_session_v2";

interface CallListRow {
  slNo: number;
  entryKey: string;
  codeLetter?: string | undefined;
  chestCode: string;
  participantDisplay: string;
  subMembers?: string | undefined;
  teamName: string;
  groupLabel?: string | undefined;
}

function buildCallListRows(
  comp: Competition,
  state: ReturnType<typeof useFestData>["state"],
  codeMap?: Record<string, string> | undefined,
): CallListRow[] {
  const entries = getEvaluatableEntries(comp, state);
  const sorted =
    codeMap && Object.keys(codeMap).length > 0
      ? entries
          .slice()
          .sort((a, b) => compareCodeLetters(codeMap[a.entryKey], codeMap[b.entryKey]))
      : entries;

  return sorted.map((entry, i) => ({
    slNo: i + 1,
    entryKey: entry.entryKey,
    codeLetter: codeMap?.[entry.entryKey],
    chestCode: entry.chestCode ? `#${entry.chestCode}` : comp.isGroup ? "GROUP" : "—",
    participantDisplay: entry.label,
    subMembers:
      entry.memberNames && entry.memberNames.length > 0
        ? entry.memberNames.join(" · ")
        : undefined,
    teamName: entry.teamName,
    groupLabel: entry.groupLabel,
  }));
}

function AdminDashboardPage() {
  const { state, supabaseConnected } = useFestData();
  const queryClient = useQueryClient();

  const [session, setSession] = useState<SavedAdminAuth | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<"results" | "call-list" | "posters" | "overview">(
    "results",
  );
  const [zoneFilter, setZoneFilter] = useState<ZoneId | "all">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "off-stage" | "stage" | "games">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCompId, setSelectedCompId] = useState<string>(
    state.competitions[0]?.id ?? "",
  );

  // Off-Stage & Games Admin Entry Mode: "podium" (quick 1st/2nd/3rd picker) or "marks" (/10 sheet)
  const [entryMode, setEntryMode] = useState<"podium" | "marks">("podium");
  const [quickFirstKey, setQuickFirstKey] = useState("");
  const [quickSecondKey, setQuickSecondKey] = useState("");
  const [quickThirdKey, setQuickThirdKey] = useState("");

  const [offstageMarks, setOffstageMarks] = useState<Record<string, string>>({});
  const [notesInput, setNotesInput] = useState("");
  const [actionBusy, setActionBusy] = useState<
    "save" | "publish" | "reset" | "codes" | "banner" | null
  >(null);
  const [announcementInput, setAnnouncementInput] = useState(state.announcement);

  const [presentMap, setPresentMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(ADMIN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedAdminAuth;
        if (parsed.identifier && parsed.password) {
          setSession(parsed);
        }
      }
    } catch {
      // Ignore invalid session data
    }
  }, []);

  const adminQuery = useQuery({
    queryKey: ["admin-dashboard", session?.identifier],
    queryFn: () => fetchAdminDashboardClient(session!.identifier, session!.password),
    enabled: Boolean(session),
    refetchInterval: 4_000,
  });

  const selectedComp =
    state.competitions.find((c) => c.id === selectedCompId) ?? state.competitions[0];

  const adminResults = adminQuery.data?.results ?? {};
  const judgeStatuses = adminQuery.data?.judgeStatus ?? {};
  const allCodeLetters = adminQuery.data?.codeLetters ?? {};

  const selectedAdminResult = selectedComp ? adminResults[selectedComp.id] : undefined;
  const selectedJudgeStatus = selectedComp ? judgeStatuses[selectedComp.id] : undefined;
  const selectedCodeMap = selectedComp ? allCodeLetters[selectedComp.id] : undefined;
  const hasCodeLetters = Boolean(selectedCodeMap && Object.keys(selectedCodeMap).length > 0);
  const anyJudgeSubmittedForSelected = Boolean(
    selectedJudgeStatus?.judge1Submitted || selectedJudgeStatus?.judge2Submitted,
  );

  const selectedEntries = selectedComp ? getEvaluatableEntries(selectedComp, state) : [];

  useEffect(() => {
    setNotesInput(selectedAdminResult?.notes ?? "");
    if (!selectedComp || selectedComp.stage !== "off-stage") return;

    // Default to Quick Podium Picker for Games, or either mode cleanly
    setEntryMode(selectedComp.section === "games" ? "podium" : "podium");
    setQuickFirstKey("");
    setQuickSecondKey("");
    setQuickThirdKey("");

    if (selectedAdminResult?.breakdown && selectedAdminResult.breakdown.length > 0) {
      const populated: Record<string, string> = {};
      for (const row of selectedAdminResult.breakdown) {
        populated[row.entryKey] = String(row.avgMark);
      }
      setOffstageMarks(populated);
    } else {
      const blank: Record<string, string> = {};
      for (const e of getEvaluatableEntries(selectedComp, state)) {
        blank[e.entryKey] = "";
      }
      setOffstageMarks(blank);
    }
  }, [selectedComp?.id, Boolean(selectedAdminResult?.savedInAdmin)]);

  useEffect(() => {
    setAnnouncementInput(state.announcement);
  }, [state.announcement]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res = await portalLoginClient(emailInput, passwordInput);
      if (!res.ok || !res.role) {
        toast.error(res.error || "Invalid organizer email or password.");
        return;
      }
      if (res.role !== "admin") {
        toast.error("Judge credentials detected — please sign in at /judge instead.");
        return;
      }
      const nextSession: SavedAdminAuth = {
        identifier: emailInput.trim(),
        password: passwordInput.trim(),
        displayName: res.displayName || "Chief Organizer",
      };
      setSession(nextSession);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(nextSession));
      }
      setPasswordInput("");
      toast.success("Welcome to the Chief Organizer Dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    setSession(null);
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(ADMIN_STORAGE_KEY);
    }
    toast.info("Signed out of Admin Dashboard");
  };

  const handleSaveOffstageScores = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || !selectedComp || selectedComp.stage !== "off-stage") return;

    const prepared: JudgeScoreInput[] = [];

    if (entryMode === "podium") {
      if (!quickFirstKey) {
        toast.error("Please select at least the 1st Place winner.");
        return;
      }
      const chosen = [quickFirstKey, quickSecondKey, quickThirdKey].filter(Boolean);
      if (new Set(chosen).size !== chosen.length) {
        toast.error(
          "Each podium place should select a different participant (or switch to Marks Sheet mode for exact ties).",
        );
        return;
      }

      for (const entry of selectedEntries) {
        let mark = 0;
        if (entry.entryKey === quickFirstKey) mark = 10;
        else if (quickSecondKey && entry.entryKey === quickSecondKey) mark = 8;
        else if (quickThirdKey && entry.entryKey === quickThirdKey) mark = 6;

        prepared.push({
          entryKey: entry.entryKey,
          label: entry.label,
          studentCode: entry.studentCode,
          studentCodes: entry.studentCodes,
          teamId: entry.teamId,
          mark,
        });
      }
    } else {
      for (const entry of selectedEntries) {
        const raw = (offstageMarks[entry.entryKey] ?? "").trim();
        if (raw === "") {
          toast.error(`Please enter marks (0–10) for ${entry.label} (enter 0 if absent).`);
          return;
        }
        const num = Number(raw);
        if (Number.isNaN(num) || num < 0 || num > 10) {
          toast.error(`Invalid mark "${raw}" for ${entry.label}. Marks must be between 0 and 10.`);
          return;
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
    }

    setActionBusy("save");
    try {
      await adminSaveOffstageScoresClient({
        identifier: session.identifier,
        password: session.password,
        competitionId: selectedComp.id,
        scores: prepared,
        notes: notesInput,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      toast.success(
        `Saved "${selectedComp.name}" in Admin Dashboard! Review winners & tap Publish Live when ready.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save Off-Stage result");
    } finally {
      setActionBusy(null);
    }
  };

  const handleResetOffstage = async () => {
    if (!session || !selectedComp || selectedComp.stage !== "off-stage") return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Reset "${selectedComp.name}" so you can re-edit its winners? (If already published, it will also be unpublished until you save & publish again.)`,
      )
    ) {
      return;
    }

    setActionBusy("reset");
    try {
      await adminResetOffstageResultClient({
        identifier: session.identifier,
        password: session.password,
        competitionId: selectedComp.id,
      });
      const blank: Record<string, string> = {};
      for (const e of selectedEntries) blank[e.entryKey] = "";
      setOffstageMarks(blank);
      setQuickFirstKey("");
      setQuickSecondKey("");
      setQuickThirdKey("");
      setNotesInput("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["fest-data"] }),
      ]);
      toast.success(`Reset "${selectedComp.name}" — unlocked for fresh entry!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setActionBusy(null);
    }
  };

  const handleSaveStageNote = async () => {
    if (!session || !selectedComp) return;
    setActionBusy("save");
    try {
      await adminSaveResultClient({
        identifier: session.identifier,
        password: session.password,
        competitionId: selectedComp.id,
        notes: notesInput,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      toast.success(`"${selectedComp.name}" saved privately in Admin Dashboard.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setActionBusy(null);
    }
  };

  const handlePublishToAudience = async () => {
    if (!session || !selectedComp) return;
    setActionBusy("publish");
    try {
      await adminPublishResultClient({
        identifier: session.identifier,
        password: session.password,
        competitionId: selectedComp.id,
        notes: notesInput,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["fest-data"] }),
      ]);
      toast.success(
        `Published "${selectedComp.name}" LIVE! Audience screens updated automatically.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setActionBusy(null);
    }
  };

  const handleGenerateCodeLetters = async () => {
    if (!session || !selectedComp) return;
    if (anyJudgeSubmittedForSelected) {
      toast.error("Cannot re-generate code letters after a judge has locked marks.");
      return;
    }
    if (
      hasCodeLetters &&
      typeof window !== "undefined" &&
      !window.confirm(
        `Code Letters are already assigned for "${selectedComp.name}". Generate a new random shuffle?`,
      )
    ) {
      return;
    }

    setActionBusy("codes");
    try {
      const codeMap = generateRandomCodeLetterMap(selectedEntries);
      await adminSaveCodeLettersClient({
        identifier: session.identifier,
        password: session.password,
        competitionId: selectedComp.id,
        codeMap,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["judge-dashboard"] }),
      ]);
      toast.success(
        `Generated Random Code Letters (A–${String.fromCharCode(64 + selectedEntries.length)}) & synced to Judge Portal in A → Z order!`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate Code Letters");
    } finally {
      setActionBusy(null);
    }
  };

  const handleSaveAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setActionBusy("banner");
    try {
      await adminUpdateAnnouncementClient({
        identifier: session.identifier,
        password: session.password,
        announcement: announcementInput,
      });
      await queryClient.invalidateQueries({ queryKey: ["fest-data"] });
      toast.success("Live portal announcement updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update banner");
    } finally {
      setActionBusy(null);
    }
  };

  // ================= SECURE LOGIN SCREEN =================
  if (!session) {
    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-[88vh] max-w-md flex-col justify-center px-5 pt-28 pb-24"
      >
        <div className="rounded-3xl border border-primary/35 bg-card p-8 shadow-2xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <p className="mt-4 text-center text-xs font-bold uppercase tracking-widest text-primary">
            Arts alive — Blaze 8.0
          </p>
          <h1 className="font-display mt-1 text-center text-4xl uppercase">
            Organizer Command Desk
          </h1>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Sign in with your Chief Organizer email and password to enter Off-Stage & Games
            results, generate Stage Code Letters, print Call Lists, and export HD posters.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Organizer Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Naushadhkall44@gmail.com"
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
                placeholder="Enter organizer password"
                className="mt-1.5 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <Button
              type="submit"
              disabled={authBusy}
              className="w-full rounded-full py-5 font-semibold"
            >
              {authBusy ? "Verifying Credentials..." : "Sign In to Admin Dashboard"}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-muted-foreground">
            Judge Panel Member?{" "}
            <Link to="/judge" className="font-semibold text-primary underline underline-offset-4">
              Open Stage Judge Portal →
            </Link>
          </p>
        </div>
      </main>
    );
  }

  const totalComps = state.competitions.length;
  const stageCount = state.competitions.filter((c) => c.stage === "stage").length;
  const gamesCount = state.competitions.filter((c) => c.section === "games").length;
  const offstageArtsCount = totalComps - stageCount - gamesCount;

  const readyCount = Object.values(adminResults).filter(
    (r) => r.judgeLocked && !r.published,
  ).length;
  const publishedCount = state.competitions.filter((c) => c.status === "published").length;
  const standings = computeTeamStandings(state);
  const zoneChampions = computeZoneChampions(state);
  const studentByCode = new Map(state.students.map((s) => [s.code, s]));
  const teamById = new Map(state.teams.map((t) => [t.id, t]));

  const filteredComps = state.competitions.filter((c) => {
    if (zoneFilter !== "all" && c.zone !== zoneFilter) return false;
    if (typeFilter === "games" && c.section !== "games") return false;
    if (typeFilter === "stage" && c.stage !== "stage") return false;
    if (typeFilter === "off-stage" && (c.stage !== "off-stage" || c.section === "games")) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    return c.name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const callListRows = selectedComp
    ? buildCallListRows(selectedComp, state, selectedCodeMap)
    : [];

  const offstagePreview =
    selectedComp?.stage === "off-stage" &&
    !selectedAdminResult?.savedInAdmin &&
    entryMode === "marks"
      ? selectedEntries
          .map((entry) => {
            const val = Number(offstageMarks[entry.entryKey]);
            return {
              entry,
              mark:
                Number.isFinite(val) && (offstageMarks[entry.entryKey] ?? "").trim() !== ""
                  ? val
                  : null,
            };
          })
          .filter((r) => r.mark !== null && r.mark > 0)
          .sort((a, b) => (b.mark ?? 0) - (a.mark ?? 0))
      : [];

  return (
    <main id="main-content" className="mx-auto max-w-[1700px] px-5 pt-32 pb-28 md:px-8">
      {/* Executive Command Header (hidden on print) */}
      <div className="no-print rounded-3xl border border-primary/25 bg-card p-6 sm:p-7 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {supabaseConnected ? "Realtime Broadcast Active" : "Connecting Realtime..."}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                <Lock className="h-3 w-3 text-primary" /> Stage Judges Locked · Off-Stage & Games
                Admin Entry
              </span>
            </div>
            <h1 className="font-display mt-2 text-4xl uppercase sm:text-5xl">
              Chief Organizer Dashboard
            </h1>
            <p className="text-xs text-muted-foreground">
              Signed in as <strong>{session.identifier}</strong> · {festMeta.fullTitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/judge"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-4 py-2 text-xs font-semibold text-foreground hover:border-primary"
            >
              <Scale className="h-3.5 w-3.5 text-primary" /> Judge Portal
            </Link>
            <Button variant="outline" size="sm" className="rounded-full" onClick={handleLogout}>
              <LogOut className="mr-1.5 h-3.5 w-3.5" /> Sign Out
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-border bg-background/55 p-4">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              Total Events
            </span>
            <p className="font-display mt-1 text-3xl text-foreground">{totalComps}</p>
            <span className="text-xs text-muted-foreground">
              {stageCount} Stage · {offstageArtsCount} Off-Stage · {gamesCount} Games
            </span>
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Saved in Admin (Unpublished)
            </span>
            <p className="font-display mt-1 text-3xl text-amber-200">{readyCount}</p>
            <span className="text-xs text-amber-200/80">Ready to broadcast live</span>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Published Live
            </span>
            <p className="font-display mt-1 text-3xl text-emerald-300">{publishedCount}</p>
            <span className="text-xs text-emerald-200/80">Instantaneously visible to audience</span>
          </div>

          <div className="rounded-2xl border border-border bg-background/55 p-4">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              Live House Standings
            </span>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              {standings.map((s) => (
                <div key={s.team.id}>
                  <span className="block text-[11px] font-bold text-muted-foreground">
                    {s.team.shortName}
                  </span>
                  <span className="font-display text-2xl text-primary">{s.totalPoints} pts</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5">
          <Button
            className="rounded-full"
            variant={activeTab === "results" ? "default" : "outline"}
            onClick={() => setActiveTab("results")}
          >
            <Trophy className="mr-1.5 h-4 w-4" /> Results & Publishing
          </Button>
          <Button
            className="rounded-full"
            variant={activeTab === "call-list" ? "default" : "outline"}
            onClick={() => setActiveTab("call-list")}
          >
            <ClipboardList className="mr-1.5 h-4 w-4" /> Call Lists & Code Letters
          </Button>
          <Button
            className="rounded-full"
            variant={activeTab === "posters" ? "default" : "outline"}
            onClick={() => setActiveTab("posters")}
          >
            <ImageIcon className="mr-1.5 h-4 w-4" /> Poster Studio
          </Button>
          <Button
            className="rounded-full"
            variant={activeTab === "overview" ? "default" : "outline"}
            onClick={() => setActiveTab("overview")}
          >
            <Users className="mr-1.5 h-4 w-4" /> Champions, Roster ({state.students.length}) & Banner
          </Button>
        </div>
      </div>

      {/* ================= SHARED SIDEBAR + ACTIVE WORKSPACE ================= */}
      {activeTab !== "overview" && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[380px_1fr]">
          {/* Competition Selector Sidebar (hidden on print) */}
          <aside className="no-print rounded-3xl border border-border bg-card p-5">
            <h2 className="font-display text-2xl uppercase">Select Competition</h2>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search competitions..."
                className="w-full rounded-full border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            {/* Section quick toggle */}
            <div className="mt-3 grid grid-cols-4 gap-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "off-stage", label: "Off-Stage" },
                  { id: "stage", label: "Stage" },
                  { id: "games", label: "Games" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setTypeFilter(st.id)}
                  className={`rounded-xl py-1.5 text-[11px] font-semibold ${
                    typeFilter === st.id
                      ? "border border-primary/40 bg-secondary text-foreground"
                      : "border border-border/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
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

            <div className="mt-4 max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {filteredComps.map((c) => {
                const ar = adminResults[c.id];
                const js = judgeStatuses[c.id];
                const jCount = (js?.judge1Submitted ? 1 : 0) + (js?.judge2Submitted ? 1 : 0);
                const isPublished = c.status === "published" || Boolean(ar?.published);
                const isReady = Boolean(ar?.savedInAdmin || ar?.judgeLocked) && !isPublished;
                const codesDone = Boolean(
                  allCodeLetters[c.id] && Object.keys(allCodeLetters[c.id]!).length > 0,
                );
                const active = selectedComp?.id === c.id;

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCompId(c.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition-colors ${
                      active
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-background/50 text-foreground/85 hover:border-primary/40"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-semibold">{c.name}</p>
                      <span className="text-xs text-muted-foreground">
                        {getZoneLabel(c.zone)} ·{" "}
                        {c.section === "games"
                          ? "Games"
                          : c.stage === "stage"
                            ? "Stage"
                            : "Off-Stage"}
                        {codesDone ? " · Codes ✓" : ""}
                      </span>
                    </div>

                    {isPublished ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                        Live ✓
                      </span>
                    ) : isReady ? (
                      <span className="shrink-0 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                        Saved
                      </span>
                    ) : c.stage === "off-stage" ? (
                      <span className="shrink-0 rounded-full border border-primary/40 px-2 py-0.5 text-[11px] text-primary">
                        Admin Entry
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                        {jCount}/2 Judges
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* ================= TAB 1: RESULTS & PUBLISHING ================= */}
          {activeTab === "results" && selectedComp && (
            <section className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                      {getZoneLabel(selectedComp.zone)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                      {selectedComp.section === "games" ? (
                        <>
                          <Gamepad2 className="h-3.5 w-3.5 text-primary" /> Games Arena (Admin Entry)
                        </>
                      ) : selectedComp.stage === "stage" ? (
                        "Stage Program (Judge Portal)"
                      ) : (
                        "Off-Stage (Admin Entry)"
                      )}
                    </span>
                  </div>
                  <h2 className="font-display mt-3 text-4xl uppercase sm:text-5xl">
                    {selectedComp.name}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedComp.stage === "off-stage" &&
                    Boolean(selectedAdminResult?.savedInAdmin) && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionBusy !== null}
                        onClick={handleResetOffstage}
                        className="rounded-full border-destructive/40 text-destructive hover:bg-destructive hover:text-white"
                      >
                        <RotateCcw className="mr-1.5 h-4 w-4" />
                        {actionBusy === "reset" ? "Resetting..." : "Reset Event"}
                      </Button>
                    )}

                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setActiveTab("posters")}
                  >
                    <ImageIcon className="mr-1.5 h-4 w-4 text-primary" /> Poster Studio
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setActiveTab("call-list")}
                  >
                    <ClipboardList className="mr-1.5 h-4 w-4 text-primary" /> Call List
                  </Button>
                </div>
              </div>

              {/* ====== CASE A: OFF-STAGE & GAMES ADMIN ENTRY FORM ====== */}
              {selectedComp.stage === "off-stage" && !selectedAdminResult?.savedInAdmin ? (
                <form onSubmit={handleSaveOffstageScores} className="mt-6 space-y-6">
                  {/* Entry Mode Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                    <div className="flex items-center gap-2.5">
                      {selectedComp.section === "games" ? (
                        <Gamepad2 className="h-5 w-5 text-primary" />
                      ) : (
                        <Palette className="h-5 w-5 text-primary" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-primary">
                          {selectedComp.section === "games"
                            ? "Games Result Entry (1st = 10, 2nd = 7, 3rd = 4 pts)"
                            : "Off-Stage Result Entry (1st = 10, 2nd = 7, 3rd = 4 pts)"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Choose Quick 1st/2nd/3rd Winner Picker or Full Marks (/10) Sheet.
                        </p>
                      </div>
                    </div>

                    <div className="flex rounded-full border border-border bg-card p-1">
                      <button
                        type="button"
                        onClick={() => setEntryMode("podium")}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          entryMode === "podium"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Quick Podium Picker
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryMode("marks")}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          entryMode === "marks"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Marks Sheet (/10)
                      </button>
                    </div>
                  </div>

                  {entryMode === "podium" ? (
                    <div className="grid gap-4 md:grid-cols-3">
                      {(
                        [
                          {
                            place: 1,
                            title: "🥇 1st Place (+10 pts)",
                            val: quickFirstKey,
                            setVal: setQuickFirstKey,
                            req: true,
                          },
                          {
                            place: 2,
                            title: "🥈 2nd Place (+7 pts)",
                            val: quickSecondKey,
                            setVal: setQuickSecondKey,
                            req: false,
                          },
                          {
                            place: 3,
                            title: "🥉 3rd Place (+4 pts)",
                            val: quickThirdKey,
                            setVal: setQuickThirdKey,
                            req: false,
                          },
                        ] as const
                      ).map((slot) => (
                        <div
                          key={slot.place}
                          className="rounded-2xl border border-border bg-background/60 p-5"
                        >
                          <label className="block font-display text-xl uppercase text-primary">
                            {slot.title}
                          </label>
                          <select
                            required={slot.req}
                            value={slot.val}
                            onChange={(e) => slot.setVal(e.target.value)}
                            className="mt-3 w-full rounded-xl border border-border bg-card px-3.5 py-3 text-sm text-foreground focus:border-primary focus:outline-none"
                          >
                            <option value="">
                              {slot.req ? "Select 1st Place Winner..." : "None / Not Awarded"}
                            </option>
                            {selectedEntries.map((entry) => (
                              <option key={entry.entryKey} value={entry.entryKey}>
                                {entry.chestCode ? `#${entry.chestCode} — ` : ""}
                                {entry.label} ({entry.teamName})
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedEntries.map((entry, idx) => (
                        <div
                          key={entry.entryKey}
                          className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-mono text-muted-foreground">
                                #{idx + 1}
                              </span>
                              {entry.chestCode && (
                                <span className="rounded-lg bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-bold text-primary">
                                  Chest #{entry.chestCode}
                                </span>
                              )}
                              <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                                {entry.teamName}
                              </span>
                            </div>
                            <p className="mt-1 text-base font-bold text-foreground">
                              {entry.label}
                            </p>
                            {entry.memberNames && entry.memberNames.length > 0 && (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Members: {entry.memberNames.join(" · ")}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="10"
                              required
                              value={offstageMarks[entry.entryKey] ?? ""}
                              onChange={(e) =>
                                setOffstageMarks((prev) => ({
                                  ...prev,
                                  [entry.entryKey]: e.target.value,
                                }))
                              }
                              placeholder="0 - 10"
                              className="w-28 rounded-xl border border-primary/40 bg-card px-3.5 py-2.5 text-right font-display text-2xl text-primary focus:border-primary focus:outline-none"
                            />
                            <span className="font-display text-lg text-muted-foreground">/ 10</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {offstagePreview.length > 0 && (
                    <div className="rounded-2xl border border-border bg-background/40 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                        <Award className="h-3.5 w-3.5" /> Auto-Nomination Preview (10 / 7 / 4 pts)
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2.5 text-xs">
                        {offstagePreview.slice(0, 3).map((r, i) => (
                          <span
                            key={r.entry.entryKey}
                            className="rounded-full border border-border bg-card px-3 py-1"
                          >
                            <strong>
                              {i === 0 ? "🥇 1st (+10)" : i === 1 ? "🥈 2nd (+7)" : "🥉 3rd (+4)"}:
                            </strong>{" "}
                            {r.entry.label} ({r.mark}/10)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Optional Result Remark
                    </label>
                    <input
                      type="text"
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder="Optional remark shown when published..."
                      className="mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm"
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={actionBusy !== null}
                      className="rounded-full px-8 py-5 font-bold shadow-lg"
                    >
                      <Save className="mr-2 h-4 w-4" />
                      {actionBusy === "save" ? "Saving to Admin..." : "Save Result in Admin"}
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  {/* ====== CASE B: STAGE JUDGE TRACKER ====== */}
                  {selectedComp.stage === "stage" && (
                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                      <div
                        className={`rounded-2xl border p-4 ${
                          selectedJudgeStatus?.judge1Submitted
                            ? "border-emerald-500/35 bg-emerald-500/10"
                            : "border-border bg-background/50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-primary">
                            Judge Panel 01
                          </span>
                          {selectedJudgeStatus?.judge1Submitted ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" /> Locked ✓
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" /> Awaiting Marks
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {selectedJudgeStatus?.judge1At
                            ? `Submitted ${new Date(selectedJudgeStatus.judge1At).toLocaleTimeString()}`
                            : "Judge 1 has not submitted scores for this stage event yet."}
                        </p>
                      </div>

                      <div
                        className={`rounded-2xl border p-4 ${
                          selectedJudgeStatus?.judge2Submitted
                            ? "border-emerald-500/35 bg-emerald-500/10"
                            : "border-border bg-background/50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-primary">
                            Judge Panel 02
                          </span>
                          {selectedJudgeStatus?.judge2Submitted ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" /> Locked ✓
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" /> Awaiting Marks
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {selectedJudgeStatus?.judge2At
                            ? `Submitted ${new Date(selectedJudgeStatus.judge2At).toLocaleTimeString()}`
                            : "Judge 2 has not submitted scores for this stage event yet."}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ====== SAVED / LOCKED PODIUM & PUBLISH PANEL ====== */}
                  {!selectedAdminResult?.judgeLocked ? (
                    <div className="mt-8 rounded-3xl border border-dashed border-border bg-background/40 p-10 text-center">
                      <Scale className="mx-auto h-10 w-10 text-primary/70" />
                      <h3 className="font-display mt-4 text-3xl uppercase">
                        Waiting for Dual-Judge Stage Evaluation
                      </h3>
                      <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
                        Generate random <strong>Code Letters (A–Z)</strong> in the{" "}
                        <button
                          type="button"
                          onClick={() => setActiveTab("call-list")}
                          className="font-semibold text-primary underline underline-offset-4"
                        >
                          Call List tab
                        </button>{" "}
                        before the event begins. Once both <strong>Judge 1</strong> and{" "}
                        <strong>Judge 2</strong> submit marks in `/judge`, 1st (10), 2nd (7), and
                        3rd (4) are nominated here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-8 space-y-6">
                      <div className="rounded-3xl border border-primary/35 bg-primary/10 p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Lock className="h-4 w-4 text-primary" />
                            <h3 className="text-xs font-bold uppercase tracking-widest text-primary">
                              {selectedComp.stage === "off-stage"
                                ? "Saved Winners (Tap Reset Event Above to Re-Edit)"
                                : "Auto-Nominated Stage Winners (Tamper-Locked · Judge Verified)"}
                            </h3>
                          </div>
                          <span className="rounded-full bg-background/70 px-3 py-1 text-xs font-semibold text-foreground">
                            {selectedAdminResult.published || selectedComp.status === "published"
                              ? "🟢 Published Live to Audience"
                              : "🟡 Saved in Admin (Hidden from Audience)"}
                          </span>
                        </div>

                        <div className="mt-4 grid gap-3 md:grid-cols-3">
                          {selectedAdminResult.placements.map((win, idx) => {
                            const stu = win.studentCode
                              ? studentByCode.get(win.studentCode)
                              : undefined;
                            const tm = win.teamId ? teamById.get(win.teamId) : undefined;
                            const medal =
                              win.place === 1 ? "🥇 1st" : win.place === 2 ? "🥈 2nd" : "🥉 3rd";

                            return (
                              <div
                                key={idx}
                                className="rounded-2xl border border-border bg-card p-4 shadow-md"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-display text-lg text-primary">{medal}</span>
                                  <span className="rounded-full bg-primary/20 px-2.5 py-0.5 font-display text-base text-primary">
                                    +{win.points} pts
                                  </span>
                                </div>
                                <p className="mt-2 font-bold text-foreground">
                                  {win.customLabel ||
                                    (stu ? `${stu.name} (#${stu.code})` : tm?.name || "Winner")}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {tm?.name ?? ""}
                                  {selectedComp.stage === "stage" &&
                                  typeof win.avgMark === "number"
                                    ? ` · Avg ${win.avgMark}/10 (J1: ${win.j1Mark}, J2: ${win.j2Mark})`
                                    : ""}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Score Breakdown Table (for Stage or Marks-entered events) */}
                      {selectedComp.stage === "stage" && (
                        <div className="overflow-hidden rounded-2xl border border-border bg-background/50">
                          <div className="border-b border-border px-5 py-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                              Complete Dual-Judge Score Sheet (Out of 10)
                            </h3>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                              <thead className="border-b border-border bg-card/70 text-xs uppercase text-muted-foreground">
                                <tr>
                                  <th className="px-4 py-3">Rank</th>
                                  <th className="px-4 py-3">Contestant / Entry</th>
                                  <th className="px-4 py-3 text-right">Judge 1</th>
                                  <th className="px-4 py-3 text-right">Judge 2</th>
                                  <th className="px-4 py-3 text-right">Average (/10)</th>
                                  <th className="px-4 py-3 text-right">Fest Points</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/60">
                                {selectedAdminResult.breakdown.map((row) => (
                                  <tr key={row.entryKey}>
                                    <td className="px-4 py-3 font-mono font-bold text-primary">
                                      {row.rank <= 3
                                        ? `#${row.rank}`
                                        : row.rank < 999
                                          ? `#${row.rank}`
                                          : "—"}
                                    </td>
                                    <td className="px-4 py-3 font-medium">
                                      {selectedCodeMap?.[row.entryKey] ? (
                                        <span className="mr-2 rounded bg-primary/20 px-1.5 py-0.5 font-mono text-xs font-bold text-primary">
                                          Code {selectedCodeMap[row.entryKey]}
                                        </span>
                                      ) : null}
                                      {row.studentCode ? `#${row.studentCode} — ` : ""}
                                      {row.label}
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono">{row.j1Mark}</td>
                                    <td className="px-4 py-3 text-right font-mono">{row.j2Mark}</td>
                                    <td className="px-4 py-3 text-right font-mono font-bold text-primary">
                                      {row.avgMark}
                                    </td>
                                    <td className="px-4 py-3 text-right font-display text-base text-emerald-400">
                                      {row.points > 0 ? `+${row.points}` : "0"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {/* Save vs Publish + Generate Poster Action Bar */}
                      <div className="rounded-2xl border border-border bg-background/50 p-5">
                        <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Optional Result Remark (shown on public result card when published)
                        </label>
                        <input
                          type="text"
                          value={notesInput}
                          onChange={(e) => setNotesInput(e.target.value)}
                          placeholder="e.g. Congratulations to all winners!"
                          className="mt-2 w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                        />

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setActiveTab("posters")}
                            className="rounded-full"
                          >
                            <ImageIcon className="mr-2 h-4 w-4 text-primary" /> Generate Result
                            Poster
                          </Button>

                          <div className="flex flex-wrap items-center gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={actionBusy !== null}
                              onClick={handleSaveStageNote}
                              className="rounded-full px-6 py-5 font-semibold"
                            >
                              <Save className="mr-2 h-4 w-4" />
                              {actionBusy === "save" ? "Saving..." : "Save in Admin"}
                            </Button>

                            <Button
                              type="button"
                              disabled={actionBusy !== null}
                              onClick={handlePublishToAudience}
                              className="rounded-full px-7 py-5 font-bold shadow-lg"
                            >
                              <Send className="mr-2 h-4 w-4" />
                              {actionBusy === "publish"
                                ? "Broadcasting Live..."
                                : selectedAdminResult.published ||
                                    selectedComp.status === "published"
                                  ? "Re-Broadcast Live to Audience"
                                  : "Publish Live to Audience"}
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ================= TAB 2: CALL LIST, RANDOM CODE LETTERS & PRINT ================= */}
          {activeTab === "call-list" && selectedComp && (
            <section className="print-call-sheet rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl">
              <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-primary">
                    Participant Gathering & Random Stage Code Generator
                  </span>
                  <h2 className="font-display mt-1 text-3xl uppercase sm:text-4xl">
                    {selectedComp.name} — Call List
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={actionBusy !== null || anyJudgeSubmittedForSelected}
                    onClick={handleGenerateCodeLetters}
                    className="rounded-full px-5 py-5 font-semibold"
                  >
                    <Shuffle className="mr-2 h-4 w-4 text-primary" />
                    {actionBusy === "codes"
                      ? "Generating..."
                      : hasCodeLetters
                        ? "Re-Shuffle Code Letters (A–Z)"
                        : "Generate Random Code Letters (A–Z)"}
                  </Button>

                  <Button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-full px-6 py-5 font-bold shadow-lg"
                  >
                    <Printer className="mr-2 h-4 w-4" /> Print Call List
                  </Button>
                </div>
              </div>

              {hasCodeLetters && (
                <div className="no-print mb-5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
                  <strong>Code Letters Active & Synced to Judge Portal:</strong> Participants below
                  are sorted in Stage Calling Order (<strong>A → B → C...</strong>). Judges see this
                  exact same <strong>A → B → C</strong> order in `/judge`!
                </div>
              )}

              <div className="border-b-2 border-border pb-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-primary">
                      {festMeta.fullTitle} · {festMeta.venue}
                    </p>
                    <h3 className="font-display mt-1 text-3xl uppercase">
                      Official Participant Call List — {selectedComp.name}
                    </h3>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground">
                      Zone: {getZoneLabel(selectedComp.zone)}
                    </p>
                    <p>
                      Category:{" "}
                      {selectedComp.section === "games"
                        ? "Games Arena"
                        : selectedComp.stage === "stage"
                          ? "Stage Program"
                          : "Off-Stage"}
                    </p>
                    <p>Total Entries: {callListRows.length}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-border text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="py-3 pr-3">Sl.</th>
                      <th className="px-3 py-3">Code Letter</th>
                      <th className="px-3 py-3">Chest No.</th>
                      <th className="px-3 py-3">Contestant / Entry</th>
                      <th className="px-3 py-3">Team / House</th>
                      <th className="px-3 py-3 text-center">Reported</th>
                      <th className="py-3 pl-3">Signature / Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {callListRows.map((row) => {
                      const checkKey = `${selectedComp.id}:${row.entryKey}`;
                      const isPresent = Boolean(presentMap[checkKey]);
                      return (
                        <tr key={checkKey} className="hover:bg-background/40">
                          <td className="py-3.5 pr-3 font-mono text-xs text-muted-foreground">
                            {row.slNo}
                          </td>
                          <td className="px-3 py-3.5">
                            {row.codeLetter ? (
                              <span className="inline-grid h-9 w-9 place-items-center rounded-xl border-2 border-primary bg-primary/20 font-display text-lg text-primary">
                                {row.codeLetter}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3.5">
                            <span className="rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-sm font-bold text-primary">
                              {row.chestCode}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <p className="font-semibold text-foreground">
                              {row.participantDisplay}
                            </p>
                            {row.subMembers && (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {row.subMembers}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3.5 font-semibold">{row.teamName}</td>
                          <td className="px-3 py-3.5 text-center">
                            <input
                              type="checkbox"
                              checked={isPresent}
                              onChange={(e) =>
                                setPresentMap((prev) => ({
                                  ...prev,
                                  [checkKey]: e.target.checked,
                                }))
                              }
                              aria-label={`Mark ${row.participantDisplay} reported`}
                              className="h-4 w-4 accent-primary"
                            />
                          </td>
                          <td className="py-3.5 pl-3 text-xs text-muted-foreground">
                            ________________________
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-8 flex justify-between border-t border-border pt-6 text-xs text-muted-foreground">
                <span>Stage Coordinator Signature: ______________________</span>
                <span>{festMeta.dates}</span>
              </div>
            </section>
          )}

          {/* ================= TAB 3: EVENT POSTER GENERATOR STUDIO ================= */}
          {activeTab === "posters" && selectedComp && (
            <section className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl">
              <div className="mb-6 border-b border-border pb-4">
                <span className="text-xs font-bold uppercase tracking-widest text-primary">
                  Official Faded Papyrus PSD Poster Generator
                </span>
                <h2 className="font-display mt-1 text-3xl uppercase sm:text-4xl">
                  {selectedComp.name} — Event Poster Studio
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choose any of the 8 color themes below to generate a 2400×1350 HD poster using the
                  official Arts alive Blaze 8.0 artwork frame.
                </p>
              </div>

              <PosterGenerator
                competition={selectedComp}
                placementsOverride={
                  selectedAdminResult?.placements && selectedAdminResult.placements.length > 0
                    ? selectedAdminResult.placements
                    : selectedComp.placements
                }
                state={state}
              />
            </section>
          )}
        </div>
      )}

      {/* ================= TAB 4: ZONE CHAMPIONS, ROSTER & BANNER ================= */}
      {activeTab === "overview" && (
        <div className="no-print mt-8 space-y-8">
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-xl">
            <h2 className="font-display text-3xl uppercase">
              Zone Individual Titles — Star & Pen of the Fest
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Automatically awarded across Higher, Upper, Lower, and Kids Zones to the
              highest-scoring contestant with at least one 1st-place victory.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {zoneChampions.map((zc) => (
                <div
                  key={zc.zone}
                  className="rounded-2xl border border-border bg-background/55 p-5"
                >
                  <h3 className="font-display text-2xl uppercase text-primary">{zc.zoneName}</h3>

                  <div className="mt-4 space-y-3 text-sm">
                    <div className="rounded-xl border border-border bg-card p-3.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        ★ Star of the Fest
                      </span>
                      {zc.starOfTheFest.length === 0 ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Awaiting On-Stage 1st-place results
                        </p>
                      ) : (
                        zc.starOfTheFest.map((w) => (
                          <div
                            key={w.student.code}
                            className="mt-1.5 flex items-center justify-between"
                          >
                            <span className="font-bold">
                              #{w.student.code} {w.student.name}
                            </span>
                            <span className="font-display text-lg text-primary">
                              {w.points} pts
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="rounded-xl border border-border bg-card p-3.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        ✒ Pen of the Fest
                      </span>
                      {zc.penOfTheFest.length === 0 ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Awaiting Off-Stage 1st-place results
                        </p>
                      ) : (
                        zc.penOfTheFest.map((w) => (
                          <div
                            key={w.student.code}
                            className="mt-1.5 flex items-center justify-between"
                          >
                            <span className="font-bold">
                              #{w.student.code} {w.student.name}
                            </span>
                            <span className="font-display text-lg text-primary">
                              {w.points} pts
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-[420px_1fr]">
            <form
              onSubmit={handleSaveAnnouncement}
              className="h-fit space-y-4 rounded-3xl border border-border bg-card p-6 shadow-xl"
            >
              <h2 className="font-display text-3xl uppercase">Live Portal Banner</h2>
              <p className="text-xs text-muted-foreground">
                Broadcast an announcement across all student and audience screens instantaneously.
              </p>
              <textarea
                rows={3}
                value={announcementInput}
                onChange={(e) => setAnnouncementInput(e.target.value)}
                className="w-full rounded-2xl border border-border bg-background p-3.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
              <Button
                type="submit"
                disabled={actionBusy !== null}
                className="w-full rounded-full py-5 font-semibold"
              >
                <Send className="mr-2 h-4 w-4" />
                {actionBusy === "banner" ? "Updating..." : "Broadcast Announcement"}
              </Button>
            </form>

            <div className="rounded-3xl border border-border bg-card p-6 shadow-xl">
              <h2 className="font-display text-3xl uppercase">
                Verified Contestants ({state.students.length})
              </h2>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {state.students.map((s) => (
                  <div
                    key={s.code}
                    className="flex items-center justify-between rounded-2xl border border-border bg-background/50 px-4 py-3 text-sm"
                  >
                    <span>
                      <strong className="font-mono text-primary">#{s.code}</strong> {s.name}
                    </span>
                    <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {s.teamId === "der-zenix"
                        ? "ZENIX"
                        : s.teamId === "der-zorvex"
                          ? "ZORVEX"
                          : getZoneLabel(s.zone)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
