import { readFile } from "node:fs/promises";
import path from "node:path";
import { Codex } from "@openai/codex-sdk";
import { counterRequestSchema } from "@/lib/counters/contract";
import { buildAgentPrompt } from "@/lib/agent/prompt";
import { runAgentTurn } from "@/lib/agent/run";

export const runtime = "nodejs";

const codex = new Codex({
  config: {
    mcp_servers: {
      opgg: {
        url: "https://mcp-api.op.gg/mcp",
        enabled_tools: [
          "lol_get_summoner_profile",
          "lol_list_summoner_matches",
          "lol_get_champion_analysis",
          "lol_get_lane_matchup_guide",
          "lol_list_lane_meta_champions",
          "lol_list_champion_details",
        ],
      },
    },
  },
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = counterRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Expected a non-empty message and optional player identity." }, { status: 400 });
  }

  try {
    const aliases = await readFile(path.join(
      process.cwd(), ".agents/skills/chinese-champion-aliases/SKILL.md",
    ), "utf8");
    const thread = codex.startThread({
      workingDirectory: process.cwd(),
      sandboxMode: "read-only",
      approvalPolicy: "never",
      webSearchMode: "disabled",
    });
    const result = await runAgentTurn(
      thread, buildAgentPrompt(parsed.data, aliases), request.signal,
    );
    return Response.json(result);
  } catch {
    return Response.json({
      error: "Could not produce validated recommendations. Please retry.",
    }, { status: 502 });
  }
}
