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
    counter,
    { ...counter, champion: { id: 36, english_name: "Dr. Mundo", display_name: "蒙多" },
      category: "both", matchup_win_rate: 54.2, matchup_games: 3623, player_games: 12 },
    { ...counter, champion: { id: 266, english_name: "Aatrox", display_name: "剑魔" },
      category: "pool_pick", matchup_win_rate: 48, matchup_games: 144, player_games: 1,
      assessment: "unfavorable" },
  ],
  limitations: ["First note.", "Second note."],
};

describe("formatResponse", () => {
  it("lists counters, then pool picks, then notes, in English", () => {
    expect(formatResponse(full, "en")).toBe([
      "intro",
      "Counters: **Warwick** 55.7% (1,000 games), **Dr. Mundo** 54.2% (3,623 games)",
      "From your pool: **Dr. Mundo**, listed above (you have 12 ranked games); "
        + "**Aatrox**, 48% against Mordekaiser over 144 games (you have 1 ranked game), still unfavorable",
      "_First note. Second note._",
    ].join("\n\n"));
  });

  it("rounds win rates to one decimal", () => {
    const precise = { ...response, recommendations: [{ ...counter, matchup_win_rate: 50.4884 }] };
    expect(formatResponse(precise, "en")).toContain("50.5%");
  });

  it("uses Chinese labels with Chinese and English champion names", () => {
    const text = formatResponse(full, "zh-CN");
    expect(text).toContain("克制英雄：**狼人 (Warwick)** 55.7%（1,000 场）、**蒙多 (Dr. Mundo)** 54.2%（3,623 场）");
    expect(text).toContain("**剑魔 (Aatrox)**，对铁男 (Mordekaiser)胜率 48%，共 144 场（你有 1 场排位），仍是劣势");
    expect(text).toContain("_First note.Second note._");
  });
});
