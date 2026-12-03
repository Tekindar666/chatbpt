import { z } from "zod";
import { playerSchema } from "@/lib/analysis/contract";
import { getRankedPool } from "@/lib/opgg/api";

export const runtime = "nodejs";

const warmRequestSchema = z.strictObject({ player: playerSchema });

export async function POST(request: Request) {
  const parsed = warmRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  try {
    await getRankedPool(parsed.data.player);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 502 });
  }
}
