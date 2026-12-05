import { describe, expect, it } from "vitest";
import { POSTER_THEMES } from "@/components/poster-generator";
import { business, filterProjects, services } from "@/lib/business";
import {
  calculateSuggestedPoints,
  computeStudentSummaries,
  computeTeamStandings,
  computeZoneChampions,
  createInitialFestState,
  generateRandomCodeLetterMap,
  getEvaluatableEntries,
  publishResultSchema,
  sortEntriesByCodeLetter,
} from "@/lib/fest-data";

describe("Arts alive Blaze 8.0 fest rules & roster", () => {
  it("exposes official Arts alive Blaze 8.0 metadata, zones, and 8 poster color themes", () => {
    expect(business.name).toBe("Arts alive — Blaze 8.0");
    expect(services.map((s) => s.id)).toEqual(["higher", "upper", "lower", "kids", "general"]);
    expect(POSTER_THEMES).toHaveLength(8);
  });

  it("loads all 41 students across Higher, Upper, Lower, and Kids zones", () => {
    const state = createInitialFestState();
    expect(state.students).toHaveLength(41);
    expect(state.students.filter((s) => s.zone === "higher")).toHaveLength(8);
    expect(state.students.filter((s) => s.zone === "upper")).toHaveLength(9);
    expect(state.students.filter((s) => s.zone === "lower")).toHaveLength(17);
    expect(state.students.filter((s) => s.zone === "kids")).toHaveLength(7);
  });

  it("loads both houses (DER ZENIX & DER ZORVEX) and all 37 initial competitions (including Kids Zone & Games)", () => {
    const state = createInitialFestState();
    expect(state.teams.map((t) => t.name)).toEqual(["DER ZENIX", "DER ZORVEX"]);
    expect(state.competitions).toHaveLength(37);
    expect(state.competitions.filter((c) => c.section === "games")).toHaveLength(6);
    const higherQuiz = state.competitions.find((c) => c.id === "higher-quiz")!;
    expect(higherQuiz.participants).toEqual([
      { teamId: "der-zenix", studentCodes: ["407", "404"] },
      { teamId: "der-zorvex", studentCodes: ["408", "403"] },
    ]);
  });

  it("calculates fixed 10/7/4 house standings and individual student points when results are published", () => {
    const state = createInitialFestState();
    const mehandi = state.competitions.find((c) => c.id === "higher-mehandi")!;
    mehandi.status = "published";
    mehandi.placements = [
      {
        place: 1,
        studentCode: "402", // Hajira Rizna (DER ZENIX)
        teamId: "der-zenix",
        grade: "none",
        points: calculateSuggestedPoints(1), // 10
        avgMark: 9.25,
      },
      {
        place: 2,
        studentCode: "401", // Ayisha Asna (DER ZORVEX)
        teamId: "der-zorvex",
        grade: "none",
        points: calculateSuggestedPoints(2), // 7
        avgMark: 8.5,
      },
      {
        place: 3,
        studentCode: "407", // Sara Saiba (DER ZENIX)
        teamId: "der-zenix",
        grade: "none",
        points: calculateSuggestedPoints(3), // 4
        avgMark: 7.75,
      },
    ];

    const standings = computeTeamStandings(state);
    expect(standings[0]?.team.id).toBe("der-zenix");
    expect(standings[0]?.totalPoints).toBe(14);
    expect(standings[1]?.team.id).toBe("der-zorvex");
    expect(standings[1]?.totalPoints).toBe(7);

    const summaries = computeStudentSummaries(state);
    const rizna = summaries.find((s) => s.student.code === "402")!;
    expect(rizna.individualPoints).toBe(10);
    expect(rizna.firstCount).toBe(1);

    const spellBee = state.competitions.find((c) => c.id === "upper-spell-bee")!;
    expect(getEvaluatableEntries(spellBee, state)).toHaveLength(6);
  });

  it("awards Star of the Fest & Pen of the Fest only to highest scorer with at least one 1st place", () => {
    const state = createInitialFestState();

    // Upper Zone Off-Stage: Student 301 wins TWO 2nd places (7 + 7 = 14 pts, ZERO 1st places)
    // Student 302 wins ONE 1st place (10 pts, ONE 1st place) -> 302 MUST win Pen of the Fest!
    const spellBee = state.competitions.find((c) => c.id === "upper-spell-bee")!;
    spellBee.status = "published";
    spellBee.placements = [
      { place: 1, studentCode: "302", teamId: "der-zenix", grade: "none", points: 10 },
      { place: 2, studentCode: "301", teamId: "der-zorvex", grade: "none", points: 7 },
    ];

    const quiz = state.competitions.find((c) => c.id === "upper-quiz")!;
    quiz.status = "published";
    quiz.placements = [
      { place: 2, studentCode: "301", teamId: "der-zorvex", grade: "none", points: 7 },
    ];

    // Upper Zone Stage: Student 305 wins 1st in Qirath (10 pts) -> Star of the Fest!
    const qirath = state.competitions.find((c) => c.id === "upper-qirath")!;
    qirath.status = "published";
    qirath.placements = [
      { place: 1, studentCode: "305", teamId: "der-zorvex", grade: "none", points: 10 },
    ];

    const champs = computeZoneChampions(state);
    const upper = champs.find((z) => z.zone === "upper")!;
    expect(upper.penOfTheFest.map((w) => w.student.code)).toEqual(["302"]);
    expect(upper.starOfTheFest.map((w) => w.student.code)).toEqual(["305"]);
  });

  it("generates random non-sequential A-Z code letters and sorts entries A -> Z for judges", () => {
    const state = createInitialFestState();
    const qirath = state.competitions.find((c) => c.id === "upper-qirath")!;
    const entries = getEvaluatableEntries(qirath, state);
    const codeMap = generateRandomCodeLetterMap(entries);
    const sorted = sortEntriesByCodeLetter(entries, codeMap);
    expect(sorted.map((e) => codeMap[e.entryKey])).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
  });

  it("validates result publishing inputs with shared schema", () => {
    const valid = publishResultSchema.safeParse({
      passcode: "blaze8",
      competitionId: "upper-spell-bee",
      status: "published",
      placements: [{ place: 1, studentCode: "302", teamId: "der-zenix", grade: "A", points: 8 }],
    });
    expect(valid.success).toBe(true);

    const invalid = publishResultSchema.safeParse({
      passcode: "",
      competitionId: "",
      status: "published",
      placements: [],
    });
    expect(invalid.success).toBe(false);
  });

  it("filters items by zone category cleanly", () => {
    expect(
      filterProjects([{ category: "higher" as const }, { category: null }], "higher"),
    ).toEqual([{ category: "higher" }]);
  });
});
