import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  CheckCircle2,
  Copy,
  Database,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Trophy,
  UserPlus,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ZONES,
  calculateSuggestedPoints,
  getZoneLabel,
  type Competition,
  type GradeId,
  type PlacementWinner,
  type ProgramStage,
  type ZoneId,
} from "@/lib/fest-data";
import {
  deleteCompetition,
  publishCompetitionResult,
  syncStateToSupabase,
  updateFestSettings,
  upsertCompetition,
  upsertStudent,
  verifyOrganizerPasscode,
} from "@/lib/fest.functions";
import { festQueryOptions, useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/admin")({
  loader: ({ context }) => context.queryClient.ensureQueryData(festQueryOptions),
  head: () => ({
    meta: [
      { title: "Organizer Result Desk — Arts alive Blaze 8.0" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDesk,
});

const SQL_SNIPPET = `create table if not exists public.fest_state (
  id text primary key default 'blaze-8',
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.fest_state enable row level security;
drop policy if exists "Public can read fest_state" on public.fest_state;
create policy "Public can read fest_state" on public.fest_state for select to anon, authenticated using (true);

create or replace function public.upsert_fest_state(p_passcode text, p_expected_hash text, p_state jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  insert into public.fest_state (id, state, updated_at) values ('blaze-8', p_state, now())
  on conflict (id) do update set state = excluded.state, updated_at = now();
  return jsonb_build_object('ok', true, 'updated_at', now());
end;
$$;
grant execute on function public.upsert_fest_state(text, text, jsonb) to anon, authenticated;`;

function AdminDesk() {
  const { state, supabaseConnected, supabaseError } = useFestData();
  const queryClient = useQueryClient();

  const verifyFn = useServerFn(verifyOrganizerPasscode);
  const publishFn = useServerFn(publishCompetitionResult);
  const upsertCompFn = useServerFn(upsertCompetition);
  const deleteCompFn = useServerFn(deleteCompetition);
  const upsertStudentFn = useServerFn(upsertStudent);
  const updateSettingsFn = useServerFn(updateFestSettings);
  const syncFn = useServerFn(syncStateToSupabase);

  const [passcode, setPasscode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<"results" | "events" | "students" | "settings">(
    "results",
  );

  // Result Editor State
  const [zoneFilter, setZoneFilter] = useState<ZoneId | "all">("all");
  const [selectedCompId, setSelectedCompId] = useState<string>(
    state.competitions[0]?.id ?? "",
  );
  const selectedComp: Competition | undefined = state.competitions.find(
    (c) => c.id === selectedCompId,
  );

  const [editStatus, setEditStatus] = useState<"upcoming" | "ongoing" | "published">("published");
  const [editPlacements, setEditPlacements] = useState<PlacementWinner[]>([]);
  const [editNotes, setEditNotes] = useState("");

  // New / Edit Competition State
  const [compName, setCompName] = useState("");
  const [compZone, setCompZone] = useState<ZoneId>("lower");
  const [compStage, setCompStage] = useState<ProgramStage>("off-stage");
  const [compIsGroup, setCompIsGroup] = useState(false);
  const [zenixCodesInput, setZenixCodesInput] = useState("");
  const [zorvexCodesInput, setZorvexCodesInput] = useState("");

  // Student Editor State
  const [stuCode, setStuCode] = useState("");
  const [stuName, setStuName] = useState("");
  const [stuZone, setStuZone] = useState<"higher" | "upper" | "lower">("lower");
  const [stuTeam, setStuTeam] = useState<string>("");

  // Settings State
  const [announcement, setAnnouncement] = useState(state.announcement);
  const [bonuses, setBonuses] = useState<Record<string, number>>(() =>
    Object.fromEntries(state.teams.map((t) => [t.id, t.bonusPoints])),
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.sessionStorage.getItem("blaze8_admin_pass");
      if (saved) {
        setPasscode(saved);
        setUnlocked(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedComp) return;
    setEditStatus(selectedComp.status === "upcoming" ? "published" : selectedComp.status);
    setEditNotes(selectedComp.notes ?? "");
    if (selectedComp.placements.length > 0) {
      setEditPlacements(selectedComp.placements);
    } else {
      setEditPlacements([
        {
          place: 1,
          studentCode: "",
          teamId: state.teams[0]?.id ?? null,
          grade: "A",
          points: calculateSuggestedPoints(1, "A", selectedComp.isGroup),
        },
        {
          place: 2,
          studentCode: "",
          teamId: state.teams[1]?.id ?? null,
          grade: "B",
          points: calculateSuggestedPoints(2, "B", selectedComp.isGroup),
        },
      ]);
    }
  }, [selectedCompId, state.competitions.length]);

  const refreshData = async () => {
    await queryClient.invalidateQueries({ queryKey: ["fest-data"] });
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await verifyFn({ data: { passcode } });
      if (!res.ok) {
        toast.error("Incorrect passcode. Default passcode is blaze8.");
      } else {
        setUnlocked(true);
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem("blaze8_admin_pass", passcode);
        }
        toast.success("Organizer Result Desk unlocked");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePublishResult = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedComp) return;
    setBusy(true);
    try {
      const cleaned = editPlacements.filter(
        (p) =>
          (p.studentCode && p.studentCode.trim().length > 0) ||
          (p.teamId && selectedComp.isGroup) ||
          (p.customLabel && p.customLabel.trim().length > 0),
      );
      const res = await publishFn({
        data: {
          passcode,
          competitionId: selectedComp.id,
          status: editStatus,
          placements: cleaned,
          notes: editNotes.trim() || undefined,
        },
      });
      await refreshData();
      toast.success(
        res.supabaseSynced
          ? `Saved "${selectedComp.name}" & synced to Supabase!`
          : `Saved "${selectedComp.name}" locally!`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save result");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCompetition = async (e: FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) return;
    setBusy(true);
    try {
      const parseCodes = (raw: string) =>
        raw
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean);

      await upsertCompFn({
        data: {
          passcode,
          name: compName.trim(),
          zone: compZone,
          stage: compStage,
          isGroup: compIsGroup,
          participants: [
            { teamId: "der-zenix", studentCodes: parseCodes(zenixCodesInput) },
            { teamId: "der-zorvex", studentCodes: parseCodes(zorvexCodesInput) },
          ],
        },
      });
      setCompName("");
      setZenixCodesInput("");
      setZorvexCodesInput("");
      await refreshData();
      toast.success(`Added competition "${compName.trim()}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add competition");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!stuCode.trim() || !stuName.trim()) return;
    setBusy(true);
    try {
      const parts = stuName.trim().split(/\s+/);
      const shortName = parts[parts.length - 1] || stuName.trim();
      await upsertStudentFn({
        data: {
          passcode,
          code: stuCode.trim(),
          name: stuName.trim(),
          shortName,
          zone: stuZone,
          teamId: stuTeam || null,
        },
      });
      setStuCode("");
      setStuName("");
      await refreshData();
      toast.success(`Saved contestant #${stuCode.trim()} (${stuName.trim()})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save contestant");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updateSettingsFn({
        data: {
          passcode,
          announcement,
          teamBonuses: state.teams.map((t) => ({
            teamId: t.id,
            bonusPoints: Number(bonuses[t.id] ?? 0),
          })),
        },
      });
      await refreshData();
      toast.success(
        res.supabaseSynced
          ? "Settings & bonus points synced to Supabase!"
          : "Settings & bonus points saved!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  };

  const handleManualSync = async () => {
    setBusy(true);
    try {
      const res = await syncFn({ data: { passcode } });
      await refreshData();
      if (res.supabaseSynced) {
        toast.success("All fest data synced to Supabase (eeantqytjlswoshcxfen)!");
      } else {
        toast.error(
          res.supabaseMessage ||
            "Supabase table not created yet — run the SQL script below in your Supabase SQL Editor.",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync error");
    } finally {
      setBusy(false);
    }
  };

  const studentByCode = new Map(state.students.map((s) => [s.code, s]));

  if (!unlocked) {
    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-[85vh] max-w-md flex-col justify-center px-5 pt-28 pb-24"
      >
        <div className="rounded-3xl border border-border bg-card p-8 shadow-2xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/15 text-primary">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="font-display mt-5 text-center text-4xl uppercase">
            Organizer Result Desk
          </h1>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Enter the organizer passcode to publish competition winners, manage Lower/Upper/Higher
            Zone events, and sync live standings.
          </p>
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode (default: blaze8)"
              required
              className="w-full rounded-2xl border border-border bg-background px-4 py-3 text-center text-base text-foreground focus:border-primary focus:outline-none"
            />
            <Button type="submit" disabled={busy} className="w-full rounded-full py-5 font-semibold">
              {busy ? "Verifying..." : "Unlock Result Desk"}
            </Button>
          </form>
        </div>
      </main>
    );
  }

  const filteredComps = state.competitions.filter(
    (c) => zoneFilter === "all" || c.zone === zoneFilter,
  );

  // Registered students for currently selected competition
  const registeredCodesForSelected = new Set(
    selectedComp?.participants.flatMap((p) => p.studentCodes) ?? [],
  );
  const registeredStudents = state.students.filter((s) => registeredCodesForSelected.has(s.code));
  const otherStudents = state.students.filter((s) => !registeredCodesForSelected.has(s.code));

  return (
    <main id="main-content" className="mx-auto max-w-[1650px] px-5 pt-32 pb-28 md:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Live Control Center · Arts alive Blaze 8.0
          </p>
          <h1 className="font-display mt-1 text-5xl uppercase md:text-7xl">Result Desk</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              supabaseConnected
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/15 text-amber-200"
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            {supabaseConnected ? "Supabase Live" : "Local Store Active (Supabase Setup Pending)"}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.sessionStorage.removeItem("blaze8_admin_pass");
              }
              setUnlocked(false);
            }}
          >
            Lock Desk
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-border pb-4">
        {(
          [
            { id: "results", label: "1. Publish Results" },
            { id: "events", label: `2. Competitions (${state.competitions.length})` },
            { id: "students", label: `3. Contestants (${state.students.length})` },
            { id: "settings", label: "4. Bonus & Supabase Sync" },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            className="rounded-full"
            variant={activeTab === tab.id ? "default" : "outline"}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {/* ================= TAB 1: PUBLISH RESULTS ================= */}
      {activeTab === "results" && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[380px_1fr]">
          {/* Event Picker Sidebar */}
          <div className="rounded-3xl border border-border bg-card p-5">
            <h2 className="font-display text-2xl uppercase">Select Competition</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(["all", "higher", "upper", "general", "lower"] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter(z)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                    zoneFilter === z
                      ? "bg-primary text-primary-foreground"
                      : "border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>

            <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {filteredComps.map((c) => {
                const active = c.id === selectedCompId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCompId(c.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition-colors ${
                      active
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-background/50 text-foreground/85 hover:border-primary/50"
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{c.name}</p>
                      <span className="text-xs text-muted-foreground">
                        {getZoneLabel(c.zone)} · {c.stage === "stage" ? "Stage" : "Off-Stage"}
                      </span>
                    </div>
                    {c.status === "published" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <span className="text-[11px] capitalize text-muted-foreground">
                        {c.status}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Result Podium Form */}
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
            {!selectedComp ? (
              <p className="text-muted-foreground">Select a competition on the left to begin.</p>
            ) : (
              <form onSubmit={handlePublishResult} className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                  <div>
                    <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                      {getZoneLabel(selectedComp.zone)} ·{" "}
                      {selectedComp.isGroup ? "Group Event" : "Individual Event"}
                    </span>
                    <h2 className="font-display mt-2 text-4xl uppercase">{selectedComp.name}</h2>
                  </div>

                  <div>
                    <label className="block text-xs uppercase tracking-wider text-muted-foreground">
                      Result Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as "upcoming" | "ongoing" | "published")
                      }
                      className="mt-1 rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground"
                    >
                      <option value="published">Published (Live on Site)</option>
                      <option value="ongoing">Ongoing (In Progress)</option>
                      <option value="upcoming">Upcoming (Hidden Podium)</option>
                    </select>
                  </div>
                </div>

                {/* Placements List */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-primary">
                      <Trophy className="h-4 w-4" /> Winners & Points
                    </h3>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full"
                      onClick={() =>
                        setEditPlacements((prev) => [
                          ...prev,
                          {
                            place: 3,
                            studentCode: "",
                            teamId: state.teams[0]?.id ?? null,
                            grade: "B",
                            points: calculateSuggestedPoints(3, "B", selectedComp.isGroup),
                          },
                        ])
                      }
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" /> Add Placement Row
                    </Button>
                  </div>

                  {editPlacements.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid gap-3 rounded-2xl border border-border bg-background/55 p-4 sm:grid-cols-12 sm:items-end"
                    >
                      {/* Place */}
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-muted-foreground">Place</label>
                        <select
                          value={row.place}
                          onChange={(e) => {
                            const place = Number(e.target.value) as 1 | 2 | 3;
                            setEditPlacements((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? {
                                      ...p,
                                      place,
                                      points: calculateSuggestedPoints(
                                        place,
                                        p.grade,
                                        selectedComp.isGroup,
                                      ),
                                    }
                                  : p,
                              ),
                            );
                          }}
                          className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold"
                        >
                          <option value={1}>🥇 1st</option>
                          <option value={2}>🥈 2nd</option>
                          <option value={3}>🥉 3rd</option>
                        </select>
                      </div>

                      {/* Winner (Student or Group) */}
                      {selectedComp.isGroup ? (
                        <>
                          <div className="sm:col-span-3">
                            <label className="block text-xs text-muted-foreground">
                              Winning House
                            </label>
                            <select
                              value={row.teamId ?? ""}
                              onChange={(e) => {
                                const teamId = e.target.value || null;
                                const teamGroup = selectedComp.participants.find(
                                  (pg) => pg.teamId === teamId,
                                );
                                setEditPlacements((prev) =>
                                  prev.map((p, i) =>
                                    i === idx
                                      ? {
                                          ...p,
                                          teamId,
                                          studentCodes: teamGroup?.studentCodes,
                                        }
                                      : p,
                                  ),
                                );
                              }}
                              className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm"
                            >
                              <option value="">Select House...</option>
                              {state.teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs text-muted-foreground">
                              Group Label (optional)
                            </label>
                            <input
                              type="text"
                              value={row.customLabel ?? ""}
                              onChange={(e) =>
                                setEditPlacements((prev) =>
                                  prev.map((p, i) =>
                                    i === idx ? { ...p, customLabel: e.target.value } : p,
                                  ),
                                )
                              }
                              placeholder="e.g. DER ZENIX (Group A)"
                              className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm"
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="sm:col-span-4">
                            <label className="block text-xs text-muted-foreground">
                              Contestant
                            </label>
                            <select
                              value={row.studentCode ?? ""}
                              onChange={(e) => {
                                const code = e.target.value;
                                const st = studentByCode.get(code);
                                setEditPlacements((prev) =>
                                  prev.map((p, i) =>
                                    i === idx
                                      ? {
                                          ...p,
                                          studentCode: code,
                                          teamId: st?.teamId ?? p.teamId,
                                        }
                                      : p,
                                  ),
                                );
                              }}
                              className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm"
                            >
                              <option value="">Select student...</option>
                              {registeredStudents.length > 0 && (
                                <optgroup label="Registered in this Event">
                                  {registeredStudents.map((s) => (
                                    <option key={s.code} value={s.code}>
                                      #{s.code} — {s.name}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              <optgroup label="All Contestants">
                                {otherStudents.map((s) => (
                                  <option key={s.code} value={s.code}>
                                    #{s.code} — {s.name}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs text-muted-foreground">House</label>
                            <select
                              value={row.teamId ?? ""}
                              onChange={(e) =>
                                setEditPlacements((prev) =>
                                  prev.map((p, i) =>
                                    i === idx ? { ...p, teamId: e.target.value || null } : p,
                                  ),
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm"
                            >
                              <option value="">No House</option>
                              {state.teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.shortName}
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      )}

                      {/* Grade */}
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-muted-foreground">Grade</label>
                        <select
                          value={row.grade}
                          onChange={(e) => {
                            const grade = e.target.value as GradeId;
                            setEditPlacements((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? {
                                      ...p,
                                      grade,
                                      points: calculateSuggestedPoints(
                                        p.place,
                                        grade,
                                        selectedComp.isGroup,
                                      ),
                                    }
                                  : p,
                              ),
                            );
                          }}
                          className="mt-1 w-full rounded-xl border border-border bg-card px-2.5 py-2 text-sm"
                        >
                          <option value="A+">A+</option>
                          <option value="A">A</option>
                          <option value="B">B</option>
                          <option value="C">C</option>
                          <option value="none">No Grade</option>
                        </select>
                      </div>

                      {/* Points + Delete */}
                      <div className="flex items-end gap-2 sm:col-span-2">
                        <div className="flex-1">
                          <label className="block text-xs text-muted-foreground">Points</label>
                          <input
                            type="number"
                            min={0}
                            max={200}
                            value={row.points}
                            onChange={(e) =>
                              setEditPlacements((prev) =>
                                prev.map((p, i) =>
                                  i === idx ? { ...p, points: Number(e.target.value) } : p,
                                ),
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm font-bold text-primary"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditPlacements((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove row"
                          className="rounded-xl border border-border p-2.5 text-muted-foreground hover:border-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-muted-foreground">
                    Judge Note / Remark (optional)
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Optional remark shown below the result card..."
                    className="mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={busy}
                  className="rounded-full px-8 py-5 text-sm font-semibold"
                >
                  <Save className="mr-2 h-4 w-4" />
                  {busy ? "Publishing..." : `Save & Publish ${selectedComp.name}`}
                </Button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: MANAGE COMPETITIONS ================= */}
      {activeTab === "events" && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[440px_1fr]">
          <form
            onSubmit={handleCreateCompetition}
            className="h-fit space-y-4 rounded-3xl border border-border bg-card p-6"
          >
            <h2 className="font-display text-3xl uppercase">Add Competition</h2>
            <p className="text-xs text-muted-foreground">
              Add Lower Zone (201–217), spot events, or additional stage/off-stage items.
            </p>

            <div>
              <label className="block text-xs text-muted-foreground">Competition Name</label>
              <input
                type="text"
                required
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="e.g. Coloring / Story Telling / Elocution"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground">Zone</label>
                <select
                  value={compZone}
                  onChange={(e) => setCompZone(e.target.value as ZoneId)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
                >
                  {ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground">Program Type</label>
                <select
                  value={compStage}
                  onChange={(e) => setCompStage(e.target.value as ProgramStage)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
                >
                  <option value="off-stage">Off-Stage</option>
                  <option value="stage">Stage Program</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={compIsGroup}
                onChange={(e) => setCompIsGroup(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Group / Team Ensemble Event
            </label>

            <div>
              <label className="block text-xs text-muted-foreground">
                DER ZENIX Chest Codes (comma or space separated, optional)
              </label>
              <input
                type="text"
                value={zenixCodesInput}
                onChange={(e) => setZenixCodesInput(e.target.value)}
                placeholder="e.g. 201, 204, 207"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground">
                DER ZORVEX Chest Codes (comma or space separated, optional)
              </label>
              <input
                type="text"
                value={zorvexCodesInput}
                onChange={(e) => setZorvexCodesInput(e.target.value)}
                placeholder="e.g. 202, 205, 208"
                className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm"
              />
            </div>

            <Button type="submit" disabled={busy} className="w-full rounded-full py-5">
              <Plus className="mr-1.5 h-4 w-4" /> Add Competition
            </Button>
          </form>

          <div className="rounded-3xl border border-border bg-card p-6">
            <h2 className="font-display text-3xl uppercase">
              All Competitions ({state.competitions.length})
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {state.competitions.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-background/50 px-4 py-3"
                >
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <span className="text-xs text-muted-foreground">
                      {getZoneLabel(c.zone)} · {c.stage} · {c.status}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`Delete "${c.name}"?`)) return;
                      await deleteCompFn({ data: { passcode, competitionId: c.id } });
                      await refreshData();
                      toast.success(`Removed ${c.name}`);
                    }}
                    className="rounded-lg p-2 text-muted-foreground hover:text-destructive"
                    title="Delete competition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: MANAGE CONTESTANTS ================= */}
      {activeTab === "students" && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[420px_1fr]">
          <form
            onSubmit={handleSaveStudent}
            className="h-fit space-y-4 rounded-3xl border border-border bg-card p-6"
          >
            <h2 className="font-display text-3xl uppercase">Add / Update Student</h2>
            <p className="text-xs text-muted-foreground">
              Enter an existing Chest No. (e.g. 201 or 304) to assign their House, or add a new
              contestant.
            </p>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground">Chest No.</label>
                <input
                  type="text"
                  required
                  value={stuCode}
                  onChange={(e) => setStuCode(e.target.value)}
                  placeholder="201"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-muted-foreground">Full Name</label>
                <input
                  type="text"
                  required
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Student Name"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground">Zone</label>
                <select
                  value={stuZone}
                  onChange={(e) => setStuZone(e.target.value as "higher" | "upper" | "lower")}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
                >
                  <option value="lower">Lower Zone</option>
                  <option value="upper">Upper Zone</option>
                  <option value="higher">Higher Zone</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground">House</label>
                <select
                  value={stuTeam}
                  onChange={(e) => setStuTeam(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
                >
                  <option value="">Unassigned</option>
                  {state.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Button type="submit" disabled={busy} className="w-full rounded-full py-5">
              <UserPlus className="mr-1.5 h-4 w-4" /> Save Contestant
            </Button>
          </form>

          <div className="rounded-3xl border border-border bg-card p-6">
            <h2 className="font-display text-3xl uppercase">
              Contestant Roster ({state.students.length})
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Click any student to load them into the editor on the left.
            </p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {state.students.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => {
                    setStuCode(s.code);
                    setStuName(s.name);
                    setStuZone(s.zone);
                    setStuTeam(s.teamId ?? "");
                  }}
                  className="flex items-center justify-between rounded-2xl border border-border bg-background/50 px-3.5 py-2.5 text-left text-sm hover:border-primary"
                >
                  <span>
                    <strong className="text-primary">#{s.code}</strong> {s.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {s.teamId === "der-zenix"
                      ? "ZENIX"
                      : s.teamId === "der-zorvex"
                        ? "ZORVEX"
                        : s.zone}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: BONUS & SUPABASE SYNC ================= */}
      {activeTab === "settings" && (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <form
            onSubmit={handleSaveSettings}
            className="space-y-5 rounded-3xl border border-border bg-card p-6 sm:p-8"
          >
            <h2 className="font-display text-3xl uppercase">House Bonus & Banner</h2>

            <div>
              <label className="block text-xs uppercase tracking-wider text-muted-foreground">
                Portal Announcement
              </label>
              <textarea
                rows={2}
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-background p-3 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {state.teams.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-border bg-background/50 p-4"
                >
                  <label className="block text-xs font-bold uppercase text-primary">
                    {t.name} Bonus Points
                  </label>
                  <input
                    type="number"
                    value={bonuses[t.id] ?? 0}
                    onChange={(e) =>
                      setBonuses((prev) => ({ ...prev, [t.id]: Number(e.target.value) }))
                    }
                    className="mt-2 w-full rounded-xl border border-border bg-card px-3 py-2 text-lg font-bold"
                  />
                </div>
              ))}
            </div>

            <Button type="submit" disabled={busy} className="rounded-full px-7 py-5">
              <Save className="mr-2 h-4 w-4" /> Save Settings
            </Button>
          </form>

          <div className="space-y-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-3xl uppercase">Supabase Cloud Sync</h2>
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                disabled={busy}
                onClick={handleManualSync}
              >
                <RefreshCw className="mr-2 h-4 w-4" /> Sync Now
              </Button>
            </div>

            <p className="text-sm text-muted-foreground">
              Connected project: <code>eeantqytjlswoshcxfen.supabase.co</code>.{" "}
              {supabaseConnected
                ? "Cloud database table is live and syncing automatically!"
                : "To activate cloud persistence across devices, run the SQL setup below once in your Supabase SQL Editor (also saved in supabase/setup_fest_tables.sql)."}
            </p>

            {supabaseError && !supabaseConnected && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                Status: {supabaseError}
              </p>
            )}

            <div className="relative">
              <pre className="max-h-56 overflow-auto rounded-2xl border border-border bg-background p-4 text-xs text-foreground/85">
                {SQL_SNIPPET}
              </pre>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="absolute right-3 top-3 rounded-full"
                onClick={() => {
                  navigator.clipboard.writeText(SQL_SNIPPET);
                  toast.success("SQL copied! Paste into Supabase SQL Editor & click Run.");
                }}
              >
                <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy SQL
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
