import { Download, Palette, Share2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  getZoneLabel,
  type Competition,
  type FestState,
  type PlacementWinner,
} from "@/lib/fest-data";

export interface PosterTheme {
  id: string;
  name: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  glow: string;
  accent: string;
  swatch: string;
}

export const POSTER_THEMES: PosterTheme[] = [
  {
    id: "espresso",
    name: "Papyrus Espresso",
    bgStart: "#1f0e07",
    bgMid: "#38190d",
    bgEnd: "#160a05",
    glow: "rgba(234, 172, 76, 0.24)",
    accent: "#f3cf82",
    swatch: "#3b1a0e",
  },
  {
    id: "crimson",
    name: "Royal Crimson",
    bgStart: "#2b070b",
    bgMid: "#5c1118",
    bgEnd: "#1c0507",
    glow: "rgba(244, 162, 97, 0.24)",
    accent: "#f7d794",
    swatch: "#68141c",
  },
  {
    id: "emerald",
    name: "Imperial Emerald",
    bgStart: "#062017",
    bgMid: "#0f4231",
    bgEnd: "#04150f",
    glow: "rgba(242, 206, 126, 0.2)",
    accent: "#f2ce7e",
    swatch: "#114836",
  },
  {
    id: "sapphire",
    name: "Midnight Sapphire",
    bgStart: "#071429",
    bgMid: "#132f5e",
    bgEnd: "#050d1c",
    glow: "rgba(245, 211, 142, 0.22)",
    accent: "#f5d38e",
    swatch: "#163668",
  },
  {
    id: "plum",
    name: "Sultanate Plum",
    bgStart: "#1c0a2b",
    bgMid: "#3d185c",
    bgEnd: "#12061c",
    glow: "rgba(246, 210, 162, 0.22)",
    accent: "#f6d2a2",
    swatch: "#461c68",
  },
  {
    id: "obsidian",
    name: "Obsidian Gold",
    bgStart: "#0d0c0b",
    bgMid: "#221c16",
    bgEnd: "#090807",
    glow: "rgba(234, 184, 84, 0.22)",
    accent: "#eab854",
    swatch: "#241e18",
  },
  {
    id: "terracotta",
    name: "Terracotta Blaze",
    bgStart: "#361207",
    bgMid: "#732912",
    bgEnd: "#240b04",
    glow: "rgba(255, 216, 148, 0.25)",
    accent: "#fce3b4",
    swatch: "#7d2e16",
  },
  {
    id: "teal",
    name: "Damascus Teal",
    bgStart: "#062026",
    bgMid: "#104552",
    bgEnd: "#041418",
    glow: "rgba(244, 202, 120, 0.22)",
    accent: "#f4ca78",
    swatch: "#124b58",
  },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let cachedOverlayImg: HTMLImageElement | null = null;
function loadOverlayImage(): Promise<HTMLImageElement> {
  if (cachedOverlayImg && cachedOverlayImg.complete) {
    return Promise.resolve(cachedOverlayImg);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedOverlayImg = img;
      resolve(img);
    };
    img.onerror = (e) => reject(e);
    img.src = "/fest/poster-template-overlay.png";
  });
}

export interface PosterGeneratorProps {
  competition: Competition;
  placementsOverride?: PlacementWinner[] | undefined;
  state: FestState;
  defaultResultNumber?: string;
}

export function PosterGenerator({
  competition,
  placementsOverride,
  state,
  defaultResultNumber = "",
}: PosterGeneratorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [themeId, setThemeId] = useState<string>(POSTER_THEMES[0]!.id);
  const [resultBadge, setResultBadge] = useState<string>(defaultResultNumber);
  const [rendering, setRendering] = useState(false);

  const activeTheme = POSTER_THEMES.find((t) => t.id === themeId) ?? POSTER_THEMES[0]!;
  const placements = (placementsOverride ?? competition.placements)
    .slice()
    .sort((a, b) => a.place - b.place);

  const studentMap = new Map(state.students.map((s) => [s.code, s]));
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));

  useEffect(() => {
    let cancelled = false;

    async function renderCanvas() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      setRendering(true);
      try {
        if (typeof document !== "undefined" && document.fonts?.ready) {
          await document.fonts.ready;
        }
        const overlay = await loadOverlayImage().catch(() => null);
        if (cancelled) return;

        const W = 2400;
        const H = 1350;
        canvas.width = W;
        canvas.height = H;

        // 1. Rich Multi-Stop Background Gradient
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, activeTheme.bgStart);
        bgGrad.addColorStop(0.52, activeTheme.bgMid);
        bgGrad.addColorStop(1, activeTheme.bgEnd);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // 2. Ambient Golden Spotlight Glow
        const glowGrad = ctx.createRadialGradient(900, 420, 60, 900, 420, 980);
        glowGrad.addColorStop(0, activeTheme.glow);
        glowGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, W, H);

        // Subtle ornamental frame border in upper stage
        ctx.save();
        ctx.strokeStyle = "rgba(243, 207, 130, 0.16)";
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, 130, 110, W - 260, 795, 36);
        ctx.stroke();
        ctx.restore();

        // 3. Top-Left Category & Zone Pill (x=190, y=160)
        const sectionTag =
          competition.section === "games"
            ? "GAMES ARENA"
            : competition.stage === "stage"
              ? "STAGE PROGRAM"
              : "OFF-STAGE";
        const headerTagParts = [
          placements.length > 0 ? "OFFICIAL RESULT" : "EVENT SHOWCASE",
          resultBadge.trim() ? resultBadge.trim().toUpperCase() : null,
          getZoneLabel(competition.zone).toUpperCase(),
          sectionTag,
        ].filter(Boolean);
        const pillText = headerTagParts.join("  ·  ");

        ctx.font = '700 24px "Archivo", sans-serif';
        const pillTextWidth = ctx.measureText(pillText).width;
        const pillW = pillTextWidth + 64;
        const pillH = 54;

        ctx.save();
        drawRoundedRect(ctx, 190, 155, pillW, pillH, 27);
        ctx.fillStyle = "rgba(255, 248, 232, 0.10)";
        ctx.fill();
        ctx.strokeStyle = activeTheme.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = activeTheme.accent;
        ctx.textBaseline = "middle";
        ctx.fillText(pillText, 190 + 32, 155 + pillH / 2 + 1);
        ctx.restore();

        // 4. Event Title (Anton Display)
        const rawTitle = competition.name.toUpperCase();
        let titleSize = 104;
        ctx.font = `400 ${titleSize}px "Anton", Impact, sans-serif`;
        while (ctx.measureText(rawTitle).width > 1580 && titleSize > 58) {
          titleSize -= 4;
          ctx.font = `400 ${titleSize}px "Anton", Impact, sans-serif`;
        }
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = "#fff8eb";
        ctx.textBaseline = "top";
        ctx.fillText(rawTitle, 190, 232);
        ctx.restore();

        // Gold accent divider bar under title
        ctx.fillStyle = activeTheme.accent;
        drawRoundedRect(ctx, 190, 232 + titleSize + 18, 180, 6, 3);
        ctx.fill();

        // 5. Winners Podium Cards OR Event Matchup Showcase (y = 395..865)
        const startY = 398;
        const maxAreaH = 465;

        if (placements.length > 0) {
          const visibleWins = placements.slice(0, 4);
          const gap = visibleWins.length >= 4 ? 14 : 20;
          const cardH = Math.min(
            128,
            Math.floor((maxAreaH - gap * (visibleWins.length - 1)) / visibleWins.length),
          );

          visibleWins.forEach((win, idx) => {
            const y = startY + idx * (cardH + gap);
            const cardX = 190;
            const cardW = 1960;

            const rankColors =
              win.place === 1
                ? { badgeBg: "#f5cc6a", badgeFg: "#231207", label: "1ST PLACE", border: "rgba(245, 204, 106, 0.65)" }
                : win.place === 2
                  ? { badgeBg: "#e3dfd7", badgeFg: "#1f1d1a", label: "2ND PLACE", border: "rgba(227, 223, 215, 0.45)" }
                  : { badgeBg: "#df9b6d", badgeFg: "#261105", label: "3RD PLACE", border: "rgba(223, 155, 109, 0.45)" };

            // Card glass backdrop
            ctx.save();
            drawRoundedRect(ctx, cardX, y, cardW, cardH, 24);
            ctx.fillStyle =
              win.place === 1 ? "rgba(255, 244, 214, 0.13)" : "rgba(255, 248, 235, 0.08)";
            ctx.fill();
            ctx.strokeStyle = rankColors.border;
            ctx.lineWidth = win.place === 1 ? 3 : 2;
            ctx.stroke();

            // Rank pill on left
            const rankW = 210;
            drawRoundedRect(ctx, cardX + 18, y + 16, rankW, cardH - 32, 16);
            ctx.fillStyle = rankColors.badgeBg;
            ctx.fill();

            ctx.fillStyle = rankColors.badgeFg;
            ctx.font = `400 ${cardH > 108 ? 38 : 32}px "Anton", Impact, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(rankColors.label, cardX + 18 + rankW / 2, y + cardH / 2 + 2);

            // Winner Name & Chest Code
            const stu = win.studentCode ? studentMap.get(win.studentCode) : undefined;
            const tm = win.teamId ? teamMap.get(win.teamId) : undefined;
            const winnerName =
              win.customLabel || (stu ? stu.name : tm?.name || "Official Winner");
            const subInfoParts = [
              stu ? `CHEST #${stu.code}` : null,
              tm ? tm.name : null,
            ].filter(Boolean);

            ctx.textAlign = "left";
            ctx.fillStyle = "#fff9ef";
            ctx.font = `700 ${cardH > 108 ? 42 : 35}px "Archivo", sans-serif`;
            ctx.fillText(winnerName.toUpperCase(), cardX + rankW + 52, y + cardH * 0.4);

            ctx.fillStyle = activeTheme.accent;
            ctx.font = `600 ${cardH > 108 ? 23 : 20}px "Archivo", sans-serif`;
            ctx.fillText(subInfoParts.join("   ·   "), cardX + rankW + 52, y + cardH * 0.74);

            // Points pill on right
            const ptsText = `+${win.points} PTS`;
            ctx.textAlign = "right";
            ctx.fillStyle = rankColors.badgeBg;
            ctx.font = `400 ${cardH > 108 ? 48 : 38}px "Anton", Impact, sans-serif`;
            ctx.fillText(ptsText, cardX + cardW - 42, y + cardH / 2 + 3);
            ctx.restore();
          });
        } else {
          // Upcoming / Promo Showcase Card
          ctx.save();
          drawRoundedRect(ctx, 190, startY + 20, 1680, 300, 30);
          ctx.fillStyle = "rgba(255, 248, 232, 0.08)";
          ctx.fill();
          ctx.strokeStyle = "rgba(243, 207, 130, 0.35)";
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = activeTheme.accent;
          ctx.font = '700 28px "Archivo", sans-serif';
          ctx.textBaseline = "top";
          ctx.fillText("HOUSE CHAMPIONSHIP CONTEST", 240, startY + 68);

          ctx.fillStyle = "#fff8eb";
          ctx.font = '400 72px "Anton", Impact, sans-serif';
          ctx.fillText("DER ZENIX   VS   DER ZORVEX", 240, startY + 118);

          const entryCount = competition.participants.reduce(
            (acc, p) => acc + p.studentCodes.length,
            0,
          );
          ctx.fillStyle = "rgba(255, 248, 235, 0.78)";
          ctx.font = '500 28px "Archivo", sans-serif';
          ctx.fillText(
            entryCount > 0
              ? `${entryCount} Registered Contestants  ·  ${getZoneLabel(competition.zone)}`
              : `${getZoneLabel(competition.zone)} Official Competition`,
            240,
            startY + 225,
          );
          ctx.restore();
        }

        // 6. Composite Official PSD Artwork Frame Overlay on Top!
        if (overlay) {
          ctx.drawImage(overlay, 0, 0, W, H);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    void renderCanvas();
    return () => {
      cancelled = true;
    };
  }, [competition, activeTheme, resultBadge, placements.length]);

  const getFileName = () => {
    const safe = competition.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return `arts-alive-blaze8-${competition.zone}-${safe}-${activeTheme.id}.png`;
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = getFileName();
    a.click();
    toast.success(`Downloaded HD poster (${getFileName()})`);
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("Could not export image");
      const file = new File([blob], getFileName(), { type: "image/png" });
      if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${competition.name} — Arts alive Blaze 8.0`,
          files: [file],
        });
        return;
      }
      handleDownload();
    } catch {
      handleDownload();
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4">
        {/* Color Swatches */}
        <div>
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Palette className="h-3.5 w-3.5" /> Poster Color Theme: {activeTheme.name}
          </span>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {POSTER_THEMES.map((t) => {
              const selected = t.id === activeTheme.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  title={t.name}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                    selected
                      ? "border-primary bg-primary/20 text-foreground scale-105"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-white/30"
                    style={{ backgroundColor: t.swatch }}
                  />
                  <span className="hidden sm:inline">{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Result # Tag */}
        <div className="w-full sm:w-48">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Result Tag (optional)
          </label>
          <input
            type="text"
            value={resultBadge}
            onChange={(e) => setResultBadge(e.target.value)}
            placeholder="e.g. RESULT #05"
            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Live Canvas Preview */}
      <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-black/50 p-2 sm:p-3 shadow-2xl">
        <canvas
          ref={canvasRef}
          className="aspect-[16/9] w-full rounded-2xl object-contain"
        />
        {rendering && (
          <div className="absolute right-5 top-5 rounded-full bg-background/80 px-3 py-1 text-xs text-primary backdrop-blur">
            Rendering HD...
          </div>
        )}
      </div>

      {/* Download & Share Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" /> 2400 × 1350 HD Official Faded Papyrus
          Template
        </p>

        <div className="flex flex-wrap gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleShare}
            className="rounded-full px-5"
          >
            <Share2 className="mr-1.5 h-4 w-4" /> Share Poster
          </Button>
          <Button
            type="button"
            onClick={handleDownload}
            className="rounded-full px-6 font-bold shadow-lg"
          >
            <Download className="mr-1.5 h-4 w-4" /> Download HD PNG
          </Button>
        </div>
      </div>
    </div>
  );
}
