import { expect, it } from "vitest";
import type { Thread, ThreadEvent } from "@openai/codex-sdk";
import { MAX_TOOL_CALLS, runCounterTurn } from "./run";

function threadFor(events: ThreadEvent[]): Pick<Thread, "runStreamed"> {
  return {
    async runStreamed() {
      return { events: (async function* () { yield* events; })() };
    },
  };
}

it("returns validated clarification JSON from completed events", async () => {
  const data = {
    type: "counter_recommendations", status: "needs_clarification",
    opponent: null, position: null, recommendations: [],
    message: "你想针对哪个英雄？", limitations: [],
  };
  const thread = threadFor([{
    type: "item.completed",
    item: { id: "answer", type: "agent_message", text: JSON.stringify(data) },
  }]);
  expect(await runCounterTurn(thread, "question", new AbortController().signal)).toEqual(data);
});

it("aborts when the tool-call budget is exceeded", async () => {
  let signal: AbortSignal | undefined;
  const events: ThreadEvent[] = Array.from({ length: MAX_TOOL_CALLS + 1 }, (_, i) => ({
    type: "item.started",
    item: {
      id: String(i), type: "mcp_tool_call", server: "opgg", tool: "lol_get_champion_analysis",
      arguments: {}, status: "in_progress",
    },
  }));
  const thread: Pick<Thread, "runStreamed"> = {
    async runStreamed(_, options) {
      signal = options?.signal;
      return { events: (async function* () { yield* events; })() };
    },
  };
  await expect(runCounterTurn(thread, "question", new AbortController().signal))
    .rejects.toThrow("budget exceeded");
  expect(signal?.aborted).toBe(true);
});

it("does not count updates to the same call as additional calls", async () => {
  const item = {
    id: "one", type: "mcp_tool_call" as const, server: "opgg",
    tool: "lol_get_champion_analysis", arguments: {}, status: "in_progress" as const,
  };
  const events: ThreadEvent[] = Array.from({ length: MAX_TOOL_CALLS + 1 }, () => ({
    type: "item.updated", item,
  }));
  events.push({ type: "turn.failed", error: { message: "upstream failure" } });
  await expect(runCounterTurn(threadFor(events), "question", new AbortController().signal))
    .rejects.toThrow("agent turn failed");
});
