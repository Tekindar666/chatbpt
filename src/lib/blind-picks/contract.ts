import { z } from "zod";
import { championSchema } from "../counters/contract";

export const MAX_EASY_DIFFICULTY = 5;

export const blindPickResponseShape = z.strictObject({
  type: z.literal("blind_pick_recommendations"),
  status: z.enum(["ok", "needs_clarification", "insufficient_data"]),
  opponent: z.null(),
  position: z.enum(["top", "jungle", "mid", "adc", "support"]).nullable(),
  recommendations: z.array(z.strictObject({
    champion: championSchema,
    category: z.enum(["pool_pick", "accessible_pick", "both"]),
    personal_record: z.strictObject({
      games: z.number().int().positive(),
      wins: z.number().int().nonnegative(),
      win_rate: z.number().min(0).max(100),
    }).nullable(),
    role_win_rate: z.number().min(0).max(100),
    role_games: z.number().int().positive(),
    difficulty: z.number().min(0).max(10).nullable(),
    ban: z.strictObject({
      champion: championSchema,
      pick_win_rate: z.number().min(0).max(50).lt(50),
      matchup_games: z.number().int().positive(),
      reason: z.string().min(1),
    }).nullable(),
    reason: z.string().min(1),
  })).max(2),
  message: z.string().min(1),
  limitations: z.array(z.string().min(1)),
});

export const blindPickResponseSchema = blindPickResponseShape.superRefine((response, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  const picks = response.recommendations;
  if (response.status !== "ok" && picks.length) issue("Unresolved responses must not contain picks.");
  if (response.status === "ok" && (!response.position || !picks.length)) {
    issue("Recommendations require a lane and at least one pick.");
  }
  if (new Set(picks.map((pick) => pick.champion.id)).size !== picks.length) {
    issue("Duplicate champions must be merged.");
  }
  for (const category of ["pool_pick", "accessible_pick"] as const) {
    if (picks.filter((pick) => pick.category === category || pick.category === "both").length > 1) {
      issue("Each category may appear only once.");
    }
  }
  for (const pick of picks) {
    if (pick.category !== "accessible_pick" && !pick.personal_record) {
      issue("Pool picks require a personal record.");
    }
    if (pick.category !== "pool_pick" &&
        (pick.difficulty === null || pick.difficulty > MAX_EASY_DIFFICULTY)) {
      issue("Accessible picks require OP.GG difficulty at most 5.");
    }
    if (pick.personal_record) {
      const { wins, games, win_rate } = pick.personal_record;
      if (wins > games || Math.abs(win_rate - 100 * wins / games) > 0.011) {
        issue("Personal win rate must agree with wins and games.");
      }
    }
    if (pick.ban?.champion.id === pick.champion.id) issue("Do not ban the recommended champion.");
  }
});

export type BlindPickResponse = z.infer<typeof blindPickResponseSchema>;
