import "server-only";
import type { ChatMessage } from "../agent/contract";
import type { Catalog } from "../champions/catalog";
import { runQuickJson } from "../llm/codex";
import { buildIntentPrompt, intentFromLlm, llmIntentSchema } from "./llm-intent";
import type { Intent } from "./parse";

// Intent parsing is on the critical path, so it uses fixed fast models rather than
// the user's choice; measured at about 3–4 seconds through Codex.
const INTENT_MODELS = ["gpt-5.6-luna", "gpt-6-luna"] as const;

export async function parseIntentWithLlm(
  messages: ChatMessage[],
  catalog: Catalog,
  aliasTable: string,
  signal?: AbortSignal,
): Promise<Intent> {
  const result = await runQuickJson(buildIntentPrompt(messages, aliasTable), llmIntentSchema, {
    models: [...INTENT_MODELS],
    signal,
    timeoutMs: 8_000,
  });
  return intentFromLlm(result, catalog);
}
