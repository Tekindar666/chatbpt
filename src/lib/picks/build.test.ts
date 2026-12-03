import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalog } from "../champions/catalog";
import type { BuildData } from "../opgg/api";
import { mainPosition, mostPlayed, selectBuild } from "./build";

const catalog = parseCatalog(readFileSync(".agents/skills/chinese-champion-aliases/SKILL.md", "utf8"));

const aatroxVsOlaf: BuildData = {
  runes: [
    { names: ["Conqueror", "Triumph", "Legend: Haste", "Last Stand"], primaryTree: "Precision",
      secondary: ["Revitalize", "Bone Plating"], secondaryTree: "Resolve", play: 928, win: 482 },
    { names: ["Conqueror", "Triumph", "Legend: Haste", "Last Stand"], primaryTree: "Precision",
      secondary: ["Second Wind", "Unflinching"], secondaryTree: "Resolve", play: 300, win: 170 },
  ],
  spells: [{ names: ["Flash", "Ignite"], play: 1883, win: 968 }, { names: ["Flash", "Teleport"], play: 400, win: 200 }],
  starters: [{ names: ["Doran's Blade", "Health Potion"], play: 1660, win: 847 }],
  boots: [{ names: ["Plated Steelcaps"], play: 1933, win: 981 }],
  cores: [
    { names: ["Eclipse", "Spear of Shojin", "Death's Dance"], play: 74, win: 46 },
    { names: ["Eclipse", "Sundered Sky", "Death's Dance"], play: 119, win: 68 },
  ],
  skills: [{ names: ["Q", "E", "W"], play: 1751, win: 961 }],
  matchup: { advantage: "champion", playStyle: "aggressive", tip: "Don't get chased by Olaf's axes." },
};

describe("mostPlayed", () => {
  it("prefers sample size over win rate, then breaks ties by win rate", () => {
    expect(mostPlayed(aatroxVsOlaf.cores)?.names[1]).toBe("Sundered Sky");
    expect(mostPlayed([
      { names: ["A"], play: 100, win: 40 }, { names: ["B"], play: 100, win: 60 },
    ])?.names).toEqual(["B"]);
  });

  it("ignores empty options", () => {
    expect(mostPlayed([{ names: [], play: 500, win: 300 }, { names: ["A"], play: 0, win: 0 }])).toBeNull();
  });
});

describe("selectBuild", () => {
  it("takes the most played choice of each piece, with its sample", () => {
    expect(selectBuild(aatroxVsOlaf, true)).toEqual({
      runes: {
        primary_tree: "Precision", primary: ["Conqueror", "Triumph", "Legend: Haste", "Last Stand"],
        secondary_tree: "Resolve", secondary: ["Revitalize", "Bone Plating"], games: 928, win_rate: 51.94,
      },
      spells: { names: ["Flash", "Ignite"], games: 1883, win_rate: 51.41 },
      starter: { names: ["Doran's Blade", "Health Potion"], games: 1660, win_rate: 51.02 },
      boots: { names: ["Plated Steelcaps"], games: 1933, win_rate: 50.75 },
      core: { names: ["Eclipse", "Sundered Sky", "Death's Dance"], games: 119, win_rate: 57.14 },
      skill_priority: { names: ["Q", "E", "W"], games: 1751, win_rate: 54.88 },
      lane_advantage: "champion",
      play_style: "aggressive",
      tip: "Don't get chased by Olaf's axes.",
    });
  });

  it("drops the tip when asked, and matchup fields for a general build", () => {
    expect(selectBuild(aatroxVsOlaf, false).tip).toBeNull();
    expect(selectBuild({ ...aatroxVsOlaf, matchup: null }, true))
      .toMatchObject({ lane_advantage: null, play_style: null, tip: null });
  });

  it("leaves missing pieces empty", () => {
    expect(selectBuild({ ...aatroxVsOlaf, cores: [], runes: [] }, true)).toMatchObject({ core: null, runes: null });
  });
});

describe("mainPosition", () => {
  it("matches OP.GG names to catalog champions", () => {
    const positions = new Map([["Aatrox", "top" as const], ["K'Sante", "top" as const], ["Sylas", "mid" as const]]);
    expect(mainPosition(positions, 517, catalog)).toBe("mid");
    expect(mainPosition(positions, 897, catalog)).toBe("top");
    expect(mainPosition(positions, 1, catalog)).toBeNull();
  });
});
