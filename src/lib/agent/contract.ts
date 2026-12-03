import { z } from "zod";
import { counterResponseSchema, counterResponseShape } from "../counters/contract";
import { playerSchema } from "../analysis/contract";
import { blindPickResponseSchema, blindPickResponseShape } from "../blind-picks/contract";
import { buildResponseSchema } from "../builds/contract";
import { modelSchema } from "../models";
import { localeSchema } from "../i18n/locales";

export const MAX_CHAT_MESSAGES = 10;
export const MAX_USER_MESSAGE_LENGTH = 4000;
export const MAX_ASSISTANT_MESSAGE_LENGTH = 8000;

export const chatMessageSchema = z.discriminatedUnion("role", [
  z.strictObject({
    role: z.literal("user"),
    content: z.string().trim().min(1).max(MAX_USER_MESSAGE_LENGTH),
  }),
  z.strictObject({
    role: z.literal("assistant"),
    content: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_LENGTH),
  }),
]);

export const agentRequestSchema = z.strictObject({
  messages: z.array(chatMessageSchema).min(1).max(MAX_CHAT_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === "user", {
      message: "The last message must come from the user.",
    }),
  player: playerSchema.optional(),
  model: modelSchema.optional(),
  locale: localeSchema.optional(),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type AgentRequest = z.infer<typeof agentRequestSchema>;

export const agentResponseSchema = z.discriminatedUnion("type", [
  counterResponseSchema,
  blindPickResponseSchema,
  buildResponseSchema,
]);

export type AgentResponse = z.infer<typeof agentResponseSchema>;

// Keep an object at the JSON Schema root; the model selects the response type.
const outputShape = counterResponseShape.extend({
  type: z.enum(["counter_recommendations", "blind_pick_recommendations"]),
  recommendations: z.array(z.union([
    counterResponseShape.shape.recommendations.element,
    blindPickResponseShape.shape.recommendations.element,
  ])).max(2),
});

export const agentOutputSchema = z.toJSONSchema(outputShape);
