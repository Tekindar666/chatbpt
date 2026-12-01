import type { ThreadItem } from "@openai/codex-sdk";
import { counterResponseSchema } from "./contract";

export function completedOpggTools(items: ThreadItem[]) {
  return new Set(items.filter(
    (item) => item.type === "mcp_tool_call" &&
      item.server === "opgg" && item.status === "completed" &&
      item.result && !item.error,
  ).map((item) => item.type === "mcp_tool_call" ? item.tool : ""));
}

export function parseCounterResult(finalResponse: string, items: ThreadItem[]) {
  const response = counterResponseSchema.parse(JSON.parse(finalResponse));

  if (response.status === "ok") {
    const completedTools = completedOpggTools(items);

    if (!completedTools.has("lol_get_summoner_profile") ||
        !completedTools.has("lol_get_champion_analysis")) {
      throw new Error("Recommendations require successful OP.GG profile and matchup calls.");
    }
  }

  return response;
}
