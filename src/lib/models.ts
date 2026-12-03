import { z } from "zod";

export const MODEL_IDS = [
  "gpt-6.2-sol",
  "gpt-6.1-sol",
  "gpt-6.1-terra",
  "gpt-6-sol",
  "gpt-6-luna",
  "gpt-5.6-luna",
] as const;

export type ModelId = (typeof MODEL_IDS)[number];

export const DEFAULT_MODEL: ModelId = "gpt-6.1-sol";

export const MODEL_LABELS: Record<ModelId, string> = {
  "gpt-6.2-sol": "GPT-6.2-Sol",
  "gpt-6.1-sol": "GPT-6.1-Sol",
  "gpt-6.1-terra": "GPT-6.1 Terra",
  "gpt-6-sol": "GPT-6-Sol",
  "gpt-6-luna": "GPT-6-Luna",
  "gpt-5.6-luna": "GPT-5.6-Luna",
};

export const modelSchema = z.enum(MODEL_IDS);
