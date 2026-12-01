import type { Thread, ThreadItem } from "@openai/codex-sdk";
import { agentOutputSchema } from "./contract";
import { parseAgentResult } from "./result";

export const MAX_TOOL_CALLS = 14;

export async function runStructuredTurn<T>(
  thread: Pick<Thread, "runStreamed">,
  prompt: string,
  requestSignal: AbortSignal,
  contract: { outputSchema: unknown; parse: (text: string, items: ThreadItem[]) => T },
) {
  const controller = new AbortController();
  const signal = AbortSignal.any([
    requestSignal,
    controller.signal,
    AbortSignal.timeout(120_000),
  ]);

  try {
    const { events } = await thread.runStreamed(prompt, {
      outputSchema: contract.outputSchema,
      signal,
    });
    const items = new Map<string, ThreadItem>();
    const toolCalls = new Set<string>();
    let finalResponse = "";

    for await (const event of events) {
      if (event.type === "turn.failed" || event.type === "error") {
        throw new Error("The agent turn failed.");
      }
      if (event.type === "item.started" || event.type === "item.updated" ||
          event.type === "item.completed") {
        const item = event.item;
        if (item.type === "mcp_tool_call") {
          toolCalls.add(item.id);
          if (toolCalls.size > MAX_TOOL_CALLS) {
            throw new Error("OP.GG tool-call budget exceeded.");
          }
        }
        if (event.type === "item.completed") {
          items.set(item.id, item);
          if (item.type === "agent_message") finalResponse = item.text;
        }
      }
    }

    return contract.parse(finalResponse, [...items.values()]);
  } finally {
    controller.abort();
  }
}

export function runAgentTurn(
  thread: Pick<Thread, "runStreamed">,
  prompt: string,
  signal: AbortSignal,
) {
  return runStructuredTurn(thread, prompt, signal, {
    outputSchema: agentOutputSchema,
    parse: parseAgentResult,
  });
}
