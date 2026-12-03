import { agentRequestSchema } from "@/lib/agent/contract";
import { getAliasSkill, getCatalog } from "@/lib/champions/load";
import { getIconSet } from "@/lib/ddragon/api";
import { parseIntentWithLlm } from "@/lib/intent/llm";
import {
  getBuild, getDifficulties, getLaneMatchups, getLaneMeta, getMainPositions, getMatchups, getRankedPool,
} from "@/lib/opgg/api";
import { recommend, type RecommendDeps } from "@/lib/picks/recommend";

export const runtime = "nodejs";

const deps: RecommendDeps = {
  getRankedPool,
  getMatchups,
  getLaneMatchups,
  getLaneMeta,
  getDifficulties,
  getMainPositions,
  getBuild,
  getIcons: getIconSet,
  parseIntent: (request, signal) =>
    parseIntentWithLlm(request.messages, getCatalog(), getAliasSkill(), signal),
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = agentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "Expected 1-10 messages ending with a user message, optional player identity, and a supported model.",
      },
      { status: 400 },
    );
  }

  try {
    const { response, timings } = await recommend(parsed.data, deps, getCatalog(), request.signal);
    return Response.json(response, {
      headers: {
        "Server-Timing": `intent;dur=${timings.intent};desc="${timings.llm ? "llm" : "rules"}", data;dur=${timings.data}`,
      },
    });
  } catch {
    return Response.json(
      { error: "Could not produce validated recommendations. Please retry." },
      { status: 502 },
    );
  }
}
