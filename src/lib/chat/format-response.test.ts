import { describe, expect, it } from "vitest";
import type { BuildResponse } from "../builds/contract";
import type { CounterResponse } from "../counters/contract";
import { formatResponse } from "./format-response";

const response: CounterResponse = {
  type: "counter_recommendations",
  status: "ok",
  opponent: { id: 82, english_name: "Mordekaiser", display_name: "铁男" },
  position: "top",
  recommendations: [{
    champion: { id: 19, english_name: "Warwick", display_name: "狼人" },
    category: "statistical_counter",
    matchup_win_rate: 55.7,
    matchup_games: 1000,
    player_games: null,
    assessment: "favorable",
    reason: "reason",
  }],
  message: "intro",
  limitations: ["sample note"],
};

const counter = response.recommendations[0];
const full: CounterResponse = {
  ...response,
  recommendations: [
    { ...counter, champion: { id: 62, english_name: "Wukong", display_name: "悟空" },
      category: "pool_pick", matchup_win_rate: 51.9, matchup_games: 347, player_games: 6 },
    { ...counter, champion: { id: 266, english_name: "Aatrox", display_name: "剑魔" },
      category: "both", matchup_win_rate: 51.4, matchup_games: 2071, player_games: 1 },
    counter,
  ],
  limitations: ["First note.", "Second note."],
};

describe("formatResponse", () => {
  it("lists pool picks, then other counters, then notes, in English", () => {
    expect(formatResponse(full, "en")).toBe([
      "intro",
      "From your pool: **Wukong**, 51.9% against Mordekaiser over 347 games (you have 6 ranked games); "
        + "**Aatrox**, 51.4% against Mordekaiser over 2,071 games (you have 1 ranked game)",
      "Other counters: **Warwick** 55.7% (1,000 games)",
      "_First note. Second note._",
    ].join("\n\n"));
  });

  it("labels counters plainly when there is no pool pick", () => {
    expect(formatResponse(response, "en")).toContain("Counters: **Warwick** 55.7% (1,000 games)");
  });

  it("rounds win rates to one decimal", () => {
    const precise = { ...response, recommendations: [{ ...counter, matchup_win_rate: 50.4884 }] };
    expect(formatResponse(precise, "en")).toContain("50.5%");
  });

  it("uses Chinese labels with Chinese and English champion names", () => {
    const text = formatResponse(full, "zh-CN");
    expect(text).toContain("你的英雄池：**悟空 (Wukong)**，对铁男 (Mordekaiser)胜率 51.9%，共 347 场（你有 6 场排位）；");
    expect(text).toContain("其他克制英雄：**狼人 (Warwick)** 55.7%（1,000 场）");
    expect(text).toContain("_First note.Second note._");
  });
});

const entries = (...names: string[]) => names.map((name) => ({ name, icon: null }));
const build: BuildResponse = {
  type: "build_recommendation",
  status: "ok",
  champion: { id: 266, english_name: "Aatrox", display_name: "亚托克斯" },
  opponent: { id: 2, english_name: "Olaf", display_name: "奥拉夫" },
  position: "top",
  build: {
    portraits: { champion: null, opponent: null },
    runes: {
      primary_tree: { name: "Precision", icon: null }, primary: entries("Conqueror", "Triumph", "Legend: Haste", "Last Stand"),
      secondary_tree: { name: "Resolve", icon: null }, secondary: entries("Revitalize", "Bone Plating"),
      games: 928, win_rate: 51.94,
    },
    spells: { entries: entries("Flash", "Ignite"), games: 1883, win_rate: 51.41 },
    starter: { entries: entries("Doran's Blade", "Health Potion", "Health Potion"), games: 1660, win_rate: 51.02 },
    boots: { entries: entries("Plated Steelcaps"), games: 1933, win_rate: 50.75 },
    core: { entries: entries("Eclipse", "Sundered Sky", "Death's Dance"), games: 119, win_rate: 57.14 },
    skill_priority: { entries: entries("Q", "E", "W"), games: 1751, win_rate: 54.88 },
    lane_advantage: "champion",
    play_style: "aggressive",
    tip: "Respect Olaf's R.",
  },
  message: "Aatrox build against Olaf in top:",
  limitations: ["Builds are the most played choices in OP.GG ranked games."],
};

describe("formatResponse for builds", () => {
  it("lists the build in short lines", () => {
    expect(formatResponse(build, "en")).toBe([
      "Aatrox build against Olaf in top:",
      [
        "- Lane advantage: Aatrox · Play style: aggressive",
        "- Runes: Conqueror · Triumph · Legend: Haste · Last Stand / Revitalize · Bone Plating",
        "- Spells: Flash + Ignite · Start: Doran's Blade + 2× Health Potion · Skills: Q > E > W",
        "- Items: Eclipse → Sundered Sky → Death's Dance (119 games, 57.1% win) · Boots: Plated Steelcaps",
        "- Tip: Respect Olaf's R.",
      ].join("\n"),
      "_Builds are the most played choices in OP.GG ranked games._",
    ].join("\n\n"));
  });

  it("skips missing pieces and translates labels", () => {
    const partial: BuildResponse = {
      ...build,
      opponent: null,
      build: { ...build.build!, starter: null, spells: null, lane_advantage: null, play_style: null, tip: null },
    };
    const text = formatResponse(partial, "zh-CN");
    expect(text).toContain("- 加点：Q > E > W\n");
    expect(text).toContain("- 核心装：Eclipse → Sundered Sky → Death's Dance（119 场，胜率 57.1%） · 鞋子：Plated Steelcaps");
    expect(text).not.toContain("对线优势");
  });

  it("shows only the question when clarifying", () => {
    const ask: BuildResponse = { ...build, status: "needs_clarification", build: null, limitations: [],
      message: "Which champion are you playing?" };
    expect(formatResponse(ask, "en")).toBe("Which champion are you playing?");
  });
});
