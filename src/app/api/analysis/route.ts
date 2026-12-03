import { z } from "zod";
import { analysisRequestSchema, analysisResponseSchema } from "@/lib/analysis/contract";
import { buildAnalysisPrompt } from "@/lib/analysis/prompt";
import { runQuickJson } from "@/lib/llm/openai";
import { DEFAULT_MODEL } from "@/lib/models";
import { getProfileDetails } from "@/lib/opgg/api";

export const runtime = "nodejs";

const analysisOutputSchema = z.strictObject({ analysis: z.string().min(1) });

export async function POST(request: Request) {
  try {
    const { player, model = DEFAULT_MODEL, locale } = analysisRequestSchema.parse(
      await request.json(),
    );
    const profile = await getProfileDetails(player, request.signal);
    const { analysis } = await runQuickJson(
      buildAnalysisPrompt(player, profile, locale),
      analysisOutputSchema,
      { models: [model], signal: request.signal, timeoutMs: 60_000 },
    );
    return Response.json(analysisResponseSchema.parse({ analysis: analysis.trim() }));
  } catch {
    return Response.json(
      {
        error: "could not get user data. pls try again",
      },
      { status: 502 },
    );
  }
}
