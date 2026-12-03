import { z } from "zod";
import { agentResponseSchema } from "@/lib/agent/contract";
import { localeSchema } from "@/lib/i18n/locales";
import { runQuickJson } from "@/lib/llm/openai";
import { DEFAULT_MODEL, modelSchema } from "@/lib/models";
import { buildSummaryPrompt } from "@/lib/summary/prompt";

export const runtime = "nodejs";

const summaryRequestSchema = z.strictObject({
  response: agentResponseSchema,
  locale: localeSchema,
  model: modelSchema.optional(),
});

const summarySchema = z.strictObject({ summary: z.string().trim().min(1).max(600) });

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = summaryRequestSchema.safeParse(body);
  if (!parsed.success || parsed.data.response.status !== "ok") {
    return Response.json({ error: "Expected an ok recommendation response." }, { status: 400 });
  }

  try {
    const { response, locale, model } = parsed.data;
    const result = await runQuickJson(buildSummaryPrompt(response, locale), summarySchema, {
      models: [model ?? DEFAULT_MODEL, "gpt-5.6-luna"],
      signal: request.signal,
      timeoutMs: 12_000,
    });
    return Response.json(result);
  } catch {
    return Response.json({ error: "Could not summarize." }, { status: 502 });
  }
}
