import { describe, expect, it } from "vitest";
import { business, filterProjects, services } from "@/lib/business";
import {
  calculateSuggestedPoints,
  computeStudentSummaries,
  computeTeamStandings,
  createInitialFestState,
  getEvaluatableEntries,
  publishResultSchema,
} from "@/lib/fest-data";

describe("Arts alive Blaze 8.0 fest rules & roster", () => {
  it("exposes official Arts alive Blaze 8.0 metadata and zones", () => {
    expect(business.name).toBe("Arts alive — Blaze 8.0");
    expect(services.map((s) => s.id)).toEqual(["higher", "upper", "lower", "general"]);
  });

  it("loads all 34 students across Higher, Upper, and Lower zones", () => {
    const state = createInitialFestState();
    expect(state.students).toHaveLength(34);
    expect(state.students.filter((s) => s.zone === "higher")).toHaveLength(8);
    expect(state.students.filter((s) => s.zone === "upper")).toHaveLength(9);
    expect(state.students.filter((s) => s.zone === "lower")).toHaveLength(17);
  });

  it("loads both houses (DER ZENIX & DER ZORVEX) and all 28 initial competitions", () => {
    const state = createInitialFestState();
    expect(state.teams.map((t) => t.name)).toEqual(["DER ZENIX", "DER ZORVEX"]);
    expect(state.competitions).toHaveLength(28);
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
