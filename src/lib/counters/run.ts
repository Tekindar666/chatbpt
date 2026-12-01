import type { Thread } from "@openai/codex-sdk";
import { runStructuredTurn } from "../agent/run";
import { counterOutputSchema } from "./contract";
import { parseCounterResult } from "./result";

export { MAX_TOOL_CALLS } from "../agent/run";

export function runCounterTurn(
  thread: Pick<Thread, "runStreamed">,
  prompt: string,
  signal: AbortSignal,
) {
  return runStructuredTurn(thread, prompt, signal, {
    outputSchema: counterOutputSchema,
    parse: parseCounterResult,
  });
}
