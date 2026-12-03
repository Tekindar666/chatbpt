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

describe("formatResponse", () => {
  it("uses English labels and English champion names", () => {
    const text = formatResponse(response, "en");
    expect(text).toContain("### Warwick · Statistical counter");
    expect(text).toContain("**55.7%** win rate against Mordekaiser across 1,000 games (favorable)");
    expect(text).toContain("### Limitations");
    expect(text).not.toContain("狼人");
  });

  it("rounds win rates to one decimal", () => {
    const precise = {
      ...response,
      recommendations: [{ ...response.recommendations[0], matchup_win_rate: 50.4884 }],
    };
    expect(formatResponse(precise, "en")).toContain("**50.5%**");
  });

  it("uses Chinese labels with Chinese and English champion names", () => {
    const text = formatResponse(response, "zh-CN");
    expect(text).toContain("### 狼人 (Warwick) · 数据克制");
    expect(text).toContain("对阵铁男 (Mordekaiser)胜率 **55.7%**，共 1,000 场（优势）");
    expect(text).toContain("### 局限");
  });
});
