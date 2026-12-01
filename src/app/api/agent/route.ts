import { Codex } from "@openai/codex-sdk";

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
        ],
      },
    },
  },
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const message = body.message;
    const thread = codex.startThread({
      workingDirectory: process.cwd(),
    });
    const result = await thread.run(`$chinese-chamion-aliases\n\n${message}`);

    return Response.json({
      message: result.finalResponse,
    });
  } catch {
    throw new Error("error when connecting to openai server");
  }
}
