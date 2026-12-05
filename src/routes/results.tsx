import { createFileRoute, Link } from "@tanstack/react-router";
import { Award, CheckCircle2, Clock, Image as ImageIcon, Search, Sparkles, Trophy } from "lucide-react";
import { useState } from "react";
import { PosterGenerator } from "@/components/poster-generator";
import { Reveal } from "@/components/site";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ZONES,
  computeStudentSummaries,
  computeTeamStandings,
  computeZoneChampions,
  festMeta,
  getZoneLabel,
  type Competition,
  type ZoneId,
} from "@/lib/fest-data";
import { useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Live Results & Leaderboard — Arts alive Blaze 8.0" },
      {
        name: "description",
        content:
          "Live DER ZENIX vs DER ZORVEX team points, zone champions, and competition results for Arts alive Blaze 8.0.",
      },
    ],
  }),
  component: ResultsPage,
});

function ResultsPage() {
  const { state } = useFestData();
  const [zoneFilter, setZoneFilter] = useState<ZoneId | "all">("all");
  const [query, setQuery] = useState("");
  const [posterComp, setPosterComp] = useState<Competition | null>(null);

  const standings = computeTeamStandings(state);
  const zoneChampions = computeZoneChampions(state);
  const studentSummaries = computeStudentSummaries(state);
  const studentByCode = new Map(state.students.map((s) => [s.code, s]));
  const teamById = new Map(state.teams.map((t) => [t.id, t]));

  const maxPoints = Math.max(1, ...standings.map((s) => s.totalPoints));

  const publishedEvents = state.competitions.filter((c) => {
    if (c.status !== "published") return false;
    if (zoneFilter !== "all" && c.zone !== zoneFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    if (c.name.toLowerCase().includes(q)) return true;
    return c.placements.some((p) => {
      const st = p.studentCode ? studentByCode.get(p.studentCode) : undefined;
      return (
        st?.name.toLowerCase().includes(q) ||
        st?.code.toLowerCase().includes(q) ||
        p.customLabel?.toLowerCase().includes(q)
      );
    });
  });

  const pendingEvents = state.competitions.filter(
    (c) => c.status !== "published" && (zoneFilter === "all" || c.zone === zoneFilter),
  );

  const individualLeaders = studentSummaries
    .filter((s) => s.individualPoints > 0 || s.achievements.length > 0)
    .sort(
      (a, b) =>
        b.individualPoints - a.individualPoints ||
        b.firstCount - a.firstCount ||
        b.secondCount - a.secondCount,
    )
    .slice(0, 8);

  return (
    <main id="main-content" className="mx-auto max-w-[1650px] px-5 pt-32 pb-28 md:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            {festMeta.fullTitle} · {festMeta.dates}
          </p>
          <h1 className="font-display animate-rise mt-2 text-6xl uppercase leading-[0.9] md:text-8xl">
            Live Results
          </h1>
        </div>
        <div className="rounded-2xl border border-border bg-card px-5 py-3 text-sm">
          <span className="text-muted-foreground">Declared Events: </span>
          <strong className="font-display text-xl text-primary">
            {state.competitions.filter((c) => c.status === "published").length}
          </strong>
          <span className="text-muted-foreground"> / {state.competitions.length}</span>
        </div>
      </div>

      {/* Team Championship Scoreboard */}
      <section className="mt-12 grid gap-6 lg:grid-cols-2" aria-label="House Points Table">
        {standings.map((entry, idx) => {
          const pct = entry.totalPoints > 0 ? Math.round((entry.totalPoints / maxPoints) * 100) : 6;
          return (
            <Reveal key={entry.team.id} delay={idx * 100}>
              <div
                className="rounded-3xl border border-border bg-card p-7 sm:p-8 shadow-xl"
                style={{ borderTopWidth: "4px", borderTopColor: entry.team.color }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Rank #{idx + 1}
                    </span>
                    <h2 className="font-display mt-1 text-4xl uppercase sm:text-5xl">
                      {entry.team.name}
                    </h2>
                    <p className="text-sm text-muted-foreground">{entry.team.tagline}</p>
                  </div>
                  <div className="text-right">
                    <span className="font-display block text-6xl leading-none text-primary">
                      {entry.totalPoints}
                    </span>
                    <span className="text-xs uppercase tracking-wider text-muted-foreground">
                      Points
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-background/70">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct}%`, backgroundColor: entry.team.color }}
                  />
                </div>

                {/* Zone Breakdown */}
                <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
                  {(["higher", "upper", "lower", "kids", "general"] as const).map((z) => (
                    <div
                      key={z}
                      className="rounded-xl border border-border/70 bg-background/45 px-3 py-2.5"
                    >
                      <span className="block text-muted-foreground capitalize">{z} Zone</span>
                      <span className="font-display mt-0.5 block text-lg text-foreground">
                        {entry.zonePoints[z]} pts
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                  <div className="flex gap-4">
                    <span>🥇 {entry.firstCount} First</span>
                    <span>🥈 {entry.secondCount} Second</span>
                    <span>🥉 {entry.thirdCount} Third</span>
                  </div>
                  {entry.team.bonusPoints !== 0 && (
                    <span className="text-primary">
                      Includes {entry.team.bonusPoints > 0 ? `+${entry.team.bonusPoints}` : entry.team.bonusPoints} bonus pts
                    </span>
                  )}
                </div>
              </div>
            </Reveal>
          );
        })}
      </section>

      {/* Zone Individual Titles: Star of the Fest & Pen of the Fest */}
      <section className="mt-14" aria-label="Zone Champions">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Zone Championship Honors
            </p>
            <h2 className="font-display mt-1 text-3xl uppercase md:text-5xl">
              Star & Pen of the Fest
            </h2>
          </div>
          <p className="max-w-md text-xs text-muted-foreground">
            <strong>Star of the Fest</strong> (On-Stage) & <strong>Pen of the Fest</strong>{" "}
            (Off-Stage) are awarded in each zone to the highest scorer with at least one 1st-place
            victory.
          </p>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {zoneChampions.map((zc) => (
            <div
              key={zc.zone}
              className="rounded-3xl border border-border bg-card p-6 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="font-display text-3xl uppercase text-primary">{zc.zoneName}</h3>
                <Sparkles className="h-5 w-5 text-primary/75" />
              </div>

              <div className="mt-4 space-y-3.5">
                {/* Star of the Fest */}
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                  <span className="block text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    ★ Star of the Fest · On-Stage
                  </span>
                  {zc.starOfTheFest.length === 0 ? (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Awaiting On-Stage results
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {zc.starOfTheFest.map((win) => (
                        <Link
                          key={win.student.code}
                          to="/students"
                          search={{ q: win.student.code }}
                          className="flex items-center justify-between gap-2 rounded-xl bg-background/55 px-3.5 py-2.5 transition-colors hover:bg-background/80"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-foreground">
                              {win.student.name}{" "}
                              <span className="font-mono text-xs text-primary">
                                (#{win.student.code})
                              </span>
                            </p>
                            <span className="text-xs text-muted-foreground">
                              {win.team?.name ?? zc.zoneName} · {win.firstCount}× 1st Place
                            </span>
                          </div>
                          <span className="font-display shrink-0 text-2xl text-primary">
                            {win.points} pts
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Pen of the Fest */}
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <span className="block text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                    ✒ Pen of the Fest · Off-Stage
                  </span>
                  {zc.penOfTheFest.length === 0 ? (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Awaiting Off-Stage results
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {zc.penOfTheFest.map((win) => (
                        <Link
                          key={win.student.code}
                          to="/students"
                          search={{ q: win.student.code }}
                          className="flex items-center justify-between gap-2 rounded-xl bg-background/55 px-3.5 py-2.5 transition-colors hover:bg-background/80"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-foreground">
                              {win.student.name}{" "}
                              <span className="font-mono text-xs text-primary">
                                (#{win.student.code})
                              </span>
                            </p>
                            <span className="text-xs text-muted-foreground">
                              {win.team?.name ?? zc.zoneName} · {win.firstCount}× 1st Place
                            </span>
                          </div>
                          <span className="font-display shrink-0 text-2xl text-primary">
                            {win.points} pts
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Individual Champions / Top Scorers */}
      {individualLeaders.length > 0 && (
        <section className="mt-14">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-primary" />
            <h2 className="font-display text-3xl uppercase md:text-4xl">
              Individual Star Performers
            </h2>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {individualLeaders.map((item, i) => (
              <Link
                key={item.student.code}
                to="/students"
                search={{ q: item.student.code }}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-1 hover:border-primary"
              >
                <div>
                  <span className="inline-block rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">
                    #{i + 1} · Chest {item.student.code}
                  </span>
                  <h3 className="mt-2 font-semibold text-base">{item.student.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {getZoneLabel(item.student.zone)}
                    {item.team ? ` · ${item.team.name}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-display block text-3xl text-primary">
                    {item.individualPoints}
                  </span>
                  <span className="text-[11px] text-muted-foreground">pts</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Search Published Results */}
      <section className="mt-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter results by zone">
            <Button
              className="rounded-full"
              variant={zoneFilter === "all" ? "default" : "outline"}
              onClick={() => setZoneFilter("all")}
            >
              All Zones
            </Button>
            {ZONES.map((z) => (
              <Button
                key={z.id}
                className="rounded-full"
                variant={zoneFilter === z.id ? "default" : "outline"}
                onClick={() => setZoneFilter(z.id)}
              >
                {z.name}
              </Button>
            ))}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by event, winner, or chest no..."
              className="w-full rounded-full border border-border bg-card py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Declared Event Results */}
        <div className="mt-8">
          <h2 className="font-display flex items-center gap-2.5 text-3xl uppercase md:text-4xl">
            <Trophy className="h-7 w-7 text-primary" /> Declared Event Podiums (
            {publishedEvents.length})
          </h2>

          {publishedEvents.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
              <Award className="mx-auto h-10 w-10 text-primary/70" />
              <h3 className="font-display mt-4 text-3xl uppercase">Awaiting Result Declaration</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                No published podiums match this filter yet. Organizers can publish winners live from
                the{" "}
                <Link to="/admin" className="text-primary underline underline-offset-4">
                  Result Desk
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {publishedEvents.map((comp) => (
                <article
                  key={comp.id}
                  className="rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                        {getZoneLabel(comp.zone)}
                      </span>
                      <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                        {comp.section === "games"
                          ? "Games"
                          : comp.stage === "stage"
                            ? "Stage Program"
                            : "Off-Stage"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPosterComp(comp)}
                        className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                      >
                        <ImageIcon className="h-3.5 w-3.5" /> Poster
                      </button>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Published
                      </span>
                    </div>
                  </div>

                  <h3 className="font-display mt-3 text-3xl uppercase">{comp.name}</h3>

                  <div className="mt-5 space-y-3">
                    {comp.placements
                      .slice()
                      .sort((a, b) => a.place - b.place)
                      .map((win, idx) => {
                        const student = win.studentCode
                          ? studentByCode.get(win.studentCode)
                          : undefined;
                        const team = win.teamId ? teamById.get(win.teamId) : undefined;
                        const medal =
                          win.place === 1 ? "🥇 1st" : win.place === 2 ? "🥈 2nd" : "🥉 3rd";

                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/55 px-4 py-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-display text-sm uppercase text-primary">
                                  {medal}
                                </span>
                                {typeof win.avgMark === "number" && (
                                  <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                                    Avg {win.avgMark}/10
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate font-semibold text-foreground">
                                {win.customLabel ? (
                                  win.customLabel
                                ) : student ? (
                                  <Link
                                    to="/students"
                                    search={{ q: student.code }}
                                    className="hover:text-primary hover:underline"
                                  >
                                    {student.name} (#{student.code})
                                  </Link>
                                ) : (
                                  team?.name || "Winner"
                                )}
                              </p>
                              {team && (
                                <span
                                  className="text-xs font-medium"
                                  style={{ color: team.accent }}
                                >
                                  {team.name}
                                </span>
                              )}
                            </div>

                            <div className="shrink-0 text-right">
                              <span className="font-display text-2xl text-primary">
                                +{win.points}
                              </span>
                              <span className="block text-[10px] uppercase text-muted-foreground">
                                Points
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {comp.notes && (
                    <p className="mt-4 text-xs italic text-muted-foreground">{comp.notes}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming / Ongoing Events Queue */}
        {pendingEvents.length > 0 && (
          <div className="mt-16">
            <h2 className="font-display flex items-center gap-2.5 text-2xl uppercase text-muted-foreground md:text-3xl">
              <Clock className="h-6 w-6 text-primary" /> Upcoming & Ongoing Competitions (
              {pendingEvents.length})
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {pendingEvents.map((comp) => (
                <Link
                  key={comp.id}
                  to="/competitions"
                  search={{ zone: comp.zone }}
                  className="flex items-center justify-between rounded-2xl border border-border bg-card/60 px-4 py-3.5 text-sm transition-colors hover:border-primary"
                >
                  <div>
                    <p className="font-semibold">{comp.name}</p>
                    <span className="text-xs text-muted-foreground">
                      {getZoneLabel(comp.zone)} · {comp.stage === "stage" ? "Stage" : "Off-Stage"}
                    </span>
                  </div>
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] capitalize text-primary">
                    {comp.status}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Public Result Poster Generator Modal */}
      <Dialog
        open={Boolean(posterComp)}
        onOpenChange={(open) => {
          if (!open) setPosterComp(null);
        }}
      >
        <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto rounded-3xl border border-primary/35 bg-card p-6 sm:p-8">
          {posterComp && (
            <div>
              <DialogTitle className="font-display text-3xl uppercase">
                {posterComp.name} — Result Poster
              </DialogTitle>
              <DialogDescription className="mt-1 mb-4 text-xs text-muted-foreground">
                Pick a color theme and download or share the official HD result poster.
              </DialogDescription>
              <PosterGenerator competition={posterComp} state={state} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
