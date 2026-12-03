import { describe, expect, it } from "vitest";
import { buildResponseSchema, type BuildResponse } from "./contract";

const champion = (id: number, name: string) => ({ id, english_name: name, display_name: name });
const ICON = "https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/6692.png";
const entry = (name: string, icon: string | null = null) => ({ name, icon });
const option = (names: string[]) => ({ entries: names.map((name) => entry(name)), games: 100, win_rate: 52 });

function response(): BuildResponse {
  return {
    type: "build_recommendation",
    status: "ok",
    champion: champion(266, "Aatrox"),
    opponent: champion(2, "Olaf"),
    position: "top",
    build: {
      portraits: { champion: null, opponent: null },
      runes: {
        primary_tree: entry("Precision"), primary: [entry("Conqueror")],
        secondary_tree: entry("Resolve"), secondary: [entry("Bone Plating")],
        games: 900, win_rate: 52,
      },
      spells: option(["Flash", "Ignite"]),
      starter: null,
      boots: null,
      core: { entries: [entry("Eclipse", ICON), entry("Sundered Sky"), entry("Death's Dance")], games: 119, win_rate: 57 },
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

  it("only allows icons from Data Dragon", () => {
    const withIcon = (icon: string) => ({ ...response(), build: { ...response().build!,
      core: { ...response().build!.core!, entries: [entry("Eclipse", icon)] } } });
    expect(valid(withIcon(ICON))).toBe(true);
    expect(valid(withIcon("https://evil.example/pixel.png"))).toBe(false);
    expect(valid(withIcon("https://ddragon.leagueoflegends.com.evil.example/x.png"))).toBe(false);
  });

  it("allows an opponent portrait only with an opponent", () => {
    const portrait = { champion: null, opponent: ICON };
    const general = { ...response().build!, lane_advantage: null, play_style: null, tip: null, portraits: portrait };
    expect(valid({ ...response(), opponent: null, build: general })).toBe(false);
  });

  it("allows clarification only without a build", () => {
    const ask = { ...response(), status: "needs_clarification", champion: null, build: null };
    expect(valid(ask)).toBe(true);
    expect(valid({ ...ask, build: response().build })).toBe(false);
  });
});
