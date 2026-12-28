/** Pure algorithms: no database, network, provider, or wall-clock dependencies. */
export const MODEL_VERSION = "bkt-v1";
export const DEFAULT_BKT = { initial: 0.2, learn: 0.08, guess: 0.25, slip: 0.1 };
export const MASTERY_POLICY = { minimumEvidence: 3, developing: 0.4, proficient: 0.75, mastered: 0.9 };
export type BktParameters = typeof DEFAULT_BKT;
export function probability(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error("Invalid probability");
  return value;
}
export function updateBkt(prior: number, correct: boolean, opportunity = false, params = DEFAULT_BKT): number {
  probability(prior);
  Object.values(params).forEach(probability);
  const known = prior * (correct ? 1 - params.slip : params.slip);
  const unknown = (1 - prior) * (correct ? params.guess : 1 - params.guess);
  // Impossible observations at degenerate boundaries provide no information.
  const posterior = known + unknown === 0 ? prior : known / (known + unknown);
  return Math.max(0, Math.min(1, posterior + (1 - posterior) * (opportunity ? params.learn : 0)));
}
export function masteryCategory(attempts: number, value: number, policy = MASTERY_POLICY): string {
  if (attempts === 0) return "Not Assessed";
  if (attempts < policy.minimumEvidence) return "Insufficient Evidence";
  if (value < policy.developing) return "Needs Practice";
  if (value < policy.proficient) return "Developing";
  return value < policy.mastered ? "Proficient" : "Estimated Mastery";
}
export function adaptiveDifficulty(attempts: number, value: number, level: string, prerequisiteReady: boolean,
  recent: boolean[] = [], policy = MASTERY_POLICY): "EASY" | "MEDIUM" | "HARD" {
  if (!prerequisiteReady) return "EASY";
  if (attempts < policy.minimumEvidence) return level === "ADVANCED" ? "MEDIUM" : "EASY";
  // Hysteresis: do not raise to hard after an isolated successful answer.
  if (value >= policy.proficient && recent.slice(-3).length === 3 && recent.slice(-3).every(Boolean)) return "HARD";
  return value < policy.developing ? "EASY" : "MEDIUM";
}
export function canonicalName(name: string): string {
  return name.normalize("NFKC").trim().toLocaleLowerCase("en").replace(/\s+/g, " ");
}
export function assertAcyclic(nodes: string[], edges: Array<{ from: string; to: string }>): void {
  const names = new Set(nodes);
  if (names.size !== nodes.length) throw new Error("Duplicate concepts");
  const active = new Set<string>(), done = new Set<string>();
  const visit = (node: string) => {
    if (active.has(node)) throw new Error("Prerequisite cycle");
    if (done.has(node)) return;
    active.add(node);
    for (const edge of edges.filter(e => e.from === node)) {
      if (!names.has(edge.to)) throw new Error("Unknown prerequisite");
      visit(edge.to);
    }
    active.delete(node); done.add(node);
  };
  nodes.forEach(visit);
}
export interface PlanningConcept {
  id: string; name: string; minutes: number; probability: number | null;
  attempts: number; correct: number; prerequisites: string[]; dueCards: number;
  lastAssessedAt: Date | null; href: string;
}
export function rankRecommendations(concepts: PlanningConcept[], now: Date, examDate: Date | null, policy = MASTERY_POLICY) {
  return concepts.map(c => {
    const blockers = c.prerequisites.filter(id => {
      const p = concepts.find(v => v.id === id);
      return !p || p.attempts < policy.minimumEvidence || (p.probability ?? 0) < policy.developing;
    });
    const dependents = concepts.filter(v => v.prerequisites.includes(c.id)).length;
    const stale = c.lastAssessedAt ? now.getTime() - c.lastAssessedAt.getTime() > 14 * 86400000 : false;
    const deadline = examDate ? Math.max(0, Math.min(1, 1 - (examDate.getTime() - now.getTime()) / (30 * 86400000))) : 0;
    const gap = c.attempts ? 1 - (c.probability ?? 0) : 0.5;
    const factors = { gap, dependents, dueCards: c.dueCards, stale, deadline, blockers: blockers.length, attempts: c.attempts, correct: c.correct };
    const score = gap * 40 + Math.min(dependents, 5) * 5 + Math.min(c.dueCards, 10) * 8 + Number(stale) * 15 + deadline * 10 - blockers.length * 100;
    const activity = c.dueCards ? "FLASHCARDS" : c.attempts === 0 ? "LEARN" : gap > 0.6 ? "REVISION" : "QUIZ";
    const reason = c.dueCards ? `${c.dueCards} linked flashcards are due.`
      : c.attempts === 0 ? `Not assessed. Learn ${c.name} before testing your knowledge.`
      : `${c.correct} of ${c.attempts} assessed answers were correct.${dependents ? ` This supports ${dependents} dependent concepts.` : ""}${stale ? " Evidence is over 14 days old; reassess." : ""}`;
    return { conceptId: c.id, name: c.name, activity, score, factors, reason, minutes: Math.max(5, Math.min(25, c.minutes)), href: c.href, blocked: blockers.length > 0 };
  }).sort((a, b) => b.score - a.score || a.conceptId.localeCompare(b.conceptId));
}
export function buildDailyPlan(recommendations: ReturnType<typeof rankRecommendations>, budget: number) {
  if (!Number.isInteger(budget) || budget < 5 || budget > 480) throw new Error("Invalid study budget");
  let remaining = budget;
  const selected: typeof recommendations = [];
  // Reserve up to a third for due recall/revision, then use ranked learning tasks.
  const revision = recommendations.filter(r => r.activity === "FLASHCARDS" || r.activity === "REVISION");
  const ordered = [...revision.slice(0, 1), ...recommendations.filter(r => !revision.slice(0, 1).includes(r))];
  for (const r of ordered) {
    if (r.blocked || remaining < 5) continue;
    const minutes = Math.min(r.minutes, remaining, selected.length === 0 && revision.includes(r) ? Math.max(5, Math.floor(budget / 3)) : remaining);
    selected.push({ ...r, minutes }); remaining -= minutes;
  }
  return selected;
}
/** Partial subjective credit is retained as evidence but never forced into binary BKT. */
export function binaryExamObservation(marks: number, maximum: number, objective: boolean): boolean | null {
  if (!Number.isFinite(marks) || !Number.isFinite(maximum) || maximum <= 0) throw new Error("Invalid marks");
  if (objective) return marks >= maximum;
  if (marks === maximum) return true;
  if (marks <= 0) return false;
  return null;
}
export function aggregateMastery(rows: Array<{ probability: number | null; attempts: number }>, policy = MASTERY_POLICY) {
  const assessed = rows.filter(r => r.attempts >= policy.minimumEvidence && r.probability !== null);
  return { estimate: assessed.length ? assessed.reduce((s, r) => s + r.probability!, 0) / assessed.length : null,
    assessed: assessed.length, total: rows.length, method: `Equal-weight mean of concepts with at least ${policy.minimumEvidence} assessments; coverage shown separately. Unassessed concepts are unknown, not zero.` };
}
