import { describe, expect, it } from "vitest";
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
