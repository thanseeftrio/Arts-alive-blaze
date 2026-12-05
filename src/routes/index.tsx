import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  Calendar,
  MapPin,
  Medal,
  Search,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { PillButton, Reveal } from "@/components/site";
import {
  ZONES,
  computeStudentSummaries,
  computeTeamStandings,
  computeZoneChampions,
  festMeta,
  getZoneLabel,
} from "@/lib/fest-data";
import { useFestData } from "@/lib/use-fest";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Arts alive — Blaze 8.0 | Faded Papyrus" },
      {
        name: "description",
        content:
          "Ansariya Campus Sullia student fest (Dec 4–7, 2026) — Live competition results, DER ZENIX vs DER ZORVEX standings, and contestant lookup.",
      },
      { property: "og:title", content: "Arts alive — Blaze 8.0 | Faded Papyrus" },
      {
        property: "og:description",
        content: "Faded Papyrus: Traces Of a Silenced Brilliance — Live results & competitions.",
      },
    ],
  }),
  component: Index,
});

function Line({ text, delay }: { text: string; delay: number }) {
  return (
    <span className="block overflow-hidden">
      <span className="animate-rise block" style={{ animationDelay: `${delay}ms` }}>
        {text}
      </span>
    </span>
  );
}

const zoneArenaSteps = [
  {
    t: "Lower Zone",
    d: "17 rising young contestants (Chest 201–217) stepping onto the canvas of foundational arts and expression.",
    tag: "Codes 201–217",
  },
  {
    t: "Upper Zone",
    d: "Spell Bee, Quiz, Handwriting, Kithab Test, Craft, Qirath, and Solo Song contested fiercely across houses.",
    tag: "Codes 301–309",
  },
  {
    t: "Higher Zone",
    d: "Mehandi, Calligraphy, Essay, Spot Magazine, Video Editing, Best Out of Waste, and Arabic Baith.",
    tag: "Codes 401–408",
  },
  {
    t: "General Stage",
    d: "Grand house ensembles in Burdha, Mala, Kissa Paat, and Nasheeda crowning the overall Blaze 8.0 champion.",
    tag: "House Showdown",
  },
];

function ArenaZonesSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  const [enteredCards, setEnteredCards] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const cardColors = [
    { background: "#f3d48c", foreground: "#231208" },
    { background: "#d6512c", foreground: "#fff8ee" },
    { background: "#3a2114", foreground: "#f6ebd8" },
    { background: "#b82921", foreground: "#fff8ee" },
  ];

  return (
    <section
      ref={sectionRef}
      id="zones"
      className={`process-section ${inView ? "process-visible" : ""} ${
        enteredCards === zoneArenaSteps.length ? "process-entered" : ""
      }`}
      aria-labelledby="zones-title"
    >
      <div className="process-inner">
        <div className="process-heading">
          <h2 id="zones-title" className="font-display text-6xl uppercase md:text-8xl">
            Four Arenas
          </h2>
          <p>
            Thirty-four contestants across three student zones and flagship house ensembles competing
            from December 4 to 7, 2026.
          </p>
        </div>
        <div className="process-stage">
          <svg
            className="process-path"
            viewBox="0 0 1200 450"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              pathLength="1"
              d="M-20 70 C100 70 110 155 270 155 S440 225 600 135 S780 65 900 145 S1080 220 1220 120"
            />
          </svg>
          <span className="process-star" aria-hidden="true" />
          <ol className="process-grid">
            {zoneArenaSteps.map((step, index) => {
              const color = cardColors[index]!;
              return (
                <li
                  key={step.t}
                  className="process-card"
                  onAnimationEnd={(event) => {
                    if (event.animationName === "process-card-enter") {
                      setEnteredCards((count) => Math.min(zoneArenaSteps.length, count + 1));
                    }
                  }}
                  style={
                    {
                      "--card-background": color.background,
                      "--card-foreground": color.foreground,
                      "--card-index": index,
                    } as CSSProperties
                  }
                >
                  <span className="process-number">0{index + 1}</span>
                  {step.tag && (
                    <span className={`process-badge process-badge-${index === 3 ? 3 : 0}`}>
                      {step.tag}
                    </span>
                  )}
                  <div className="process-copy">
                    <h3>{step.t}</h3>
                    <p>{step.d}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Index() {
  const { state } = useFestData();
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState("");

  const standings = computeTeamStandings(state);
  const zoneChampions = computeZoneChampions(state);
  const crownedHonors = zoneChampions.flatMap((zc) => [
    ...zc.starOfTheFest.map((w) => ({ title: `★ Star of the Fest · ${zc.zoneName}`, winner: w })),
    ...zc.penOfTheFest.map((w) => ({ title: `✒ Pen of the Fest · ${zc.zoneName}`, winner: w })),
  ]);
  const studentSummaries = computeStudentSummaries(state);
  const publishedComps = state.competitions
    .filter((c) => c.status === "published")
    .slice()
    .reverse();

  const studentByCode = new Map(state.students.map((s) => [s.code, s]));
  const teamById = new Map(state.teams.map((t) => [t.id, t]));

  const topScorers = studentSummaries
    .filter((s) => s.individualPoints > 0 || s.achievements.length > 0)
    .sort((a, b) => b.individualPoints - a.individualPoints || b.firstCount - a.firstCount)
    .slice(0, 4);

  const onHeroSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    navigate({ to: "/students", search: q ? { q } : {} });
  };

  const marqueeItems = [
    "Al-Zahrawi · Surgery",
    "Ibn al-Haytham · Optics",
    "Al-Jazari · Automata",
    "Al-Khwarizmi · Algebra",
    "DER ZENIX",
    "DER ZORVEX",
    "Ansariya Campus, Sullia",
    "Dec 4, 5, 6, 7 · 2026",
  ];

  return (
    <main id="main-content">
      {/* ================= HERO ================= */}
      <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 pt-32 pb-20 text-center md:pt-36">
        <Link
          to="/results"
          className="animate-fade-up mb-6 inline-flex flex-wrap items-center justify-center gap-2.5 rounded-full border border-border bg-card/90 px-4 py-2 text-xs sm:text-sm shadow-md backdrop-blur"
        >
          <span className="animate-pulse-dot h-2 w-2 rounded-full bg-live" />
          <span className="font-semibold text-primary">{festMeta.dates}</span>
          <span className="h-3.5 w-px bg-border" />
          <span className="text-muted-foreground">{festMeta.venue}</span>
          <ArrowRight className="h-3.5 w-3.5 text-primary" />
        </Link>

        {/* Logo flanked by stickers on mobile & tablet (desktop uses the absolute stickers below) */}
        <div className="mb-5 flex w-full max-w-md items-center justify-between gap-2 sm:max-w-2xl xl:w-auto xl:max-w-none xl:justify-center">
          <span
            className="animate-float sticker-lime shadow-sticker -ml-2 inline-flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center text-sticker-ink sm:ml-0 sm:h-24 sm:w-24 xl:hidden"
            style={{
              ["--r" as string]: "-8deg",
              clipPath:
                "polygon(50% 0,61% 12%,78% 6%,80% 23%,96% 28%,88% 43%,100% 55%,85% 64%,90% 82%,72% 82%,64% 98%,50% 88%,36% 98%,28% 82%,10% 82%,15% 64%,0 55%,12% 43%,4% 28%,20% 23%,22% 6%,39% 12%)",
              animationDelay: "500ms",
            }}
            aria-hidden="true"
          >
            <span className="font-display text-2xl leading-none sm:text-3xl">
              {state.competitions.length}
            </span>
            <span className="text-[9px] font-bold uppercase sm:text-[10px]">Events</span>
          </span>

          <img
            src="/fest/logo-hero-icons.png"
            alt="Arts alive Blaze 8.0 emblem"
            width={200}
            height={100}
            className="animate-fade-up h-[88px] w-auto min-w-0 object-contain sm:h-32 xl:h-28"
            style={{ animationDelay: "80ms" }}
          />

          <span
            className="animate-float sticker-sun shadow-sticker -mr-2 inline-flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-2 border-foreground/30 text-sticker-ink sm:mr-0 sm:h-20 sm:w-20 xl:hidden"
            style={{ ["--r" as string]: "9deg", animationDelay: "650ms" }}
            aria-hidden="true"
          >
            <span className="font-display text-xl leading-none sm:text-2xl">8.0</span>
            <span className="mt-0.5 text-[7px] font-bold uppercase tracking-wider sm:text-[8px]">
              Blaze Edition
            </span>
          </span>
        </div>

        <h1 className="font-display text-[14.5vw] uppercase leading-[0.88] tracking-tight text-foreground md:text-[8.2vw]">
          <span className="sr-only">
            Arts alive Blaze 8.0 — Faded Papyrus: Traces Of a Silenced Brilliance
          </span>
          <span aria-hidden="true">
            <Line text="ARTS ALIVE" delay={120} />
            <Line text="BLAZE 8.0 FEST" delay={260} />
          </span>
        </h1>

        {/* Pill stickers on mobile & tablet */}
        <div className="mt-6 flex w-full max-w-md items-center justify-between gap-3 sm:max-w-2xl xl:hidden" aria-hidden="true">
          <span
            className="animate-float sticker-orange shadow-sticker -ml-2 inline-block rounded-full border-2 border-primary/40 px-4 py-1.5 text-sm font-bold text-white sm:ml-0 sm:px-5 sm:py-2 sm:text-base"
            style={{ ["--r" as string]: "-6deg", animationDelay: "800ms" }}
          >
            Dec 4, 5, 6, 7
          </span>
          <span
            className="animate-float sticker-pink shadow-sticker -mr-2 inline-block rounded-full border-2 border-primary/35 px-4 py-1.5 text-sm font-bold text-white sm:mr-0 sm:px-5 sm:py-2 sm:text-base"
            style={{ ["--r" as string]: "5deg", animationDelay: "950ms" }}
          >
            ZENIX vs ZORVEX
          </span>
        </div>

        {/* Floating fest stickers */}
        <span
          className="animate-float sticker-orange shadow-sticker absolute left-[6%] top-[23%] hidden rounded-full border-2 border-primary/40 px-6 py-2.5 text-lg font-bold text-white xl:block"
          style={{ ["--r" as string]: "-10deg", animationDelay: "550ms" }}
        >
          Dec 4, 5, 6, 7
        </span>
        <span
          className="animate-float sticker-sun shadow-sticker absolute right-[7%] top-[20%] hidden h-28 w-28 flex-col items-center justify-center rounded-full border-2 border-foreground/30 text-sticker-ink xl:flex"
          style={{ ["--r" as string]: "9deg", animationDelay: "700ms" }}
        >
          <span className="font-display text-3xl leading-none">8.0</span>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-wider">Blaze Edition</span>
        </span>
        <span
          className="animate-float sticker-lime shadow-sticker absolute bottom-[27%] left-[6%] hidden h-34 w-34 flex-col items-center justify-center border-2 border-foreground/30 text-sticker-ink xl:flex"
          style={{
            ["--r" as string]: "-7deg",
            clipPath:
              "polygon(50% 0,61% 12%,78% 6%,80% 23%,96% 28%,88% 43%,100% 55%,85% 64%,90% 82%,72% 82%,64% 98%,50% 88%,36% 98%,28% 82%,10% 82%,15% 64%,0 55%,12% 43%,4% 28%,20% 23%,22% 6%,39% 12%)",
            animationDelay: "850ms",
          }}
        >
          <span className="font-display text-3xl leading-none">{state.competitions.length}</span>
          <span className="text-[11px] font-bold uppercase">Events</span>
        </span>
        <span
          className="animate-float sticker-pink shadow-sticker absolute bottom-[26%] right-[6%] hidden rounded-full border-2 border-primary/35 px-7 py-3 text-base font-bold text-white xl:block"
          style={{ ["--r" as string]: "6deg", animationDelay: "1000ms" }}
        >
          ZENIX vs ZORVEX
        </span>

        {/* Instant Student / Chest Search */}
        <form
          onSubmit={onHeroSearch}
          className="animate-fade-up mx-auto mt-8 flex w-full max-w-xl items-center gap-2 rounded-full border border-primary/35 bg-card/90 p-2 shadow-xl backdrop-blur"
          style={{ animationDelay: "480ms" }}
        >
          <Search className="ml-3 h-5 w-5 shrink-0 text-primary" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Enter Chest No. (e.g. 402, 301, 201) or Student Name..."
            aria-label="Search student by chest number or name"
            className="w-full bg-transparent px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-base"
          />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground transition-transform hover:scale-105"
          >
            Find Student
          </button>
        </form>

        <div
          className="animate-fade-up mt-7 flex flex-wrap justify-center gap-3"
          style={{ animationDelay: "600ms" }}
        >
          <PillButton to="/results">Live Leaderboard & Results</PillButton>
          <PillButton to="/competitions" variant="outline">
            Explore Competitions ({state.competitions.length})
          </PillButton>
          <PillButton to="/students" variant="outline">
            All Contestants ({state.students.length})
          </PillButton>
        </div>

        {/* Marquee */}
        <div
          className="animate-fade-up mt-16 w-full max-w-6xl"
          style={{ animationDelay: "750ms" }}
        >
          <div className="flex items-center gap-4 text-xs uppercase tracking-widest text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            <span>{festMeta.campusFest}</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="mt-5 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
            <div className="animate-marquee flex w-max gap-12">
              {[...marqueeItems, ...marqueeItems].map((item, i) => (
                <span
                  key={`${item}-${i}`}
                  className="font-display whitespace-nowrap text-2xl uppercase tracking-wide text-primary/65 sm:text-3xl"
                >
                  ✦ {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="papyrus-border-strip" aria-hidden="true" />

      {/* ================= LIVE HOUSE SCOREBOARD ================= */}
      <section className="mx-auto max-w-[1600px] px-5 py-20 md:px-8">
        <Reveal className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Live Championship Standings
            </p>
            <h2 className="font-display mt-2 text-5xl uppercase md:text-7xl">
              House Battleground
            </h2>
          </div>
          <Link
            to="/results"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4"
          >
            Full results & zone breakdown <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>

        <div className="grid gap-6 lg:grid-cols-2">
          {standings.map((entry, idx) => {
            const isLeading = idx === 0 && entry.totalPoints > 0;
            return (
              <Reveal key={entry.team.id} delay={idx * 120}>
                <div
                  className="relative overflow-hidden rounded-3xl border border-border bg-card p-7 sm:p-9 shadow-xl transition-transform duration-500 hover:-translate-y-1"
                  style={{
                    borderTopWidth: "4px",
                    borderTopColor: entry.team.color,
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="inline-block h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: entry.team.color }}
                        />
                        <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                          House #{idx + 1}
                        </span>
                        {isLeading && (
                          <span className="rounded-full bg-primary/20 px-3 py-0.5 text-xs font-semibold text-primary">
                            Leading
                          </span>
                        )}
                      </div>
                      <h3 className="font-display mt-2 text-4xl uppercase sm:text-6xl">
                        {entry.team.name}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">{entry.team.tagline}</p>
                    </div>

                    <div className="text-right">
                      <span className="font-display block text-6xl leading-none text-primary sm:text-7xl">
                        {entry.totalPoints}
                      </span>
                      <span className="mt-1 block text-xs uppercase tracking-widest text-muted-foreground">
                        Total Points
                      </span>
                    </div>
                  </div>

                  <div className="mt-7 grid grid-cols-3 gap-3 border-t border-border pt-5 text-center">
                    <div className="rounded-2xl bg-background/55 p-3">
                      <span className="block text-xs text-muted-foreground">1st Place</span>
                      <span className="font-display mt-1 block text-2xl text-[#f5d07a]">
                        🥇 {entry.firstCount}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-background/55 p-3">
                      <span className="block text-xs text-muted-foreground">2nd Place</span>
                      <span className="font-display mt-1 block text-2xl text-[#dfd9d0]">
                        🥈 {entry.secondCount}
                      </span>
                    </div>
                    <div className="rounded-2xl bg-background/55 p-3">
                      <span className="block text-xs text-muted-foreground">3rd Place</span>
                      <span className="font-display mt-1 block text-2xl text-[#d89364]">
                        🥉 {entry.thirdCount}
                      </span>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>

        {/* Latest Published Results Preview */}
        <Reveal delay={180} className="mt-10 rounded-3xl border border-border bg-card/70 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-primary" />
              <h3 className="font-display text-2xl uppercase tracking-wide">
                {publishedComps.length > 0
                  ? `Recently Declared Results (${publishedComps.length})`
                  : "Results Desk Ready for Dec 4–7"}
              </h3>
            </div>
            <span className="text-xs text-muted-foreground">
              {publishedComps.length} of {state.competitions.length} events declared
            </span>
          </div>

          {publishedComps.length === 0 ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border bg-background/40 p-6">
              <div>
                <p className="font-medium text-foreground">
                  All {state.competitions.length} competitions and {state.students.length}{" "}
                  contestants are registered and ready!
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  As soon as judges announce winners during Dec 4–7, live podium placements and
                  house points appear here automatically.
                </p>
              </div>
              <PillButton to="/competitions" variant="outline">
                Browse Event Lineups
              </PillButton>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {publishedComps.slice(0, 6).map((comp) => (
                <div
                  key={comp.id}
                  className="rounded-2xl border border-border bg-background/60 p-5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-primary">
                    <span className="font-semibold uppercase">{getZoneLabel(comp.zone)}</span>
                    <span className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground">
                      {comp.stage === "stage" ? "Stage" : "Off-Stage"}
                    </span>
                  </div>
                  <h4 className="font-display mt-2 text-2xl uppercase">{comp.name}</h4>
                  <ul className="mt-3 space-y-2 text-sm">
                    {comp.placements
                      .slice()
                      .sort((a, b) => a.place - b.place)
                      .map((p, idx) => {
                        const st = p.studentCode ? studentByCode.get(p.studentCode) : undefined;
                        const tm = p.teamId ? teamById.get(p.teamId) : undefined;
                        const medal = p.place === 1 ? "🥇" : p.place === 2 ? "🥈" : "🥉";
                        return (
                          <li key={idx} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              {medal}{" "}
                              <strong className="font-medium">
                                {p.customLabel ||
                                  (st ? `${st.name} (#${st.code})` : tm?.name || "Winner")}
                              </strong>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-primary">
                              +{p.points} pts
                            </span>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {crownedHonors.length > 0 && (
            <div className="mt-6 border-t border-border pt-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Zone Champions — Star & Pen of the Fest
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {crownedHonors.map((h) => (
                  <Link
                    key={`${h.title}-${h.winner.student.code}`}
                    to="/students"
                    search={{ q: h.winner.student.code }}
                    className="flex items-center justify-between rounded-2xl border border-primary/35 bg-primary/10 px-4 py-3 transition-colors hover:border-primary"
                  >
                    <div>
                      <span className="block text-[11px] font-bold uppercase text-primary">
                        {h.title}
                      </span>
                      <p className="mt-0.5 font-semibold">
                        {h.winner.student.name} (#{h.winner.student.code})
                      </p>
                      <span className="text-xs text-muted-foreground">
                        {h.winner.team?.name ?? ""}
                      </span>
                    </div>
                    <span className="font-display text-2xl text-primary">
                      {h.winner.points} pts
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {topScorers.length > 0 && (
            <div className="mt-6 border-t border-border pt-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Leading Individual Performers
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {topScorers.map((item) => (
                  <Link
                    key={item.student.code}
                    to="/students"
                    search={{ q: item.student.code }}
                    className="flex items-center justify-between rounded-2xl border border-border bg-background/50 px-4 py-3 transition-colors hover:border-primary"
                  >
                    <div>
                      <span className="text-xs text-primary">#{item.student.code}</span>
                      <p className="font-semibold">{item.student.name}</p>
                      <span className="text-xs text-muted-foreground">
                        {item.team?.name ?? getZoneLabel(item.student.zone)}
                      </span>
                    </div>
                    <span className="font-display text-2xl text-primary">
                      {item.individualPoints} pts
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Reveal>
      </section>

      {/* ================= FOUR ARENAS (ANIMATED CURVED PATH) ================= */}
      <ArenaZonesSection />

      {/* ================= FADED PAPYRUS STORY & ARTWORK ================= */}
      <section className="mx-auto max-w-[1600px] px-5 py-24 md:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
          <Reveal>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-primary">
              <Sparkles className="h-3.5 w-3.5" /> Theme Chronicle · {festMeta.kannadaTitle}
            </div>
            <img
              src="/fest/faded-papyrus-light.png"
              alt="Faded Papyrus: Traces Of a Silenced Brilliance"
              width={560}
              height={278}
              className="mt-6 w-full max-w-md object-contain"
            />
            <p className="mt-6 text-lg leading-relaxed text-foreground/90 md:text-xl">
              {festMeta.storyFull}
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {festMeta.scholars.map((s) => (
                <div
                  key={s.name}
                  className="rounded-2xl border border-border bg-card/80 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-2xl uppercase text-primary">{s.name}</h3>
                    <Medal className="h-4 w-4 text-primary/70" />
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-foreground/75">
                    {s.field}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.note}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delay={150} className="flex flex-col items-center">
            <div className="relative rounded-3xl border border-primary/25 bg-gradient-to-b from-[#2c170c] to-[#170c06] p-8 shadow-2xl">
              <img
                src="/fest/arch-manuscript.png"
                alt="Faded Papyrus golden archway, astrolabe, gramophone, and illuminated scroll"
                width={385}
                height={518}
                className="mx-auto w-full max-w-[340px] object-contain drop-shadow-[0_24px_36px_rgba(0,0,0,0.65)]"
              />
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" /> {festMeta.dates}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-primary" /> {festMeta.venue}
                </span>
              </div>
            </div>
          </Reveal>
        </div>

        {/* Official Fest Posters Showcase */}
        <Reveal delay={120} className="mt-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                Official Visual Archive
              </p>
              <h2 className="font-display mt-1 text-4xl uppercase md:text-6xl">
                Blaze 8.0 Editions
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <PillButton to="/competitions" variant="outline">
                All 19 Competitions
              </PillButton>
              <PillButton to="/students">Contestant Directory</PillButton>
            </div>
          </div>

          <div className="grid gap-8 md:grid-cols-2">
            <figure className="overflow-hidden rounded-3xl border border-border bg-card p-4 shadow-xl">
              <img
                src="/fest/poster-story.jpg"
                alt="Arts alive Blaze 8.0 Faded Papyrus Unfolded theme poster"
                loading="lazy"
                className="aspect-[4/5] w-full rounded-2xl object-cover"
              />
              <figcaption className="mt-4 flex items-center justify-between px-2 text-sm">
                <span className="font-semibold">Faded Papyrus — Unfolded Chronicle</span>
                <span className="text-xs text-primary">{festMeta.dates}</span>
              </figcaption>
            </figure>

            <figure className="overflow-hidden rounded-3xl border border-border bg-card p-4 shadow-xl">
              <img
                src="/fest/poster-arch.jpg"
                alt="Arts alive Blaze 8.0 Golden Archway emblem poster"
                loading="lazy"
                className="aspect-[4/5] w-full rounded-2xl object-cover"
              />
              <figcaption className="mt-4 flex items-center justify-between px-2 text-sm">
                <span className="font-semibold">Ansariya Campus Fest · Crest & Scroll</span>
                <span className="text-xs text-primary">{festMeta.venue}</span>
              </figcaption>
            </figure>
          </div>
        </Reveal>

        {/* Quick Zone Directory Cards */}
        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {ZONES.map((z, i) => {
            const eventCount = state.competitions.filter((c) => c.zone === z.id).length;
            const studentCount =
              z.id === "general"
                ? state.students.filter((s) => s.teamId !== null).length
                : state.students.filter((s) => s.zone === z.id).length;
            return (
              <Reveal key={z.id} delay={i * 80}>
                <Link
                  to="/competitions"
                  search={{ zone: z.id }}
                  className="group flex h-full flex-col justify-between rounded-3xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary"
                >
                  <div>
                    <span className="inline-block rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                      {z.codeRange}
                    </span>
                    <h3 className="font-display mt-4 text-3xl uppercase group-hover:text-primary">
                      {z.name}
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">{z.description}</p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-primary" /> {eventCount} Events
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-primary" /> {studentCount} Students
                    </span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>
    </main>
  );
}
