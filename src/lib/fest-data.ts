import { z } from "zod";

export type ZoneId = "higher" | "upper" | "lower" | "kids" | "general";
export type TeamId = "der-zenix" | "der-zorvex" | (string & {});
export type ProgramStage = "off-stage" | "stage";
export type EventSection = "arts" | "games";
export type GradeId = "A+" | "A" | "B" | "C" | "none";

export interface ZoneMeta {
  id: ZoneId;
  name: string;
  shortName: string;
  codeRange: string;
  description: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  tagline: string;
  color: string;
  accent: string;
  bonusPoints: number;
}

export interface Student {
  code: string; // e.g. "401", "301", "201"
  name: string;
  shortName: string;
  zone: Exclude<ZoneId, "general">;
  teamId: string | null;
}

export interface ParticipantGroup {
  teamId: string;
  groupLabel?: string | undefined; // e.g. "Group A", "Group B" for Mala & Kissa Paat
  studentCodes: string[];
}

export interface PlacementWinner {
  place: 1 | 2 | 3;
  studentCode?: string | undefined; // for individual winners (or lead representative)
  studentCodes?: string[] | undefined; // for group events
  teamId: string | null;
  customLabel?: string | undefined; // optional e.g. "DER ZENIX (Group A)"
  grade: GradeId;
  points: number;
  avgMark?: number | undefined;
  j1Mark?: number | undefined;
  j2Mark?: number | undefined;
}

export interface Competition {
  id: string;
  name: string;
  zone: ZoneId;
  stage: ProgramStage;
  section?: EventSection | undefined;
  isGroup: boolean;
  participants: ParticipantGroup[];
  status: "upcoming" | "ongoing" | "published";
  publishedAt?: string | undefined;
  placements: PlacementWinner[];
  notes?: string | undefined;
}

export interface FestState {
  version: number;
  announcement: string;
  teams: Team[];
  students: Student[];
  competitions: Competition[];
  updatedAt: string;
}

export const festMeta = {
  name: "Arts alive",
  edition: "Blaze 8.0",
  fullTitle: "Arts alive — Blaze 8.0",
  campusFest: "Ansariya Campus Fest · Blaze 08",
  themeTitle: "FADED PAPYRUS",
  themeSubtitle: "Traces Of a Silenced Brilliance",
  kannadaTitle: "ಮರುಧ್ವನಿ",
  dates: "Dec 4, 5, 6, 7 · 2026",
  venue: "Ansariya Campus, Sullia",
  scholars: [
    {
      name: "Al-Zahrawi",
      field: "Surgery & Medicine",
      note: "Pioneered surgical instruments and clinical encyclopedias that guided physicians for centuries.",
    },
    {
      name: "Ibn al-Haytham",
      field: "Optics & Scientific Method",
      note: "Transformed the study of light, vision, and experimental proof through Kitab al-Manazir.",
    },
    {
      name: "Al-Jazari",
      field: "Automata & Engineering",
      note: "Designed ingenious water clocks, crankshafts, and programmable mechanical marvels.",
    },
    {
      name: "Al-Khwarizmi",
      field: "Algebra & Astronomy",
      note: "Laid the foundations of algebra and algorithmic computation across civilizations.",
    },
  ],
  storyLead:
    "Great discoveries may fade from memory, but truth leaves traces across time. FADED PAPYRUS is an invitation to turn those forgotten pages once again — to rediscover the minds behind the masterpieces and trace the journey of knowledge across civilizations.",
  storyFull:
    "Across the pages of history, there once flourished a remarkable world of knowledge, shaped by minds whose curiosity pushed the boundaries of human understanding. From the surgical brilliance of Al-Zahrawi and the pioneering studies of Ibn al-Haytham to the ingenious machines of Al-Jazari and the mathematical legacy of Al-Khwarizmi, their discoveries transformed medicine, optics, engineering, astronomy and mathematics. Because the passage of time may wear away the ink, languages may transform names, and history may overlook its creators — the light of knowledge does not simply disappear.",
} as const;

export const ZONES: ZoneMeta[] = [
  {
    id: "higher",
    name: "Higher Zone",
    shortName: "Higher",
    codeRange: "401 – 408",
    description: "Senior scholars competing in literary, visual, digital media, and Arabic stage arts.",
  },
  {
    id: "upper",
    name: "Upper Zone",
    shortName: "Upper",
    codeRange: "301 – 309",
    description: "Intermediate contenders in Spell Bee, Quiz, Kithab Test, Craft, Qirath, and Solo Song.",
  },
  {
    id: "lower",
    name: "Lower Zone",
    shortName: "Lower",
    codeRange: "201 – 217",
    description: "Rising young talents across foundational stage and off-stage competitions.",
  },
  {
    id: "kids",
    name: "Kids Zone",
    shortName: "Kids",
    codeRange: "101 – 107",
    description: "Budding junior stars competing in Drawing, Single Song, Group Song, and Games.",
  },
  {
    id: "general",
    name: "General Category",
    shortName: "General",
    codeRange: "Team Ensembles",
    description: "Flagship house ensembles uniting zones in Burdha, Mala, Kissa Paat, and Nasheeda.",
  },
];

export const FIXED_PLACEMENT_POINTS = {
  1: 10,
  2: 7,
  3: 4,
} as const;

export const DEFAULT_POINTS = {
  individual: FIXED_PLACEMENT_POINTS,
  group: FIXED_PLACEMENT_POINTS,
  gradeBonus: { "A+": 0, A: 0, B: 0, C: 0, none: 0 },
} as const;

export function calculateSuggestedPoints(
  place: 1 | 2 | 3,
  _grade: GradeId = "none",
  _isGroup = false,
): number {
  return FIXED_PLACEMENT_POINTS[place];
}

export interface EvaluatableEntry {
  entryKey: string;
  label: string;
  chestCode?: string | undefined;
  studentCode?: string | undefined;
  studentCodes?: string[] | undefined;
  memberNames?: string[] | undefined;
  teamId: string | null;
  teamName: string;
  groupLabel?: string | undefined;
}

export function getEvaluatableEntries(comp: Competition, state: FestState): EvaluatableEntry[] {
  const studentMap = new Map(state.students.map((s) => [s.code, s]));
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));
  const entries: EvaluatableEntry[] = [];

  if (comp.isGroup) {
    comp.participants.forEach((pg, idx) => {
      const team = teamMap.get(pg.teamId);
      const teamName = team?.name ?? pg.teamId.toUpperCase();
      const label = pg.groupLabel ? `${teamName} — ${pg.groupLabel}` : teamName;
      const memberNames = pg.studentCodes.map((code) => {
        const st = studentMap.get(code);
        return st ? `#${st.code} ${st.name}` : `#${code}`;
      });
      entries.push({
        entryKey: `grp:${pg.teamId}:${pg.groupLabel ?? idx}`,
        label,
        studentCodes: pg.studentCodes,
        memberNames,
        teamId: pg.teamId,
        teamName,
        groupLabel: pg.groupLabel,
      });
    });
    return entries;
  }

  // Individual competition
  const seenCodes = new Set<string>();
  comp.participants.forEach((pg) => {
    const team = teamMap.get(pg.teamId);
    const teamName = team?.name ?? pg.teamId.toUpperCase();
    if (pg.studentCodes.length === 0) {
      // Fallback entry when team slot has no named students yet (e.g. Higher Zone Quiz ZENIX)
      entries.push({
        entryKey: `team-rep:${pg.teamId}`,
        label: `${teamName} Candidate`,
        teamId: pg.teamId,
        teamName,
      });
      return;
    }
    for (const code of pg.studentCodes) {
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      const st = studentMap.get(code);
      entries.push({
        entryKey: `stu:${code}`,
        label: st ? st.name : `Contestant #${code}`,
        chestCode: code,
        studentCode: code,
        teamId: st?.teamId ?? pg.teamId,
        teamName: (st?.teamId ? teamMap.get(st.teamId)?.name : undefined) ?? teamName,
      });
    }
  });

  return entries;
}

export function indexToCodeLetter(idx: number): string {
  let n = idx;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

export function generateRandomCodeLetterMap(entries: EvaluatableEntry[]): Record<string, string> {
  const count = entries.length;
  if (count === 0) return {};
  const indices = Array.from({ length: count }, (_, i) => i);

  const randInt = (maxExclusive: number): number => {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (buf[0] ?? 0) % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  };

  for (let i = count - 1; i > 0; i--) {
    const j = randInt(i + 1);
    const tmp = indices[i]!;
    indices[i] = indices[j]!;
    indices[j] = tmp;
  }

  // Ensure it is not identical to sequential 0..N-1 when there are 2+ participants
  if (count >= 2 && indices.every((val, idx) => val === idx)) {
    const first = indices[0]!;
    indices[0] = indices[1]!;
    indices[1] = first;
  }

  const map: Record<string, string> = {};
  entries.forEach((entry, i) => {
    map[entry.entryKey] = indexToCodeLetter(indices[i]!);
  });
  return map;
}

export function compareCodeLetters(a?: string, b?: string): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  if (a.length !== b.length) return a.length - b.length;
  return a.localeCompare(b);
}

export function sortEntriesByCodeLetter(
  entries: EvaluatableEntry[],
  codeMap?: Record<string, string> | undefined,
): EvaluatableEntry[] {
  if (!codeMap || Object.keys(codeMap).length === 0) return entries;
  return entries.slice().sort((a, b) => {
    const ca = codeMap[a.entryKey];
    const cb = codeMap[b.entryKey];
    return compareCodeLetters(ca, cb);
  });
}

export const INITIAL_TEAMS: Team[] = [
  {
    id: "der-zenix",
    name: "DER ZENIX",
    shortName: "ZENIX",
    tagline: "Keepers of the Golden Scroll",
    color: "#D97724",
    accent: "#F6D28B",
    bonusPoints: 0,
  },
  {
    id: "der-zorvex",
    name: "DER ZORVEX",
    shortName: "ZORVEX",
    tagline: "Heralds of the Crimson Quill",
    color: "#C8372D",
    accent: "#F5B895",
    bonusPoints: 0,
  },
];

export const INITIAL_STUDENTS: Student[] = [
  // Higher Zone (401 - 408)
  { code: "401", name: "Ayisha Asna", shortName: "Asna", zone: "higher", teamId: "der-zorvex" },
  { code: "402", name: "Hajira Rizna", shortName: "Rizna", zone: "higher", teamId: "der-zenix" },
  { code: "403", name: "Fathima Fayiza", shortName: "Faaiza", zone: "higher", teamId: "der-zorvex" },
  { code: "404", name: "Ismath Khadeeja", shortName: "Ismath", zone: "higher", teamId: "der-zenix" },
  { code: "405", name: "Fathima Musheefa", shortName: "Musheefa", zone: "higher", teamId: "der-zenix" },
  { code: "406", name: "Riza Fathima", shortName: "Riza", zone: "higher", teamId: "der-zorvex" },
  { code: "407", name: "Sara Saiba", shortName: "Sara", zone: "higher", teamId: "der-zenix" },
  { code: "408", name: "Shazmeena", shortName: "Shazmeena", zone: "higher", teamId: "der-zorvex" },

  // Upper Zone (301 - 309)
  { code: "301", name: "Hiba Fathima", shortName: "Hiba", zone: "upper", teamId: "der-zorvex" },
  { code: "302", name: "Fathima Afra", shortName: "Afra", zone: "upper", teamId: "der-zenix" },
  { code: "303", name: "Fathima Afseera", shortName: "Afseera", zone: "upper", teamId: "der-zenix" },
  { code: "304", name: "Apsana", shortName: "Apsana", zone: "upper", teamId: null },
  { code: "305", name: "Jaza Fathima", shortName: "Jaza", zone: "upper", teamId: "der-zorvex" },
  { code: "306", name: "Fathima Alfida", shortName: "Alfida", zone: "upper", teamId: "der-zenix" },
  { code: "307", name: "Fathima Shaziya", shortName: "Shaziya", zone: "upper", teamId: "der-zorvex" },
  { code: "308", name: "Ashifa", shortName: "Ashifa", zone: "upper", teamId: "der-zorvex" },
  { code: "309", name: "Fathima Fahima", shortName: "Fahima", zone: "upper", teamId: "der-zenix" },

  // Lower Zone (201 - 217)
  { code: "201", name: "Ifrath Nafeesa", shortName: "Ifrath", zone: "lower", teamId: "der-zenix" },
  { code: "202", name: "Fathima Afah", shortName: "Afah", zone: "lower", teamId: "der-zenix" },
  { code: "203", name: "Shiya Fathima", shortName: "Shiya", zone: "lower", teamId: "der-zenix" },
  { code: "204", name: "Ayisha Shazna", shortName: "Shazna", zone: "lower", teamId: "der-zorvex" },
  { code: "205", name: "Fathima Rimsha", shortName: "Rimsha", zone: "lower", teamId: "der-zorvex" },
  { code: "206", name: "Asiya Aiza", shortName: "Aiza", zone: "lower", teamId: "der-zenix" },
  { code: "207", name: "Fathima Nashwa", shortName: "Nashwa", zone: "lower", teamId: "der-zenix" },
  { code: "208", name: "Aleeza Fathima", shortName: "Aleeza", zone: "lower", teamId: "der-zorvex" },
  { code: "209", name: "Ayisha Riza", shortName: "Ayisha Riza", zone: "lower", teamId: "der-zorvex" },
  { code: "210", name: "Ayisha Thahseena", shortName: "Thahseena", zone: "lower", teamId: "der-zorvex" },
  { code: "211", name: "Ayisha Zida", shortName: "Zida", zone: "lower", teamId: "der-zenix" },
  { code: "212", name: "Ayisha Hamna", shortName: "Hamna", zone: "lower", teamId: "der-zenix" },
  { code: "213", name: "Fathima Nazla", shortName: "Nazla", zone: "lower", teamId: "der-zenix" },
  { code: "214", name: "Fathima Sajida", shortName: "Sajida", zone: "lower", teamId: "der-zenix" },
  { code: "215", name: "Hiza Aleema", shortName: "Hiza", zone: "lower", teamId: "der-zorvex" },
  { code: "216", name: "Ayisha Hiba", shortName: "Ayisha Hiba", zone: "lower", teamId: "der-zorvex" },
  { code: "217", name: "Nafeesa Nahida", shortName: "Nahida", zone: "lower", teamId: "der-zorvex" },

  // Kids Zone (101 - 107)
  { code: "101", name: "Shafa", shortName: "Shafa", zone: "kids", teamId: "der-zorvex" },
  { code: "102", name: "Shifa", shortName: "Shifa", zone: "kids", teamId: "der-zorvex" },
  { code: "103", name: "Zama", shortName: "Zama", zone: "kids", teamId: "der-zenix" },
  { code: "104", name: "Nuha", shortName: "Nuha", zone: "kids", teamId: "der-zorvex" },
  { code: "105", name: "Zaifa", shortName: "Zaifa", zone: "kids", teamId: "der-zorvex" },
  { code: "106", name: "Shaza", shortName: "Shaza", zone: "kids", teamId: "der-zenix" },
  { code: "107", name: "Ayna", shortName: "Ayna", zone: "kids", teamId: "der-zenix" },
];

export const INITIAL_COMPETITIONS: Competition[] = [
  // ================= UPPER ZONE (OFF-STAGE) =================
  {
    id: "upper-spell-bee",
    name: "Spell Bee",
    zone: "upper",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "306", "303"] },
      { teamId: "der-zorvex", studentCodes: ["305", "301", "308"] },
    ],
  },
  {
    id: "upper-quiz",
    name: "Quiz",
    zone: "upper",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["303", "309", "306"] },
      { teamId: "der-zorvex", studentCodes: ["308", "307", "301"] },
    ],
  },
  {
    id: "upper-handwriting",
    name: "Handwriting",
    zone: "upper",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "303", "306", "309"] },
      { teamId: "der-zorvex", studentCodes: ["308", "305", "307"] },
    ],
  },
  {
    id: "upper-kithab-test",
    name: "Kithab Test",
    zone: "upper",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "303", "309"] },
      { teamId: "der-zorvex", studentCodes: ["301", "308", "305", "307"] },
    ],
  },
  {
    id: "upper-craft",
    name: "Craft",
    zone: "upper",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "306", "303", "309"] },
      { teamId: "der-zorvex", studentCodes: ["301", "305", "307"] },
    ],
  },

  // ================= UPPER ZONE (STAGE PROGRAM) =================
  {
    id: "upper-qirath",
    name: "Qirath",
    zone: "upper",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "306", "309", "303"] },
      { teamId: "der-zorvex", studentCodes: ["305", "307", "308"] },
    ],
  },
  {
    id: "upper-solo-song",
    name: "Solo Song",
    zone: "upper",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["309", "303", "306"] },
      { teamId: "der-zorvex", studentCodes: ["308", "305", "307", "301"] },
    ],
  },

  // ================= HIGHER ZONE (OFF-STAGE) =================
  {
    id: "higher-mehandi",
    name: "Mehandi",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "407", "405"] },
      { teamId: "der-zorvex", studentCodes: ["401", "408", "406"] },
    ],
  },
  {
    id: "higher-calligraphy",
    name: "Calligraphy",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "407", "404", "405"] },
      { teamId: "der-zorvex", studentCodes: ["406", "403", "401"] },
    ],
  },
  {
    id: "higher-essay",
    name: "Essay",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["404", "402", "407"] },
      { teamId: "der-zorvex", studentCodes: ["403", "408", "406"] },
    ],
  },
  {
    id: "higher-kithab-test",
    name: "Kithab Test",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["404", "407"] },
      { teamId: "der-zorvex", studentCodes: ["403", "408"] },
    ],
  },
  {
    id: "higher-best-out-of-waste",
    name: "Best Out of Waste",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402"] },
      { teamId: "der-zorvex", studentCodes: ["403", "401", "406"] },
    ],
  },
  {
    id: "higher-spot-magazine",
    name: "Spot Magazine",
    zone: "higher",
    stage: "off-stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["407", "404", "402", "302", "405"] },
      { teamId: "der-zorvex", studentCodes: ["403", "401", "406", "408", "308"] },
    ],
  },
  {
    id: "higher-video-editing",
    name: "Video Editing",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "407", "405", "404"] },
      { teamId: "der-zorvex", studentCodes: ["403", "401", "406", "408"] },
    ],
  },
  {
    id: "higher-quiz",
    name: "Quiz",
    zone: "higher",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["407", "404"] },
      { teamId: "der-zorvex", studentCodes: ["408", "403"] },
    ],
  },
  {
    id: "higher-cooking-without-fire",
    name: "Cooking Without Fire",
    zone: "higher",
    stage: "off-stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: [] },
      { teamId: "der-zorvex", studentCodes: [] },
    ],
  },

  // ================= HIGHER ZONE (STAGE PROGRAM) =================
  {
    id: "higher-arabic-baith",
    name: "Arabic Baith",
    zone: "higher",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "404", "407"] },
      { teamId: "der-zorvex", studentCodes: ["403"] },
    ],
  },

  // ================= GENERAL (STAGE ENSEMBLES) =================
  {
    id: "general-burdha",
    name: "Burdha",
    zone: "general",
    stage: "stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "405", "407", "404"] },
      { teamId: "der-zorvex", studentCodes: ["403", "401", "406", "408"] },
    ],
  },
  {
    id: "general-mala",
    name: "Mala",
    zone: "general",
    stage: "stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", groupLabel: "Group A", studentCodes: ["402", "302", "407"] },
      { teamId: "der-zenix", groupLabel: "Group B", studentCodes: ["405", "404", "303"] },
      { teamId: "der-zorvex", groupLabel: "Group A", studentCodes: ["403", "406", "408"] },
      { teamId: "der-zorvex", groupLabel: "Group B", studentCodes: ["307", "308", "301"] },
    ],
  },
  {
    id: "general-kissa-paat",
    name: "Kissa Paat",
    zone: "general",
    stage: "stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", groupLabel: "Group A", studentCodes: ["402", "407", "404"] },
      { teamId: "der-zenix", groupLabel: "Group B", studentCodes: ["302", "306", "309"] },
      { teamId: "der-zorvex", groupLabel: "Group A", studentCodes: ["308", "305", "307"] },
      { teamId: "der-zorvex", groupLabel: "Group B", studentCodes: ["403", "401", "406"] },
    ],
  },
  {
    id: "general-nasheeda",
    name: "Nasheeda",
    zone: "general",
    stage: "stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["404", "407", "402", "405"] },
      { teamId: "der-zorvex", studentCodes: ["401", "403", "406", "408"] },
    ],
  },

  // ================= LOWER ZONE (OFF-STAGE) =================
  {
    id: "lower-handwriting",
    name: "Handwriting",
    zone: "lower",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["201", "202", "212", "211", "214", "213"] },
      { teamId: "der-zorvex", studentCodes: ["216", "215", "217", "210", "205", "204", "209"] },
    ],
  },
  {
    id: "lower-drawing",
    name: "Drawing",
    zone: "lower",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      {
        teamId: "der-zenix",
        studentCodes: ["202", "201", "211", "212", "206", "203", "207", "213", "214"],
      },
      {
        teamId: "der-zorvex",
        studentCodes: ["216", "208", "215", "217", "210", "205", "204", "209"],
      },
    ],
  },

  // ================= LOWER ZONE (STAGE PROGRAM) =================
  {
    id: "lower-story-telling",
    name: "Story Telling",
    zone: "lower",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["206", "202", "201", "211", "212"] },
      { teamId: "der-zorvex", studentCodes: ["210", "208"] },
    ],
  },
  {
    id: "lower-song",
    name: "Song",
    zone: "lower",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      {
        teamId: "der-zenix",
        studentCodes: ["202", "201", "203", "207", "211", "212", "214", "213"],
      },
      { teamId: "der-zorvex", studentCodes: ["215", "205", "209", "204", "216", "208"] },
    ],
  },
  {
    id: "lower-qirath",
    name: "Qirath",
    zone: "lower",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["202", "211", "212", "213"] },
      { teamId: "der-zorvex", studentCodes: ["216", "210"] },
    ],
  },
  {
    id: "lower-kithab-reading",
    name: "Kithab Reading",
    zone: "lower",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["201", "207", "206"] },
      { teamId: "der-zorvex", studentCodes: ["217", "204", "215"] },
    ],
  },
  {
    id: "lower-group-song",
    name: "Group Song",
    zone: "lower",
    stage: "stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", groupLabel: "Group A", studentCodes: ["202", "201", "213"] },
      { teamId: "der-zenix", groupLabel: "Group B", studentCodes: ["211", "212", "214"] },
      { teamId: "der-zorvex", groupLabel: "Group A", studentCodes: ["210", "205", "204"] },
      { teamId: "der-zorvex", groupLabel: "Group B", studentCodes: ["216", "217", "215"] },
    ],
  },

  // ================= KIDS ZONE =================
  {
    id: "kids-drawing",
    name: "Drawing",
    zone: "kids",
    stage: "off-stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["107", "103", "106"] },
      { teamId: "der-zorvex", studentCodes: ["105", "104", "101", "102"] },
    ],
  },
  {
    id: "kids-single-song",
    name: "Single Song",
    zone: "kids",
    stage: "stage",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["107", "103", "106"] },
      { teamId: "der-zorvex", studentCodes: ["105", "104", "101", "102"] },
    ],
  },
  {
    id: "kids-group-song",
    name: "Group Song",
    zone: "kids",
    stage: "stage",
    isGroup: true,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["107", "103", "106"] },
      { teamId: "der-zorvex", studentCodes: ["105", "104", "101"] },
    ],
  },

  // ================= GAMES SECTION (ADMIN ENTRY) =================
  {
    id: "games-higher-cup-shooting",
    name: "Cup Shooting",
    zone: "higher",
    stage: "off-stage",
    section: "games",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "404", "405", "407"] },
      { teamId: "der-zorvex", studentCodes: ["401", "403", "406", "408"] },
    ],
  },
  {
    id: "games-higher-blind-ball",
    name: "Blind Ball",
    zone: "higher",
    stage: "off-stage",
    section: "games",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["402", "404", "405", "407"] },
      { teamId: "der-zorvex", studentCodes: ["401", "403", "406", "408"] },
    ],
  },
  {
    id: "games-upper-ball-shooting",
    name: "Ball Shooting",
    zone: "upper",
    stage: "off-stage",
    section: "games",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "303", "306", "309"] },
      { teamId: "der-zorvex", studentCodes: ["301", "305", "307", "308"] },
    ],
  },
  {
    id: "games-upper-pyramid-game",
    name: "Pyramid Game",
    zone: "upper",
    stage: "off-stage",
    section: "games",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["302", "303", "306", "309"] },
      { teamId: "der-zorvex", studentCodes: ["301", "305", "307", "308"] },
    ],
  },
  {
    id: "games-lower-water-filling",
    name: "Water Filling",
    zone: "lower",
    stage: "off-stage",
    section: "games",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      {
        teamId: "der-zenix",
        studentCodes: ["201", "202", "203", "206", "207", "211", "212", "213", "214"],
      },
      {
        teamId: "der-zorvex",
        studentCodes: ["204", "205", "208", "209", "210", "215", "216", "217"],
      },
    ],
  },
  {
    id: "games-kids-naath-chair",
    name: "Na'ath Chair",
    zone: "kids",
    stage: "off-stage",
    section: "games",
    isGroup: false,
    status: "upcoming",
    placements: [],
    participants: [
      { teamId: "der-zenix", studentCodes: ["107", "103", "106"] },
      { teamId: "der-zorvex", studentCodes: ["105", "104", "101", "102"] },
    ],
  },
];

export function createInitialFestState(): FestState {
  return {
    version: 1,
    announcement: "Arts alive Blaze 8.0 · Dec 4–7, 2026 at Ansariya Campus, Sullia — Live competition schedules & results portal.",
    teams: INITIAL_TEAMS,
    students: INITIAL_STUDENTS,
    competitions: INITIAL_COMPETITIONS,
    updatedAt: new Date().toISOString(),
  };
}

// ================= VALIDATION SCHEMAS (Shared Browser & Server) =================
export const placementWinnerSchema = z.object({
  place: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  studentCode: z.string().trim().optional(),
  studentCodes: z.array(z.string().trim()).optional(),
  teamId: z.string().trim().nullable(),
  customLabel: z.string().trim().max(120).optional(),
  grade: z.enum(["A+", "A", "B", "C", "none"]),
  points: z.number().min(0).max(200),
});

export const publishResultSchema = z.object({
  passcode: z.string().min(1),
  competitionId: z.string().min(1),
  status: z.enum(["upcoming", "ongoing", "published"]),
  placements: z.array(placementWinnerSchema).max(12),
  notes: z.string().max(400).optional(),
});

export const upsertCompetitionSchema = z.object({
  passcode: z.string().min(1),
  id: z.string().trim().optional(),
  name: z.string().trim().min(2).max(100),
  zone: z.enum(["higher", "upper", "lower", "kids", "general"]),
  stage: z.enum(["off-stage", "stage"]),
  isGroup: z.boolean(),
  participants: z.array(
    z.object({
      teamId: z.string().trim(),
      groupLabel: z.string().trim().max(40).optional(),
      studentCodes: z.array(z.string().trim()),
    }),
  ),
});

export const upsertStudentSchema = z.object({
  passcode: z.string().min(1),
  code: z.string().trim().min(1).max(12),
  name: z.string().trim().min(2).max(100),
  shortName: z.string().trim().min(1).max(40),
  zone: z.enum(["higher", "upper", "lower", "kids"]),
  teamId: z.string().trim().nullable(),
});

export const updateSettingsSchema = z.object({
  passcode: z.string().min(1),
  announcement: z.string().trim().max(280),
  teamBonuses: z.array(
    z.object({
      teamId: z.string(),
      bonusPoints: z.number().min(-500).max(5000),
    }),
  ),
});

// ================= LEADERBOARD & ANALYTICS HELPERS =================
export interface TeamStanding {
  team: Team;
  eventPoints: number;
  totalPoints: number;
  firstCount: number;
  secondCount: number;
  thirdCount: number;
  zonePoints: Record<ZoneId, number>;
}

export function computeTeamStandings(state: FestState): TeamStanding[] {
  const map = new Map<string, TeamStanding>();
  for (const team of state.teams) {
    map.set(team.id, {
      team,
      eventPoints: 0,
      totalPoints: team.bonusPoints,
      firstCount: 0,
      secondCount: 0,
      thirdCount: 0,
      zonePoints: { higher: 0, upper: 0, lower: 0, kids: 0, general: 0 },
    });
  }

  const studentByCode = new Map(state.students.map((s) => [s.code, s]));

  for (const comp of state.competitions) {
    if (comp.status !== "published") continue;
    for (const win of comp.placements) {
      const resolvedTeamId =
        win.teamId ?? (win.studentCode ? studentByCode.get(win.studentCode)?.teamId ?? null : null);
      if (!resolvedTeamId) continue;
      const entry = map.get(resolvedTeamId);
      if (!entry) continue;
      entry.eventPoints += win.points;
      entry.totalPoints += win.points;
      entry.zonePoints[comp.zone] += win.points;
      if (win.place === 1) entry.firstCount += 1;
      if (win.place === 2) entry.secondCount += 1;
      if (win.place === 3) entry.thirdCount += 1;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      b.firstCount - a.firstCount ||
      b.secondCount - a.secondCount ||
      a.team.name.localeCompare(b.team.name),
  );
}

export interface StudentAchievement {
  competition: Competition;
  placement: PlacementWinner;
}

export interface StudentSummary {
  student: Student;
  team: Team | null;
  registeredEvents: Array<{ competition: Competition; groupLabel?: string | undefined }>;
  achievements: StudentAchievement[];
  individualPoints: number;
  firstCount: number;
  secondCount: number;
  thirdCount: number;
}

export function computeStudentSummaries(state: FestState): StudentSummary[] {
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));
  const summaryMap = new Map<string, StudentSummary>();

  for (const student of state.students) {
    summaryMap.set(student.code, {
      student,
      team: student.teamId ? (teamMap.get(student.teamId) ?? null) : null,
      registeredEvents: [],
      achievements: [],
      individualPoints: 0,
      firstCount: 0,
      secondCount: 0,
      thirdCount: 0,
    });
  }

  for (const comp of state.competitions) {
    if (comp.section !== "games") {
      for (const pg of comp.participants) {
        for (const code of pg.studentCodes) {
          const s = summaryMap.get(code);
          if (s && !s.registeredEvents.some((e) => e.competition.id === comp.id)) {
            s.registeredEvents.push({ competition: comp, groupLabel: pg.groupLabel });
          }
        }
      }
    }

    if (comp.status === "published") {
      for (const win of comp.placements) {
        const codes = new Set<string>();
        if (win.studentCode) codes.add(win.studentCode);
        if (win.studentCodes) win.studentCodes.forEach((c) => codes.add(c));

        for (const code of codes) {
          const s = summaryMap.get(code);
          if (!s) continue;
          s.achievements.push({ competition: comp, placement: win });
          if (!comp.isGroup) {
            s.individualPoints += win.points;
          }
          if (win.place === 1) s.firstCount += 1;
          if (win.place === 2) s.secondCount += 1;
          if (win.place === 3) s.thirdCount += 1;
        }
      }
    }
  }

  return Array.from(summaryMap.values());
}

export function getZoneLabel(zone: ZoneId): string {
  return ZONES.find((z) => z.id === zone)?.name ?? zone;
}

// ================= ZONE CHAMPIONS: STAR OF THE FEST & PEN OF THE FEST =================

export interface ChampionWinner {
  student: Student;
  team: Team | null;
  points: number;
  firstCount: number;
  secondCount: number;
  thirdCount: number;
  markSum: number;
  winningEvents: Array<{ name: string; place: 1 | 2 | 3; points: number }>;
}

export interface ZoneChampionPair {
  zone: Exclude<ZoneId, "general">;
  zoneName: string;
  starOfTheFest: ChampionWinner[]; // On-Stage champion(s) — requires >= 1 First place in On-Stage
  penOfTheFest: ChampionWinner[]; // Off-Stage champion(s) — requires >= 1 First place in Off-Stage
}

function computeStageCategoryChampion(
  state: FestState,
  zone: Exclude<ZoneId, "general">,
  stage: ProgramStage,
): ChampionWinner[] {
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));
  const zoneStudents = state.students.filter((s) => s.zone === zone);
  const stats = new Map<string, ChampionWinner>();

  for (const stu of zoneStudents) {
    stats.set(stu.code, {
      student: stu,
      team: stu.teamId ? (teamMap.get(stu.teamId) ?? null) : null,
      points: 0,
      firstCount: 0,
      secondCount: 0,
      thirdCount: 0,
      markSum: 0,
      winningEvents: [],
    });
  }

  for (const comp of state.competitions) {
    if (comp.status !== "published") continue;
    if (comp.isGroup) continue;
    if (comp.section === "games") continue;
    if (comp.zone !== zone || comp.stage !== stage) continue;

    for (const win of comp.placements) {
      if (!win.studentCode) continue;
      const rec = stats.get(win.studentCode);
      if (!rec) continue;

      rec.points += win.points;
      rec.markSum = Math.round((rec.markSum + (win.avgMark ?? 0)) * 100) / 100;
      if (win.place === 1) rec.firstCount += 1;
      if (win.place === 2) rec.secondCount += 1;
      if (win.place === 3) rec.thirdCount += 1;
      rec.winningEvents.push({
        name: comp.name,
        place: win.place,
        points: win.points,
      });
    }
  }

  // Must have won 1st place in at least one event in this category & zone
  const eligible = Array.from(stats.values()).filter(
    (c) => c.firstCount >= 1 && c.points > 0,
  );
  if (eligible.length === 0) return [];

  eligible.sort(
    (a, b) =>
      b.points - a.points ||
      b.firstCount - a.firstCount ||
      b.secondCount - a.secondCount ||
      b.markSum - a.markSum,
  );

  const best = eligible[0]!;
  return eligible.filter(
    (c) =>
      c.points === best.points &&
      c.firstCount === best.firstCount &&
      c.secondCount === best.secondCount &&
      c.markSum === best.markSum,
  );
}

export function computeZoneChampions(state: FestState): ZoneChampionPair[] {
  const studentZones: Array<Exclude<ZoneId, "general">> = ["higher", "upper", "lower", "kids"];
  return studentZones.map((zone) => ({
    zone,
    zoneName: getZoneLabel(zone),
    starOfTheFest: computeStageCategoryChampion(state, zone, "stage"),
    penOfTheFest: computeStageCategoryChampion(state, zone, "off-stage"),
  }));
}
