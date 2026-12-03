import { z } from "zod";
import { championSchema } from "../counters/contract";

const sample = {
  games: z.number().int().positive(),
  win_rate: z.number().min(0).max(100),
};

const optionSchema = z.strictObject({ names: z.array(z.string().min(1)).min(1), ...sample });

export const buildResponseShape = z.strictObject({
  type: z.literal("build_recommendation"),
  status: z.enum(["ok", "needs_clarification", "insufficient_data"]),
  champion: championSchema.nullable(),
  opponent: championSchema.nullable(),
  position: z.enum(["top", "jungle", "mid", "adc", "support"]).nullable(),
  build: z.strictObject({
    runes: z.strictObject({
      primary_tree: z.string().min(1),
      primary: z.array(z.string().min(1)).min(1),
      secondary_tree: z.string().min(1),
      secondary: z.array(z.string().min(1)).min(1),
      ...sample,
    }).nullable(),
    spells: optionSchema.nullable(),
    starter: optionSchema.nullable(),
    boots: optionSchema.nullable(),
    core: optionSchema.nullable(),
    skill_priority: optionSchema.nullable(),
    lane_advantage: z.enum(["champion", "opponent"]).nullable(),
    play_style: z.string().min(1).nullable(),
    tip: z.string().min(1).nullable(),
  }).nullable(),
  message: z.string().min(1),
  limitations: z.array(z.string().min(1)),
});

export const buildResponseSchema = buildResponseShape.superRefine((response, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  const { build } = response;
  if (response.status !== "ok" && build) issue("Unresolved responses must not contain a build.");
  if (response.status === "ok") {
    if (!response.champion || !response.position || !build) {
      issue("A build requires a champion, a lane, and build data.");
    } else if (!build.core && !build.runes) {
      issue("A build needs at least core items or runes.");
    }
  }
  if (response.opponent && response.opponent.id === response.champion?.id) {
    issue("The opponent cannot be the user's champion.");
  }
  if (!response.opponent && (build?.lane_advantage || build?.play_style || build?.tip)) {
    issue("Matchup details require an opponent.");
  }
});

export type BuildResponse = z.infer<typeof buildResponseSchema>;
