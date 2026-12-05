import { createFileRoute } from "@tanstack/react-router";
import { Award, QrCode, Search, Sparkles, Trophy, User } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  computeStudentSummaries,
  computeZoneChampions,
  festMeta,
  getZoneLabel,
  type StudentSummary,
  type ZoneId,
} from "@/lib/fest-data";
import { useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/students")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    return typeof search["q"] === "string" && search["q"].trim()
      ? { q: search["q"].trim() }
      : {};
  },
  head: () => ({
    meta: [
      { title: "Contestants & Chest Lookup — Arts alive Blaze 8.0" },
      {
        name: "description",
        content:
          "Search any Arts alive Blaze 8.0 contestant by Chest Number (201–217, 301–309, 401–408) or Name to view their registered events and results.",
      },
    ],
  }),
  component: StudentsPage,
});

function StudentsPage() {
  const { state } = useFestData();
  const searchParams = Route.useSearch();
  const [query, setQuery] = useState(searchParams.q ?? "");
  const [zoneFilter, setZoneFilter] = useState<Exclude<ZoneId, "general"> | "all">("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const summaries = computeStudentSummaries(state);
  const zoneChampions = computeZoneChampions(state);
  const studentTitlesMap = new Map<string, string[]>();
  for (const zc of zoneChampions) {
    for (const w of zc.starOfTheFest) {
      const arr = studentTitlesMap.get(w.student.code) ?? [];
      arr.push(`★ Star of the Fest (${zc.zoneName})`);
      studentTitlesMap.set(w.student.code, arr);
    }
    for (const w of zc.penOfTheFest) {
      const arr = studentTitlesMap.get(w.student.code) ?? [];
      arr.push(`✒ Pen of the Fest (${zc.zoneName})`);
      studentTitlesMap.set(w.student.code, arr);
    }
  }

  useEffect(() => {
    if (searchParams.q) {
      setQuery(searchParams.q);
      const exact = summaries.find(
        (s) => s.student.code.toLowerCase() === searchParams.q?.toLowerCase(),
      );
      if (exact) setSelectedCode(exact.student.code);
    }
  }, [searchParams.q, state.students.length]);

  const filtered = summaries.filter((item) => {
    if (zoneFilter !== "all" && item.student.zone !== zoneFilter) return false;
    if (teamFilter === "unassigned" && item.student.teamId !== null) return false;
    if (
      teamFilter !== "all" &&
      teamFilter !== "unassigned" &&
      item.student.teamId !== teamFilter
    ) {
      return false;
    }
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.student.code.toLowerCase().includes(q) ||
      item.student.name.toLowerCase().includes(q) ||
      item.student.shortName.toLowerCase().includes(q)
    );
  });

  const activeProfile: StudentSummary | undefined = selectedCode
    ? summaries.find((s) => s.student.code === selectedCode)
    : undefined;

  return (
    <main id="main-content" className="mx-auto max-w-[1650px] px-5 pt-32 pb-28 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Contestant Directory & Digital Badges
          </p>
          <h1 className="font-display animate-rise mt-2 text-6xl uppercase leading-[0.9] md:text-8xl">
            Contestants
          </h1>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">
          Enter your Chest Number (e.g. <strong>402</strong>, <strong>301</strong>,{" "}
          <strong>201</strong>, <strong>101</strong>) or click any card to view registered
          competitions and prizes won.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="mt-10 grid gap-4 lg:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-primary" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Chest Number (101–408) or Student Name..."
            className="w-full rounded-full border border-primary/35 bg-card py-3.5 pl-12 pr-5 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All (${state.students.length})` },
              { id: "higher", label: "Higher (401–408)" },
              { id: "upper", label: "Upper (301–309)" },
              { id: "lower", label: "Lower (201–217)" },
              { id: "kids", label: "Kids (101–107)" },
            ] as const
          ).map((z) => (
            <Button
              key={z.id}
              className="rounded-full"
              variant={zoneFilter === z.id ? "default" : "outline"}
              onClick={() => setZoneFilter(z.id)}
            >
              {z.label}
            </Button>
          ))}
        </div>
      </div>

      {/* House Filter */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTeamFilter("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            teamFilter === "all"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          All Houses
        </button>
        {state.teams.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTeamFilter(t.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              teamFilter === t.id
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setTeamFilter("unassigned")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            teamFilter === "unassigned"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          Zone Roster (No House Yet)
        </button>
      </div>

      {/* Cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((item) => (
          <button
            key={item.student.code}
            type="button"
            onClick={() => setSelectedCode(item.student.code)}
            className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-6 text-left transition-all duration-300 hover:-translate-y-1 hover:border-primary"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display rounded-xl bg-primary/15 px-3 py-1 text-xl tracking-wider text-primary">
                  #{item.student.code}
                </span>
                {item.team ? (
                  <span
                    className="rounded-full px-3 py-0.5 text-xs font-bold text-white"
                    style={{ backgroundColor: item.team.color }}
                  >
                    {item.team.name}
                  </span>
                ) : (
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
                    {getZoneLabel(item.student.zone)}
                  </span>
                )}
              </div>

              <h2 className="mt-4 text-lg font-bold text-foreground group-hover:text-primary">
                {item.student.name}
              </h2>
              <p className="text-xs text-muted-foreground">{getZoneLabel(item.student.zone)}</p>
              {(studentTitlesMap.get(item.student.code) ?? []).map((title) => (
                <span
                  key={title}
                  className="mt-2 inline-block rounded-full border border-primary/40 bg-primary/15 px-2.5 py-0.5 text-[11px] font-bold text-primary"
                >
                  {title}
                </span>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
              <span>{item.registeredEvents.length} Registered Events</span>
              {item.achievements.length > 0 ? (
                <span className="font-semibold text-primary">
                  🏆 {item.achievements.length} Won ({item.individualPoints} pts)
                </span>
              ) : (
                <span className="text-primary group-hover:underline">View Pass →</span>
              )}
            </div>
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="mt-12 rounded-3xl border border-dashed border-border bg-card/50 p-12 text-center">
          <User className="mx-auto h-10 w-10 text-muted-foreground" />
          <h2 className="font-display mt-3 text-3xl uppercase">No contestant found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Check the Chest Number (201–217, 301–309, or 401–408) or clear filters.
          </p>
        </div>
      )}

      {/* Contestant Digital Badge Modal */}
      <Dialog
        open={Boolean(activeProfile)}
        onOpenChange={(open) => {
          if (!open) setSelectedCode(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-3xl border border-primary/35 bg-card p-6 sm:p-8">
          {activeProfile && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/20 px-3 py-1 text-xs font-bold text-primary">
                      <QrCode className="h-3.5 w-3.5" /> {festMeta.edition} Pass
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {getZoneLabel(activeProfile.student.zone)}
                    </span>
                  </div>
                  <DialogTitle className="font-display mt-3 text-4xl uppercase sm:text-5xl">
                    {activeProfile.student.name}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-sm text-muted-foreground">
                    {activeProfile.team
                      ? `${activeProfile.team.name} · ${festMeta.venue}`
                      : `${getZoneLabel(activeProfile.student.zone)} · ${festMeta.venue}`}
                  </DialogDescription>
                </div>

                <div className="rounded-2xl border border-primary/40 bg-background/80 px-5 py-3 text-center">
                  <span className="block text-[10px] uppercase tracking-widest text-muted-foreground">
                    Chest No
                  </span>
                  <span className="font-display text-4xl text-primary">
                    {activeProfile.student.code}
                  </span>
                </div>
              </div>

              {/* Achievements */}
              <div className="mt-6">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
                  <Trophy className="h-4 w-4" /> Prizes & Declared Results (
                  {activeProfile.achievements.length})
                </h3>
                {activeProfile.achievements.length === 0 ? (
                  <p className="mt-2 rounded-2xl border border-dashed border-border bg-background/40 p-4 text-sm text-muted-foreground">
                    No declared prizes yet — check back as Blaze 8.0 events conclude!
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {activeProfile.achievements.map(({ competition, placement }, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3"
                      >
                        <div>
                          <p className="font-semibold">
                            {placement.place === 1
                              ? "🥇 1st Place"
                              : placement.place === 2
                                ? "🥈 2nd Place"
                                : "🥉 3rd Place"}{" "}
                            — {competition.name}
                          </p>
                          <span className="text-xs text-muted-foreground">
                            {getZoneLabel(competition.zone)} ·{" "}
                            {competition.isGroup ? "Group Ensemble" : "Individual"}
                          </span>
                        </div>
                        <span className="font-display text-xl text-primary">
                          +{placement.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Registered Competitions */}
              <div className="mt-6">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
                  <Sparkles className="h-4 w-4" /> Registered Competitions (
                  {activeProfile.registeredEvents.length})
                </h3>
                {activeProfile.registeredEvents.length === 0 ? (
                  <p className="mt-2 rounded-2xl border border-dashed border-border bg-background/40 p-4 text-sm text-muted-foreground">
                    Event assignments for this zone haven't been listed yet.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {activeProfile.registeredEvents.map(({ competition, groupLabel }) => (
                      <div
                        key={competition.id}
                        className="flex items-center justify-between rounded-2xl border border-border bg-background/55 px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold">{competition.name}</p>
                          <span className="text-xs text-muted-foreground">
                            {getZoneLabel(competition.zone)} ·{" "}
                            {competition.stage === "stage" ? "Stage" : "Off-Stage"}
                            {groupLabel ? ` · ${groupLabel}` : ""}
                          </span>
                        </div>
                        <Award className="h-4 w-4 shrink-0 text-primary/70" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
