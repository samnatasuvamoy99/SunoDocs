import { curriculumSchema, validateSourceKeys, type VerifiedLearningSource } from "./schemas";
import { AppError } from "@/lib/errors/app-error";
import type { SarvamChatMessage } from "@/lib/sarvam/types";

export function parseCurriculum(raw: string, sources: VerifiedLearningSource[], documentMode: boolean) {
  const clean = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  let value: unknown;
  try { value = JSON.parse(clean); }
  catch {
    // Accept prose/fences around one complete JSON object, never reconstruct truncated JSON.
    try { value = JSON.parse(clean.slice(clean.indexOf("{"), clean.lastIndexOf("}") + 1)); }
    catch { throw new AppError("INVALID_CURRICULUM", "The AI response was incomplete or invalid JSON.", 502); }
  }
  const result = curriculumSchema.safeParse(value);
  if (!result.success) throw new AppError("INVALID_CURRICULUM", "The generated curriculum failed validation.", 502,
    result.error.issues.slice(0, 8).map(issue => `${issue.path.join(".")}: ${issue.message}`));
  try { validateSourceKeys(result.data, sources, documentMode); }
  catch { throw new AppError("INVALID_CURRICULUM_SOURCES", "The generated curriculum cited unsupported evidence.", 502); }
  return result.data;
}

/** Keep every evidence object intact instead of slicing serialized JSON mid-field. */
export function boundedCurriculumEvidence(sources: VerifiedLearningSource[], budget = 36000) {
  const selected: VerifiedLearningSource[] = [];
  let size = 2;
  const groups = new Map<string, VerifiedLearningSource[]>();
  for (const source of sources) {
    const key = source.documentId ?? "web";
    groups.set(key, [...(groups.get(key) ?? []), source]);
  }
  const ordered: VerifiedLearningSource[] = [];
  const lists = [...groups.values()];
  for (let row = 0; row < Math.max(0, ...lists.map(list => list.length)); row++) {
    for (const list of lists) if (list[row]) ordered.push(list[row]);
  }
  for (const source of ordered) {
    const next = JSON.stringify(source).length + 1;
    if (size + next > budget) continue;
    selected.push(source); size += next;
  }
  return selected;
}

export async function generateCurriculum<T extends { content: string; model: string }>(input: {
  messages: SarvamChatMessage[]; sources: VerifiedLearningSource[]; documentMode: boolean;
}, generate: (messages: SarvamChatMessage[], validate: (content: string) => void) => Promise<T>) {
  let feedback = "";
  const started = Date.now();
  for (let attempt = 0; attempt < 2; attempt++) {
    const messages = feedback ? [...input.messages, { role: "system" as const, content: feedback }] : input.messages;
    try {
      const completion = await generate(messages, raw => { parseCurriculum(raw, input.sources, input.documentMode); });
      return { completion, curriculum: parseCurriculum(completion.content, input.sources, input.documentMode) };
    } catch (error) {
      if (!(error instanceof AppError) || !["INVALID_CURRICULUM", "INVALID_CURRICULUM_SOURCES"].includes(error.code)) throw error;
      console.warn("[CURRICULUM_VALIDATION]", { attempt: attempt + 1, code: error.code });
      if (attempt === 1 || Date.now() - started > 45000) throw new AppError(error.code,
        "The AI could not produce a valid curriculum. Your learning progress was preserved. Please retry shortly.", 502);
      feedback = `Regenerate a complete, compact JSON object with 3-6 concepts and 1-3 modules. Include every required field. Use lowercase slug keys, exact module names, EASY/MEDIUM/HARD difficulty, integer estimatedMinutes (5-120), and aliases {en:[],bn:[],hi:[]}. Keep descriptions under 250 characters and objectives to 1-2 entries. Prerequisites and related links must reference supplied concept keys and prerequisites must be acyclic. Source keys must come only from the supplied evidence. No invented sources. Validation feedback: ${Array.isArray(error.details) ? error.details.join("; ") : error.code}.`;
    }
  }
  throw new AppError("INVALID_CURRICULUM", "Curriculum generation failed.", 502);
}
