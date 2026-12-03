import { Codex } from "@openai/codex-sdk";
import { completedOpggTools } from "@/lib/counters/result";
import { analysisRequestSchema, analysisResponseSchema } from "@/lib/analysis/contract";
import { buildAnalysisPrompt } from "@/lib/analysis/prompt";
import { DEFAULT_MODEL } from "@/lib/models";

export const runtime = "nodejs";

const codex = new Codex({
  config: {
    mcp_servers: {
      opgg: {
        url: "https://mcp-api.op.gg/mcp",
        enabled_tools: ["lol_get_summoner_profile"],
      },
    },
  },
});

export async function POST(request: Request) {
  try {
    const { player, model = DEFAULT_MODEL, locale } = analysisRequestSchema.parse(
      await request.json(),
    );
    const thread = codex.startThread({
      model,
      workingDirectory: process.cwd(),
      sandboxMode: "read-only",
      approvalPolicy: "never",
      webSearchMode: "disabled",
    });

    const result = await thread.run(buildAnalysisPrompt(player, locale), { signal: request.signal });
    if (!completedOpggTools(result.items).has("lol_get_summoner_profile")) {
      throw new Error("Analysis requires a successful OP.GG profile call.");
    }
    return Response.json(analysisResponseSchema.parse({
      analysis: result.finalResponse.trim(),
    }));
  } catch {
    return Response.json(
      {
        error: "could not get user data. pls try again",
      },
      { status: 502 },
    );
  }
}
