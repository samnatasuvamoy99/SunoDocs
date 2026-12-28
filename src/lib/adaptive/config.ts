import { z } from "zod";
import { DEFAULT_BKT, MASTERY_POLICY } from "./core";
const p = z.number().min(0).max(1);
export function learningModelConfig() {
  const bkt = z.object({ initial: p, learn: p, guess: p, slip: p }).parse(
    process.env.ADAPTIVE_BKT_PARAMETERS ? JSON.parse(process.env.ADAPTIVE_BKT_PARAMETERS) : DEFAULT_BKT);
  const thresholds = z.object({ minimumEvidence: z.number().int().min(3).max(100), developing: p, proficient: p, mastered: p })
    .refine(v => v.developing < v.proficient && v.proficient < v.mastered, "Mastery thresholds must increase")
    .parse(process.env.ADAPTIVE_MASTERY_THRESHOLDS ? JSON.parse(process.env.ADAPTIVE_MASTERY_THRESHOLDS) : MASTERY_POLICY);
  return { bkt, thresholds, modelVersion: `bkt-v1:${bkt.initial},${bkt.learn},${bkt.guess},${bkt.slip}` };
}
