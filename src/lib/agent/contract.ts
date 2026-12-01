import { z } from "zod";
import { counterResponseSchema, counterResponseShape } from "../counters/contract";
import { blindPickResponseSchema, blindPickResponseShape } from "../blind-picks/contract";

export const agentResponseSchema = z.discriminatedUnion("type", [
  counterResponseSchema,
  blindPickResponseSchema,
]);

// Keep an object at the JSON Schema root; the model selects the response type.
const outputShape = counterResponseShape.extend({
  type: z.enum(["counter_recommendations", "blind_pick_recommendations"]),
  recommendations: z.array(z.union([
    counterResponseShape.shape.recommendations.element,
    blindPickResponseShape.shape.recommendations.element,
  ])).max(2),
});

export const agentOutputSchema = z.toJSONSchema(outputShape);
