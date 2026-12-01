import { z } from "zod";

export const counterRequestSchema = z.strictObject({
  message: z.string().trim().min(1).max(4000),
  player: z.strictObject({
    game_name: z.string().trim().min(1).max(100),
    tag_line: z.string().trim().min(1).max(20),
    region: z.string().trim().min(1).max(20),
  }).optional(),
});

export const championSchema = z.strictObject({
  id: z.number().int().positive(),
  english_name: z.string().min(1),
  display_name: z.string().min(1),
});

export const counterResponseShape = z.strictObject({
  type: z.literal("counter_recommendations"),
  status: z.enum(["ok", "needs_clarification", "insufficient_data"]),
  opponent: championSchema.nullable(),
  position: z.enum(["top", "jungle", "mid", "adc", "support"]).nullable(),
  recommendations: z.array(z.strictObject({
    champion: championSchema,
    category: z.enum(["statistical_counter", "pool_pick", "both"]),
    matchup_win_rate: z.number().min(0).max(100),
    matchup_games: z.number().int().positive(),
    player_games: z.number().int().positive().nullable(),
    assessment: z.enum(["favorable", "even", "unfavorable"]),
    reason: z.string().min(1),
  })).max(2),
  message: z.string().min(1),
  limitations: z.array(z.string().min(1)),
});

export const counterOutputSchema = z.toJSONSchema(counterResponseShape);

export const counterResponseSchema = counterResponseShape.superRefine((response, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  const picks = response.recommendations;

  if (response.status !== "ok" && picks.length !== 0) {
    issue("Unresolved responses must not contain recommendations.");
  }
  if (response.status === "ok" && (!response.opponent || !response.position || !picks.length)) {
    issue("Recommendations require an opponent, position, and at least one pick.");
  }
  if (new Set(picks.map((pick) => pick.champion.id)).size !== picks.length) {
    issue("A champion must not appear twice.");
  }
  for (const category of ["statistical_counter", "pool_pick"] as const) {
    if (picks.filter((pick) => pick.category === category || pick.category === "both").length > 1) {
      issue("Each recommendation category may appear only once.");
    }
  }
  for (const pick of picks) {
    if (pick.champion.id === response.opponent?.id) {
      issue("The opponent cannot counter itself.");
    }
    if (pick.category !== "statistical_counter" && pick.player_games === null) {
      issue("Pool picks require recorded player games.");
    }
    const expected = pick.matchup_win_rate > 50 ? "favorable"
      : pick.matchup_win_rate < 50 ? "unfavorable" : "even";
    if (pick.assessment !== expected) {
      issue("Matchup assessment must agree with the reported win rate.");
    }
  }
});

export type CounterRequest = z.infer<typeof counterRequestSchema>;
export type CounterResponse = z.infer<typeof counterResponseSchema>;
