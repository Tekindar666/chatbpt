import type { ThreadItem } from "@openai/codex-sdk";
import { agentResponseSchema } from "./contract";
import { completedOpggTools, parseCounterResult } from "../counters/result";

export function parseAgentResult(finalResponse: string, items: ThreadItem[]) {
  const response = agentResponseSchema.parse(JSON.parse(finalResponse));
  if (response.type === "counter_recommendations") {
    return parseCounterResult(finalResponse, items);
  }
  if (response.type === "build_recommendation") {
    throw new Error("The legacy agent does not produce builds.");
  }

  if (response.status === "ok") {
    const completed = completedOpggTools(items);
    const required = ["lol_get_summoner_profile", "lol_list_lane_meta_champions"];
    if (response.recommendations.some((pick) => pick.category !== "pool_pick")) {
      required.push("lol_list_champion_details");
    }
    if (response.recommendations.some((pick) => pick.ban !== null)) {
      required.push("lol_get_champion_analysis");
    }
    if (required.some((tool) => !completed.has(tool))) {
      throw new Error("Blind picks require successful OP.GG role, player, difficulty, and ban evidence.");
    }
  }
  return response;
}
