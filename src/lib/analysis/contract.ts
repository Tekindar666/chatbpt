import { z } from "zod";
import { modelSchema } from "../models";
import { localeSchema } from "../i18n/locales";

export const REGIONS = [
  "NA", "EUW", "EUNE", "KR", "JP", "BR", "LAN", "LAS", "OCE",
  "RU", "TR", "PH", "SG", "TH", "TW", "VN", "ME", "SEA",
] as const;

export const playerSchema = z.strictObject({
  game_name: z.string().trim().min(1).max(100),
  tag_line: z.string().trim().min(1).max(20),
  region: z.enum(REGIONS),
});

export const analysisRequestSchema = z.strictObject({
  player: playerSchema,
  model: modelSchema.optional(),
  locale: localeSchema.optional(),
});

export const analysisResponseSchema = z.strictObject({
  analysis: z.string().trim().min(1),
});

export type Region = (typeof REGIONS)[number];
export type Player = z.infer<typeof playerSchema>;
export type AnalysisRequest = z.infer<typeof analysisRequestSchema>;
export type AnalysisResponse = z.infer<typeof analysisResponseSchema>;
