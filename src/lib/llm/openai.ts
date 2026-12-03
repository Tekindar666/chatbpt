import "server-only";
import OpenAI from "openai";
import type { ReasoningEffort } from "openai/resources/shared";
import { z } from "zod";
import type { ModelId } from "../models";

// Created on first use so importing a route doesn't require OPENAI_API_KEY at build time.
let client: OpenAI | null = null;
const getClient = () => client ??= new OpenAI({ maxRetries: 0 });

const FASTEST_EFFORT: Record<ModelId, ReasoningEffort> = {
  "gpt-6.2-sol": "low",
  "gpt-6.1-sol": "low",
  "gpt-6.1-terra": "none",
  "gpt-6-sol": "low",
  "gpt-6-luna": "none",
  "gpt-5.6-luna": "none",
};

/** Structured outputs take a plain JSON Schema object, without the `$schema` URI. */
export function outputSchema(schema: z.ZodType): Record<string, unknown> {
  const json: Record<string, unknown> = { ...z.toJSONSchema(schema) };
  delete json.$schema;
  return json;
}

async function runOnce<T extends z.ZodType>(
  prompt: string, schema: T, model: ModelId, signal: AbortSignal,
): Promise<z.infer<T>> {
  const response = await getClient().responses.create({
    model,
    input: prompt,
    reasoning: { effort: FASTEST_EFFORT[model] },
    text: { format: { type: "json_schema", name: "result", schema: outputSchema(schema), strict: true } },
    store: false,
  }, { signal });
  return schema.parse(JSON.parse(response.output_text));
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
