import { describe, expect, it } from "vitest";
import { buildResponseSchema, type BuildResponse } from "./contract";

const champion = (id: number, name: string) => ({ id, english_name: name, display_name: name });
const option = (names: string[]) => ({ names, games: 100, win_rate: 52 });

function response(): BuildResponse {
  return {
    type: "build_recommendation",
    status: "ok",
    champion: champion(266, "Aatrox"),
    opponent: champion(2, "Olaf"),
    position: "top",
    build: {
      runes: {
        primary_tree: "Precision", primary: ["Conqueror"], secondary_tree: "Resolve", secondary: ["Bone Plating"],
        games: 900, win_rate: 52,
      },
      spells: option(["Flash", "Ignite"]),
      starter: null,
      boots: null,
      core: option(["Eclipse", "Sundered Sky", "Death's Dance"]),
      skill_priority: option(["Q", "E", "W"]),
      lane_advantage: "champion",
      play_style: "aggressive",
      tip: "Respect Olaf's R.",
    },
    message: "Aatrox build against Olaf in top:",
    limitations: [],
  };
}

const valid = (data: unknown) => buildResponseSchema.safeParse(data).success;

describe("build contract", () => {
  it("accepts a matchup build with missing pieces", () => {
    expect(valid(response())).toBe(true);
  });

  it("requires a champion, lane, and core items or runes for an ok build", () => {
    expect(valid({ ...response(), champion: null })).toBe(false);
    expect(valid({ ...response(), position: null })).toBe(false);
    expect(valid({ ...response(), build: { ...response().build!, core: null, runes: null } })).toBe(false);
  });

  it("keeps matchup details tied to an opponent", () => {
    expect(valid({ ...response(), opponent: null })).toBe(false);
    expect(valid({ ...response(), opponent: null,
      build: { ...response().build!, lane_advantage: null, play_style: null, tip: null } })).toBe(true);
    expect(valid({ ...response(), opponent: champion(266, "Aatrox") })).toBe(false);
  });

  it("allows clarification only without a build", () => {
    const ask = { ...response(), status: "needs_clarification", champion: null, build: null };
    expect(valid(ask)).toBe(true);
    expect(valid({ ...ask, build: response().build })).toBe(false);
  });
});
