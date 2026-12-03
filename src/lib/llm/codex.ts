import "server-only";
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Codex, type ModelReasoningEffort } from "@openai/codex-sdk";
import { z } from "zod";
import type { ModelId } from "../models";

const codex = new Codex({ config: { mcp_servers: {} } });

// An empty directory keeps repository files and AGENTS.md out of the model context.
const workingDirectory = path.join(os.tmpdir(), "chatbpt-llm");
mkdirSync(workingDirectory, { recursive: true });

// The CLI accepts "none" for these models even though the SDK type omits it.
const FASTEST_EFFORT: Record<ModelId, ModelReasoningEffort> = {
  "gpt-6.2-sol": "low",
  "gpt-6.1-sol": "low",
  "gpt-6.1-terra": "none" as ModelReasoningEffort,
  "gpt-6-sol": "low",
  "gpt-6-luna": "none" as ModelReasoningEffort,
  "gpt-5.6-luna": "none" as ModelReasoningEffort,
};

async function runOnce<T extends z.ZodType>(
  prompt: string, schema: T, model: ModelId, signal: AbortSignal,
): Promise<z.infer<T>> {
  const thread = codex.startThread({
    model,
    modelReasoningEffort: FASTEST_EFFORT[model],
    workingDirectory,
    skipGitRepoCheck: true,
    sandboxMode: "read-only",
    approvalPolicy: "never",
    webSearchMode: "disabled",
  });
  const turn = await thread.run(prompt, { outputSchema: z.toJSONSchema(schema), signal });
  return schema.parse(JSON.parse(turn.finalResponse));
}

/** Tries each model in order, giving each its own time limit. */
export async function runQuickJson<T extends z.ZodType>(
  prompt: string,
  schema: T,
  options: { models: ModelId[]; signal?: AbortSignal; timeoutMs: number },
): Promise<z.infer<T>> {
  const models = [...new Set(options.models)];
  let lastError: unknown = new Error("No model configured.");
  for (const model of models) {
    if (options.signal?.aborted) break;
    try {
      return await runOnce(prompt, schema, model, AbortSignal.any([
        ...(options.signal ? [options.signal] : []),
        AbortSignal.timeout(options.timeoutMs),
      ]));
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
