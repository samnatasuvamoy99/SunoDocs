import { z } from "zod";
import { visualElementSchema } from "./core";
import { visualEvidenceSchema } from "./evidence";

/** Convert our Zod schema to the subset accepted by Gemini generateContent. */
function toGeminiSchema(input: unknown): Record<string, unknown> {
  const schema = input as Record<string, unknown>;
  if (Array.isArray(schema.anyOf)) {
    const alternatives = schema.anyOf as Array<Record<string, unknown>>;
    const nonNull = alternatives.filter(item => item.type !== "null");
    if (nonNull.length === 1 && alternatives.length === 2) return { ...toGeminiSchema(nonNull[0]), nullable: true };
  }
  const result: Record<string, unknown> = {};
  // Nested array bounds multiply the decoder grammar's state count. Enforce
  // sizes/ranges in Zod after generation, not in the provider grammar.
  for (const key of ["type", "enum", "description", "required"]) {
    if (schema[key] !== undefined) result[key] = key === "type" && typeof schema[key] === "string" ? schema[key].toUpperCase() : schema[key];
  }
  if (schema.properties) result.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, toGeminiSchema(value)]));
  if (schema.items) result.items = toGeminiSchema(schema.items);
  return result;
}

export const visualProviderSchema = toGeminiSchema(z.toJSONSchema(
  z.object({ elements: z.array(visualElementSchema.extend({ evidence: visualEvidenceSchema })).max(12) }),
));
