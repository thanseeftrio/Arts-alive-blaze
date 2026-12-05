import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Gamepad2, Mic2, Palette, Search, Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ZONES, getZoneLabel, type ZoneId } from "@/lib/fest-data";
import { useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/competitions")({
  validateSearch: (search: Record<string, unknown>): { zone?: ZoneId } => {
    const z = search["zone"];
    if (z === "higher" || z === "upper" || z === "lower" || z === "kids" || z === "general") {
      return { zone: z };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "Competitions & Lineups — Arts alive Blaze 8.0" },
      {
        name: "description",
        content:
          "Browse all Stage and Off-Stage competitions, house participant lineups (DER ZENIX & DER ZORVEX), and winners across Higher, Upper, Lower, and General categories.",
      },
    ],
  }),
  component: CompetitionsPage,
});

function CompetitionsPage() {
  const { state } = useFestData();
  const searchParams = Route.useSearch();
  const [zone, setZone] = useState<ZoneId | "all">(searchParams.zone ?? "all");
  const [stageFilter, setStageFilter] = useState<"all" | "stage" | "off-stage" | "games">("all");
  const [search, setSearch] = useState("");

  const studentByCode = new Map(state.students.map((s) => [s.code, s]));
  const teamById = new Map(state.teams.map((t) => [t.id, t]));

  const filtered = state.competitions.filter((comp) => {
    if (zone !== "all" && comp.zone !== zone) return false;
    if (stageFilter === "games" && comp.section !== "games") return false;
    if (stageFilter === "stage" && comp.stage !== "stage") return false;
    if (stageFilter === "off-stage" && (comp.stage !== "off-stage" || comp.section === "games")) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    if (comp.name.toLowerCase().includes(q)) return true;
    return comp.participants.some((pg) =>
      pg.studentCodes.some((code) => {
        const st = studentByCode.get(code);
        return (
          code.toLowerCase().includes(q) ||
          st?.name.toLowerCase().includes(q) ||
          st?.shortName.toLowerCase().includes(q)
        );
      }),
    );
  });

  return (
    <main id="main-content" className="mx-auto max-w-[1650px] px-5 pt-32 pb-28 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Stage & Off-Stage Contests
          </p>
          <h1 className="font-display animate-rise mt-2 text-6xl uppercase leading-[0.9] md:text-8xl">
            Competitions
          </h1>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">
          Complete team lineups for <strong>DER ZENIX</strong> and <strong>DER ZORVEX</strong>{" "}
          across Upper Zone, Higher Zone, Lower Zone, and General Ensembles.
        </p>
      </div>

      {/* Controls */}
      <div className="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Zone filter">
          <Button
            className="rounded-full"
            variant={zone === "all" ? "default" : "outline"}
            onClick={() => setZone("all")}
          >
            All ({state.competitions.length})
          </Button>
          {ZONES.map((z) => {
            const count = state.competitions.filter((c) => c.zone === z.id).length;
            return (
              <Button
                key={z.id}
                className="rounded-full"
                variant={zone === z.id ? "default" : "outline"}
                onClick={() => setZone(z.id)}
              >
                {z.name} ({count})
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-border bg-card p-1">
            {(
              [
                { id: "all", label: "All Types" },
                { id: "stage", label: "Stage" },
                { id: "off-stage", label: "Off-Stage" },
                { id: "games", label: "Games" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStageFilter(item.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  stageFilter === item.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search event or student..."
              className="w-full rounded-full border border-border bg-card py-2 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="mt-12 rounded-3xl border border-dashed border-border bg-card/50 p-12 text-center">
          <h2 className="font-display text-3xl uppercase">No competitions in this view yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {zone === "lower"
              ? "Lower Zone (Chest 201–217) competitions can be added anytime by organizers in the Result Desk."
              : "Try clearing the search filter or switching zones."}
          </p>
          <Link
            to="/admin"
            className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground"
          >
            Add Event in Result Desk
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {filtered.map((comp) => {
            const byTeam = state.teams.map((team) => ({
              team,
              groups: comp.participants.filter((p) => p.teamId === team.id),
            }));

            return (
              <article
                key={comp.id}
                className="flex flex-col justify-between rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-lg"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                        {getZoneLabel(comp.zone)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                        {comp.section === "games" ? (
                          <>
                            <Gamepad2 className="h-3 w-3 text-primary" /> Games
                          </>
                        ) : comp.stage === "stage" ? (
                          <>
                            <Mic2 className="h-3 w-3 text-primary" /> Stage Program
                          </>
                        ) : (
                          <>
                            <Palette className="h-3 w-3 text-primary" /> Off-Stage
                          </>
                        )}
                      </span>
                      {comp.isGroup && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
                          <Users className="h-3 w-3" /> Group
                        </span>
                      )}
                    </div>

                    {comp.status === "published" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Result Declared
                      </span>
                    ) : (
                      <span className="rounded-full border border-border px-3 py-1 text-xs capitalize text-muted-foreground">
                        {comp.status}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display mt-3 text-3xl uppercase sm:text-4xl">{comp.name}</h2>

                  {/* If Published, show podium banner */}
                  {comp.status === "published" && comp.placements.length > 0 && (
                    <div className="mt-4 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-primary">
                        Official Winners
                      </p>
                      <div className="mt-2 space-y-1.5 text-sm">
                        {comp.placements
                          .slice()
                          .sort((a, b) => a.place - b.place)
                          .map((win, idx) => {
                            const st = win.studentCode
                              ? studentByCode.get(win.studentCode)
                              : undefined;
                            const tm = win.teamId ? teamById.get(win.teamId) : undefined;
                            const medal = win.place === 1 ? "🥇" : win.place === 2 ? "🥈" : "🥉";
                            return (
                              <div key={idx} className="flex items-center justify-between gap-2">
                                <span>
                                  {medal}{" "}
                                  <strong>
                                    {win.customLabel ||
                                      (st ? `${st.name} (#${st.code})` : tm?.name || "Winner")}
                                  </strong>
                                  {tm ? ` · ${tm.name}` : ""}
                                </span>
                                <span className="text-xs font-bold text-primary">
                                  {typeof win.avgMark === "number" ? `${win.avgMark}/10 · ` : ""}+
                                  {win.points} pts
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Participant Lineups per House */}
                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    {byTeam.map(({ team, groups }) => (
                      <div
                        key={team.id}
                        className="rounded-2xl border border-border/80 bg-background/50 p-4"
                      >
                        <div className="flex items-center gap-2 border-b border-border/70 pb-2.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <h3 className="font-display text-lg uppercase tracking-wide">
                            {team.name}
                          </h3>
                        </div>

                        {groups.length === 0 ||
                        groups.every((g) => g.studentCodes.length === 0) ? (
                          <p className="mt-3 text-xs text-muted-foreground">No entries listed</p>
                        ) : (
                          <div className="mt-3 space-y-3">
                            {groups.map((g, gi) => (
                              <div key={gi}>
                                {g.groupLabel && (
                                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-primary">
                                    {g.groupLabel}
                                  </span>
                                )}
                                <div className="flex flex-wrap gap-1.5">
                                  {g.studentCodes.map((code) => {
                                    const st = studentByCode.get(code);
                                    return (
                                      <Link
                                        key={code}
                                        to="/students"
                                        search={{ q: code }}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs transition-colors hover:border-primary hover:text-primary"
                                      >
                                        <span className="font-mono text-[11px] text-primary">
                                          #{code}
                                        </span>
                                        <span className="font-medium">
                                          {st ? st.name : code}
                                        </span>
                                      </Link>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
