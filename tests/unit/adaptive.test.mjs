import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { updateBkt, DEFAULT_BKT, masteryCategory, adaptiveDifficulty, canonicalName, assertAcyclic, rankRecommendations, buildDailyPlan, binaryExamObservation, aggregateMastery } = require("../../src/lib/adaptive/core.ts");
const { curriculumSchema, onboardingSchema, safeEducationalUrl, validateSourceKeys } = require("../../src/lib/adaptive/schemas.ts");
const { publicQuiz } = require("../../src/lib/adaptive/quiz-view.ts");
const now = new Date("2026-12-28T12:00:00Z");
const concept = (id, overrides = {}) => ({ id, name: id, minutes: 20, probability: null, attempts: 0, correct: 0, prerequisites: [], dueCards: 0, lastAssessedAt: null, href: "/learn", ...overrides });
const generated = key => ({ key, name: key, description: `Understand the meaning of ${key}.`, module: "Foundations", objectives: ["Explain"], assessmentObjectives: ["Identify"], difficulty: "EASY", estimatedMinutes: 15, aliases: { en: [], bn: ["ধারণা"], hi: ["अवधारणा"] }, prerequisites: [], related: [], sourceKeys: [] });

test("BKT matches the correct-answer posterior, without unearned learning transition", () => {
  assert.ok(Math.abs(updateBkt(0.2, true) - 0.18 / 0.38) < 1e-12);
});
test("BKT matches the incorrect-answer posterior", () => {
  assert.ok(Math.abs(updateBkt(0.2, false) - 0.02 / 0.62) < 1e-12);
});
test("appropriate learning opportunities apply T after the posterior", () => {
  const p = updateBkt(0.2, true);
  assert.ok(Math.abs(updateBkt(0.2, true, true) - (p + (1 - p) * DEFAULT_BKT.learn)) < 1e-12);
});
test("BKT validates every probability and handles impossible boundary observations", () => {
  for (const value of [-0.01, 1.01, NaN, Infinity]) assert.throws(() => updateBkt(value, true));
  assert.throws(() => updateBkt(0.2, true, false, { ...DEFAULT_BKT, guess: -1 }));
  assert.equal(updateBkt(0, true, false, { initial: 0, learn: 0, guess: 0, slip: 1 }), 0);
  assert.equal(updateBkt(1, false, false, { initial: 1, learn: 0, guess: 1, slip: 0 }), 1);
});
test("BKT remains bounded under long correct and incorrect histories", () => {
  let p = 0.2;
  for (let i = 0; i < 10000; i++) { p = updateBkt(p, i % 4 !== 0, i % 2 === 0); assert.ok(p >= 0 && p <= 1); }
});
test("cold start has no invented mastery or confident classification", () => {
  assert.equal(masteryCategory(0, 0.2), "Not Assessed");
  assert.equal(masteryCategory(2, 0.99), "Insufficient Evidence");
  assert.equal(aggregateMastery([{ attempts: 0, probability: null }]).estimate, null);
});
test("overall mastery reports assessed coverage and unknown concepts separately", () => {
  const result = aggregateMastery([{ attempts: 3, probability: 0.8 }, { attempts: 0, probability: null }, { attempts: 2, probability: 0.2 }]);
  assert.equal(result.estimate, 0.8); assert.equal(result.assessed, 1); assert.equal(result.total, 3);
});
test("mastery categories require enough evidence", () => {
  assert.equal(masteryCategory(4, 0.2), "Needs Practice");
  assert.equal(masteryCategory(4, 0.6), "Developing");
  assert.equal(masteryCategory(4, 0.8), "Proficient");
  assert.equal(masteryCategory(4, 0.95), "Estimated Mastery");
});
test("difficulty avoids isolated-answer jumps and respects prerequisites", () => {
  assert.equal(adaptiveDifficulty(1, 0.9, "BEGINNER", true, [true]), "EASY");
  assert.equal(adaptiveDifficulty(5, 0.9, "ADVANCED", false, [true, true, true]), "EASY");
  assert.equal(adaptiveDifficulty(5, 0.9, "ADVANCED", true, [false, true, true]), "MEDIUM");
  assert.equal(adaptiveDifficulty(5, 0.9, "ADVANCED", true, [true, true, true]), "HARD");
});
test("partial rubric credit remains unbinarized evidence", () => {
  assert.equal(binaryExamObservation(2, 4, false), null);
  assert.equal(binaryExamObservation(4, 4, false), true);
  assert.equal(binaryExamObservation(0, 4, false), false);
  assert.equal(binaryExamObservation(-1, 4, true), false);
  assert.throws(() => binaryExamObservation(1, 0, true));
});
test("graph rejects cycles, duplicate keys, and dangling prerequisites", () => {
  assert.throws(() => assertAcyclic(["a", "b"], [{ from: "a", to: "b" }, { from: "b", to: "a" }]));
  assert.throws(() => assertAcyclic(["a", "a"], []));
  assert.throws(() => assertAcyclic(["a"], [{ from: "a", to: "unknown" }]));
  assert.doesNotThrow(() => assertAcyclic(["a", "b"], [{ from: "b", to: "a" }]));
});
test("curriculum validates multilingual aliases and nondirectional related links", () => {
  const input = { modules: [{ name: "Foundations", objectives: ["Understand"] }], concepts: [generated("alpha"), generated("beta"), generated("gamma")] };
  input.concepts[0].related = ["beta"]; input.concepts[1].related = ["alpha"];
  assert.equal(curriculumSchema.parse(input).concepts[0].aliases.bn[0], "ধারণা");
  input.concepts[2].name = " ALPHA ";
  assert.equal(curriculumSchema.safeParse(input).success, false);
});
test("document onboarding requires PDFs; subject and custom onboarding do not", () => {
  assert.equal(onboardingSchema.safeParse({ subject: "Custom biology", mode: "SUBJECT", goals: "Prepare for exams" }).success, true);
  assert.equal(onboardingSchema.safeParse({ subject: "DBMS", mode: "DOCUMENT", goals: "Learn SQL" }).success, false);
  assert.equal(onboardingSchema.safeParse({ subject: "DBMS", mode: "DOCUMENT", documentIds: ["d"], goals: "Learn SQL" }).success, true);
});
test("source keys prevent fabricated pages and fabricated external URLs", () => {
  const data = { concepts: [generated("alpha")] };
  data.concepts[0].sourceKeys = ["missing"];
  assert.throws(() => validateSourceKeys(data, [], false));
  data.concepts[0].sourceKeys = [];
  assert.throws(() => validateSourceKeys(data, [], true));
  assert.doesNotThrow(() => validateSourceKeys(data, [], false));
  data.concepts[0].sourceKeys = ["chunk:1"];
  assert.doesNotThrow(() => validateSourceKeys(data, [{ key: "chunk:1", type: "DOCUMENT" }], true));
});
test("only retrieved HTTPS educational URLs may become web sources", () => {
  assert.equal(safeEducationalUrl("https://ocw.mit.edu/courses/"), true);
  assert.equal(safeEducationalUrl("https://docs.python.org/3/"), true);
  for (const url of ["javascript:alert(1)", "http://mit.edu", "https://mit.edu.evil.invalid", "https://localhost/", "https://127.0.0.1", "https://user:pass@mit.edu"]) assert.equal(safeEducationalUrl(url), false);
});
test("recommendations rank weak foundational concepts before dependent advanced topics", () => {
  const ranked = rankRecommendations([concept("basic", { attempts: 5, correct: 2, probability: 0.2 }), concept("advanced", { prerequisites: ["basic"] })], now, null);
  assert.equal(ranked[0].conceptId, "basic"); assert.equal(ranked[1].blocked, true);
  assert.match(ranked[0].reason, /2 of 5/); assert.equal(ranked[0].factors.dependents, 1);
});
test("due flashcards receive priority, while recall stays separate from BKT", () => {
  const ranked = rankRecommendations([concept("new"), concept("review", { dueCards: 8 })], now, null);
  assert.equal(ranked[0].activity, "FLASHCARDS"); assert.match(ranked[0].reason, /8 linked flashcards/);
});
test("daily plan respects every valid time budget and reserves revision", () => {
  const ranked = rankRecommendations([concept("new"), concept("review", { dueCards: 2 }), concept("weak", { attempts: 4, correct: 0, probability: 0.1 })], now, null);
  for (let budget = 5; budget <= 480; budget++) {
    const plan = buildDailyPlan(ranked, budget);
    assert.ok(plan.reduce((sum, task) => sum + task.minutes, 0) <= budget);
    assert.equal(plan[0].activity, "FLASHCARDS");
    assert.ok(plan.every(task => task.reason && task.minutes >= 5));
  }
});
test("unassessed prerequisites cannot be skipped by a confident self-report", () => {
  const ranked = rankRecommendations([concept("a"), concept("b", { prerequisites: ["a"] })], now, null);
  assert.equal(buildDailyPlan(ranked, 45).some(task => task.conceptId === "b"), false);
});
test("canonicalization preserves subject-scoped technical distinctions", () => {
  assert.equal(canonicalName("  ACID   Properties "), "acid properties");
  assert.notEqual(canonicalName("Java"), canonicalName("JavaScript"));
});
test("public quiz serialization never discloses answer keys", () => {
  const quiz = publicQuiz({ id: "quiz", questions: [{ prompt: "Which?", correctAnswer: "Secret", explanation: "Secret explanation" }] });
  assert.equal(JSON.stringify(quiz).includes("Secret"), false);
});
