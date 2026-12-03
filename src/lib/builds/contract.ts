import { z } from "zod";
import { championSchema } from "../counters/contract";
import { DDRAGON_CDN } from "../ddragon/icons";

const sample = {
  games: z.number().int().positive(),
  win_rate: z.number().min(0).max(100),
};

/** Icons are built on the server and may only point at Riot's Data Dragon CDN. */
const iconSchema = z.string().startsWith(`${DDRAGON_CDN}/`).nullable();
const entrySchema = z.strictObject({ name: z.string().min(1), icon: iconSchema });
const entriesSchema = z.array(entrySchema).min(1);
const optionSchema = z.strictObject({ entries: entriesSchema, ...sample });

export const buildResponseShape = z.strictObject({
  type: z.literal("build_recommendation"),
  status: z.enum(["ok", "needs_clarification", "insufficient_data"]),
  champion: championSchema.nullable(),
  opponent: championSchema.nullable(),
  position: z.enum(["top", "jungle", "mid", "adc", "support"]).nullable(),
  build: z.strictObject({
    portraits: z.strictObject({ champion: iconSchema, opponent: iconSchema }),
    runes: z.strictObject({
      primary_tree: entrySchema,
      primary: entriesSchema,
      secondary_tree: entrySchema,
      secondary: entriesSchema,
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
  if (!response.opponent && (build?.lane_advantage || build?.play_style || build?.tip || build?.portraits.opponent)) {
    issue("Matchup details require an opponent.");
  }
});

export type BuildResponse = z.infer<typeof buildResponseSchema>;
