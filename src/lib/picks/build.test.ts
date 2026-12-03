import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCatalog } from "../champions/catalog";
import type { IconResolver } from "../ddragon/icons";
import type { BuildData } from "../opgg/api";
import { mainPosition, mostPlayed, selectBuild } from "./build";

const catalog = parseCatalog(readFileSync(".agents/skills/chinese-champion-aliases/SKILL.md", "utf8"));

const e = (name: string, id: number | null = null) => ({ name, id });

const aatroxVsOlaf: BuildData = {
  runes: [
    { tree: e("Precision", 8000), entries: [e("Conqueror", 8010), e("Triumph", 9111)],
      secondaryTree: e("Resolve", 8400), secondary: [e("Revitalize", 8453), e("Bone Plating", 8473)], play: 928, win: 482 },
    { tree: e("Precision", 8000), entries: [e("Conqueror", 8010)],
      secondaryTree: e("Resolve", 8400), secondary: [e("Second Wind", 8444)], play: 300, win: 170 },
  ],
  spells: [
    { entries: [e("Flash", 4), e("Ignite", 14)], play: 1883, win: 968 },
    { entries: [e("Flash", 4), e("Teleport", 12)], play: 400, win: 200 },
  ],
  starters: [{ entries: [e("Doran's Blade", 1055), e("Health Potion", 2003)], play: 1660, win: 847 }],
  boots: [{ entries: [e("Plated Steelcaps", 3047)], play: 1933, win: 981 }],
  cores: [
    { entries: [e("Eclipse", 6692), e("Spear of Shojin", 3161), e("Death's Dance", 6333)], play: 74, win: 46 },
    { entries: [e("Eclipse", 6692), e("Sundered Sky", 6610), e("Death's Dance", 6333)], play: 119, win: 68 },
  ],
  skills: [{ entries: [e("Q"), e("E"), e("W")], play: 1751, win: 961 }],
  matchup: { advantage: "champion", playStyle: "aggressive", tip: "Don't get chased by Olaf's axes." },
};

const fakeIcons: IconResolver = {
  item: (id) => id === null || id === 6610 ? null : `item/${id}`,
  spell: (id) => `spell/${id}`,
  rune: (id) => `rune/${id}`,
  champion: (id) => `champion/${id}`,
};
const select = (data: BuildData, includeTip = true) => selectBuild(data, fakeIcons, { includeTip });

describe("mostPlayed", () => {
  it("prefers sample size over win rate, then breaks ties by win rate", () => {
    expect(mostPlayed(aatroxVsOlaf.cores)?.entries[1].name).toBe("Sundered Sky");
    expect(mostPlayed([
      { entries: [e("A")], play: 100, win: 40 }, { entries: [e("B")], play: 100, win: 60 },
    ])?.entries).toEqual([e("B")]);
  });

  it("ignores empty options", () => {
    expect(mostPlayed([{ entries: [], play: 500, win: 300 }, { entries: [e("A")], play: 0, win: 0 }])).toBeNull();
  });
});

describe("selectBuild", () => {
  it("takes the most played choice of each piece, with its sample and icons", () => {
    expect(select(aatroxVsOlaf)).toEqual({
      runes: {
        primary_tree: { name: "Precision", icon: "rune/8000" },
        primary: [{ name: "Conqueror", icon: "rune/8010" }, { name: "Triumph", icon: "rune/9111" }],
        secondary_tree: { name: "Resolve", icon: "rune/8400" },
        secondary: [{ name: "Revitalize", icon: "rune/8453" }, { name: "Bone Plating", icon: "rune/8473" }],
        games: 928, win_rate: 51.94,
      },
      spells: { entries: [{ name: "Flash", icon: "spell/4" }, { name: "Ignite", icon: "spell/14" }],
        games: 1883, win_rate: 51.41 },
      starter: { entries: [{ name: "Doran's Blade", icon: "item/1055" }, { name: "Health Potion", icon: "item/2003" }],
        games: 1660, win_rate: 51.02 },
      boots: { entries: [{ name: "Plated Steelcaps", icon: "item/3047" }], games: 1933, win_rate: 50.75 },
      core: {
        entries: [
          { name: "Eclipse", icon: "item/6692" },
          { name: "Sundered Sky", icon: null },
          { name: "Death's Dance", icon: "item/6333" },
        ],
        games: 119, win_rate: 57.14,
      },
      skill_priority: { entries: [{ name: "Q", icon: null }, { name: "E", icon: null }, { name: "W", icon: null }],
        games: 1751, win_rate: 54.88 },
      lane_advantage: "champion",
      play_style: "aggressive",
      tip: "Don't get chased by Olaf's axes.",
    });
  });

  it("drops the tip when asked, and matchup fields for a general build", () => {
    expect(select(aatroxVsOlaf, false).tip).toBeNull();
    expect(select({ ...aatroxVsOlaf, matchup: null }))
      .toMatchObject({ lane_advantage: null, play_style: null, tip: null });
  });

  it("leaves missing pieces empty", () => {
    expect(select({ ...aatroxVsOlaf, cores: [], runes: [] })).toMatchObject({ core: null, runes: null });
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
