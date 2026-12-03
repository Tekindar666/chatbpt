import { describe, expect, it } from "vitest";
import type { ThreadItem } from "@openai/codex-sdk";
import { blindPickResponseSchema } from "./contract";
import { agentOutputSchema, agentResponseSchema } from "../agent/contract";
import { parseAgentResult } from "../agent/result";
import { buildAgentPrompt } from "../agent/prompt";

function response() {
  return {
    type: "blind_pick_recommendations" as const,
    status: "ok" as "ok" | "needs_clarification" | "insufficient_data",
    opponent: null,
    position: "top" as const,
    recommendations: [{
      champion: { id: 86, english_name: "Garen", display_name: "盖伦" },
      category: "pool_pick" as "pool_pick" | "accessible_pick" | "both",
      personal_record: { games: 1, wins: 1, win_rate: 100 } as {
        games: number; wins: number; win_rate: number;
      } | null,
      role_win_rate: 51.5,
      role_games: 10000,
      difficulty: 5 as number | null,
      ban: {
        champion: { id: 133, english_name: "Quinn", display_name: "奎因" },
        pick_win_rate: 46,
        matchup_games: 1000,
        reason: "返回的对局中，盖伦对奎因的胜率最低。",
      } as {
        champion: { id: number; english_name: string; display_name: string };
        pick_win_rate: number; matchup_games: number; reason: string;
      } | null,
      reason: "个人记录 1 胜 0 负，胜率 100%；样本很小。",
    }],
    message: "根据个人记录和 OP.GG 数据，推荐：",
    limitations: ["个人记录不一定仅限上路；难度评分不代表盲选安全性。"],
  };
}

function evidence(tools = [
  "lol_get_summoner_profile", "lol_list_lane_meta_champions",
  "lol_list_champion_details", "lol_get_champion_analysis",
]): ThreadItem[] {
  return tools.map((tool, i) => ({
    id: String(i), type: "mcp_tool_call", server: "opgg", tool,
    arguments: {}, status: "completed", result: { content: [], structured_content: {} },
  }));
}

describe("blind-pick contract", () => {
  it("accepts a one-game 100% personal record", () => {
    expect(blindPickResponseSchema.parse(response()).recommendations[0].personal_record?.games).toBe(1);
  });

  it("accepts an accessible outside pick at the exact difficulty cutoff", () => {
    const data = response();
    data.recommendations[0].category = "accessible_pick";
    data.recommendations[0].personal_record = null;
    expect(blindPickResponseSchema.safeParse(data).success).toBe(true);
    data.recommendations[0].difficulty = 6;
    expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
    data.recommendations[0].difficulty = null;
    expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
  });

  it("requires personal evidence for pool and merged picks", () => {
    const data = response();
    data.recommendations[0].category = "both";
    expect(blindPickResponseSchema.safeParse(data).success).toBe(true);
    data.recommendations[0].personal_record = null;
    expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
  });

  it("permits unknown difficulty for a pool-only pick", () => {
    const data = response();
    data.recommendations[0].difficulty = null;
    expect(blindPickResponseSchema.safeParse(data).success).toBe(true);
  });

  it("rejects invented personal rates and impossible records", () => {
    for (const record of [
      { wins: 1, games: 0, win_rate: 100 },
      { wins: 3, games: 2, win_rate: 100 },
      { wins: 1, games: 2, win_rate: 80 },
    ]) {
      const data = response();
      data.recommendations[0].personal_record = record;
      expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
    }
  });

  it("allows ordinary rate rounding", () => {
    const data = response();
    data.recommendations[0].personal_record = { wins: 1, games: 3, win_rate: 33.33 };
    expect(blindPickResponseSchema.safeParse(data).success).toBe(true);
  });

  it("rejects favorable, sample-free, and self bans", () => {
    for (const change of [
      { pick_win_rate: 50 }, { matchup_games: 0 },
      { champion: { id: 86, english_name: "Garen", display_name: "盖伦" } },
    ]) {
      const data = response();
      Object.assign(data.recommendations[0].ban!, change);
      expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
    }
  });

  it("allows a missing ban rather than inventing one", () => {
    const data = response();
    data.recommendations[0].ban = null;
    expect(blindPickResponseSchema.safeParse(data).success).toBe(true);
  });

  it("rejects duplicate picks and categories", () => {
    const data = response();
    data.recommendations.push({ ...data.recommendations[0] });
    expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
    data.recommendations[1].champion = { id: 36, english_name: "Dr. Mundo", display_name: "蒙多" };
    expect(blindPickResponseSchema.safeParse(data).success).toBe(false);
  });

  it("rejects a missing lane or opponent in blind-pick output", () => {
    expect(blindPickResponseSchema.safeParse({ ...response(), position: null }).success).toBe(false);
    expect(blindPickResponseSchema.safeParse({ ...response(), opponent: { id: 82 } }).success).toBe(false);
  });

  it("allows clarification and missing data without recommendations", () => {
    for (const status of ["needs_clarification", "insufficient_data"]) {
      expect(blindPickResponseSchema.safeParse({
        ...response(), status, position: null, recommendations: [],
      }).success).toBe(true);
    }
  });
});

describe("mode routing and evidence", () => {
  it("uses an object-root output schema and validates the selected mode", () => {
    expect(agentOutputSchema.type).toBe("object");
    expect(agentResponseSchema.parse(response()).type).toBe("blind_pick_recommendations");
    expect(agentResponseSchema.safeParse({ ...response(), type: "counter_recommendations" }).success).toBe(false);
  });

  it("requires role evidence, difficulty evidence for accessible picks, and ban evidence", () => {
    const data = response();
    data.recommendations[0].category = "both";
    expect(parseAgentResult(JSON.stringify(data), evidence()).type).toBe("blind_pick_recommendations");
    for (const tool of ["lol_get_summoner_profile", "lol_list_lane_meta_champions",
      "lol_list_champion_details", "lol_get_champion_analysis"]) {
      expect(() => parseAgentResult(JSON.stringify(data), evidence().filter(
        (item) => item.type !== "mcp_tool_call" || item.tool !== tool,
      ))).toThrow();
    }
  });

  it("can return a pool pick when difficulty and ban evidence are unavailable", () => {
    const data = response();
    data.recommendations[0].difficulty = null;
    data.recommendations[0].ban = null;
    expect(parseAgentResult(JSON.stringify(data), evidence([
      "lol_get_summoner_profile", "lol_list_lane_meta_champions",
    ])).status).toBe("ok");
  });

  it("provides both policies without requiring an opponent for blind picks", () => {
    const prompt = buildAgentPrompt({
      messages: [{ role: "user", content: "上路先手选什么？" }],
    }, "剑魔 → Aatrox");
    expect(prompt).toContain("counter_recommendations");
    expect(prompt).toContain("blind_pick_recommendations");
    expect(prompt).toContain("Do not ask for an enemy in this mode");
    expect(prompt).toContain("A 1-0 champion MUST outrank a 60-40 champion");
    expect(prompt).toContain("info.difficulty <= 5");
    expect(prompt).toContain("剑魔 → Aatrox");
  });
});
