import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Award,
  House,
  Scale,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { festMeta } from "@/lib/fest-data";

export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={`reveal ${inView ? "is-in" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-3">
      <img
        src="/fest/logo-arts-alive.png"
        alt="Arts alive Blaze 8.0"
        width={92}
        height={46}
        className="h-8 w-auto shrink-0 object-contain sm:h-10"
      />
      <span className="block text-left">
        <span className="font-display block text-sm uppercase tracking-wide leading-none text-foreground sm:text-lg md:text-xl">
          {festMeta.themeTitle} :
        </span>
        <span className="font-serif-editorial mt-0.5 hidden text-[11px] italic leading-none text-primary sm:block sm:text-xs md:text-sm">
          Traces{" "}
          <span className="font-sans text-[10px] font-bold not-italic text-[#e04832] sm:text-[11px]">
            Of
          </span>{" "}
          a Silenced Brilliance
        </span>
      </span>
    </span>
  );
}

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 20);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled
          ? "border-b border-border bg-background/85 py-3 backdrop-blur-xl"
          : "py-5"
      }`}
    >
      <div className="mx-auto flex max-w-[1800px] items-center justify-between px-5 md:px-8">
        <Link to="/" aria-label="Arts alive Blaze 8.0 Home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-2 sm:gap-5 md:gap-7" aria-label="Main navigation">
          <Link
            to="/results"
            className="hidden md:inline-block text-sm font-medium text-foreground/85 transition-colors hover:text-primary"
            activeProps={{ className: "text-primary underline underline-offset-4" }}
          >
            Results
          </Link>
          <Link
            to="/competitions"
            className="hidden md:inline-block text-sm font-medium text-foreground/85 transition-colors hover:text-primary"
            activeProps={{ className: "text-primary underline underline-offset-4" }}
          >
            Competitions
          </Link>
          <Link
            to="/students"
            className="hidden md:inline-block text-sm font-medium text-foreground/85 transition-colors hover:text-primary"
            activeProps={{ className: "text-primary underline underline-offset-4" }}
          >
            Contestants
          </Link>
          <Link
            to="/judge"
            className="group inline-flex items-center gap-1 rounded-full border border-primary/50 bg-card/90 px-3 py-2 md:px-4.5 md:py-2.5 text-xs sm:text-sm font-semibold text-primary transition-all hover:scale-105 hover:bg-primary hover:text-primary-foreground"
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Judge</span>
          </Link>
          <Link
            to="/admin"
            className="group inline-flex items-center gap-1 rounded-full bg-primary px-3 py-2 md:px-5 md:py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground transition-transform hover:scale-105"
          >
            <span className="sm:hidden">Admin</span>
            <span className="hidden sm:inline">Result Desk</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:rotate-45" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const items = [
    { label: "Home", to: "/" as const, icon: House },
    { label: "Results", to: "/results" as const, icon: Trophy },
    { label: "Events", to: "/competitions" as const, icon: Sparkles },
    { label: "Students", to: "/students" as const, icon: Users },
    { label: "Judge", to: "/judge" as const, icon: Scale },
    { label: "Admin", to: "/admin" as const, icon: ShieldCheck },
  ];

  return (
    <nav className="bottom-nav" aria-label="Quick navigation">
      {items.map(({ label, to, icon: Icon }) => {
        const active = pathname === to;
        return (
          <Link
            key={label}
            to={to}
            className="bottom-nav-item"
            data-active={active ? "true" : "false"}
            aria-label={label}
            title={label}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="overflow-hidden border-t border-border bg-[#150b05] text-foreground pb-24 md:pb-12">
      <div className="papyrus-border-strip" aria-hidden="true" />
      <div className="mx-auto max-w-[1800px] px-6 pt-16 md:px-8">
        <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-4">
              <img
                src="/fest/logo-arts-alive.png"
                alt="Arts alive Blaze 8.0"
                width={130}
                height={64}
                className="h-14 w-auto object-contain"
              />
              <img
                src="/fest/marudhwani.png"
                alt="Marudhwani"
                width={110}
                height={62}
                className="h-11 w-auto object-contain opacity-90"
              />
            </div>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {festMeta.storyLead}
            </p>
            <Link
              to="/results"
              className="group mt-6 inline-flex items-center gap-3 font-display text-4xl uppercase text-primary md:text-6xl"
            >
              View Live Results
              <ArrowUpRight className="h-9 w-9 transition-transform group-hover:rotate-45" />
            </Link>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Portal</p>
            <Link to="/" className="block text-foreground/80 hover:text-primary">
              Fest Home
            </Link>
            <Link to="/results" className="block text-foreground/80 hover:text-primary">
              Results & Leaderboard
            </Link>
            <Link to="/competitions" className="block text-foreground/80 hover:text-primary">
              All Competitions
            </Link>
            <Link to="/students" className="block text-foreground/80 hover:text-primary">
              Student & Chest Lookup
            </Link>
            <Link to="/admin" className="block text-foreground/80 hover:text-primary">
              Admin Dashboard
            </Link>
            <Link to="/judge" className="block text-foreground/80 hover:text-primary">
              Judge Evaluation Portal
            </Link>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Edition</p>
            <p className="text-foreground/90 font-medium">{festMeta.campusFest}</p>
            <p className="text-muted-foreground">{festMeta.themeTitle}: {festMeta.themeSubtitle}</p>
            <p className="text-muted-foreground">{festMeta.dates}</p>
            <p className="text-muted-foreground">{festMeta.venue}</p>
            <div className="pt-2 flex items-center gap-2 text-xs text-primary">
              <Award className="h-4 w-4" />
              <span>DER ZENIX vs DER ZORVEX</span>
            </div>
          </div>
        </div>

        <p className="footer-wordmark mt-12 select-none text-center font-display uppercase leading-[0.82] text-primary/15">
          BLAZE 8.0
        </p>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border py-6 text-xs text-muted-foreground">
          <span>© 2026 {festMeta.fullTitle} · {festMeta.venue}</span>
          <span>{festMeta.themeTitle} — {festMeta.themeSubtitle}</span>
        </div>
      </div>
    </footer>
  );
}

export function PillButton({
  to,
  href,
  children,
  variant = "solid",
}: {
  to?: "/" | "/results" | "/competitions" | "/students" | "/admin" | "/judge";
  href?: string;
  children: ReactNode;
  variant?: "solid" | "outline";
}) {
  const cls =
    variant === "solid"
      ? "bg-primary text-primary-foreground font-semibold hover:scale-105 shadow-lg shadow-black/25"
      : "border border-border bg-card/80 text-foreground hover:bg-primary hover:text-primary-foreground";
  const full = `group inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm transition-all duration-300 ${cls}`;
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={full}>
        {children}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
      </a>
    );
  }
  return (
    <Link to={to ?? "/"} className={full}>
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}
