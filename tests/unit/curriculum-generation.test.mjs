import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { parseCurriculum, generateCurriculum, boundedCurriculumEvidence } = require("../../src/lib/adaptive/curriculum-generation.ts");
const fixture = () => ({ modules: [{ name: "Basics", objectives: ["Understand fundamentals"] }], concepts: ["arrays", "lists", "stacks"].map(key => ({
  key, name: key, module: "Basics", description: "A basic structure for organizing data.", objectives: ["Explain the structure"], assessmentObjectives: ["Recognize its uses"],
  difficulty: "EASY", estimatedMinutes: 15, aliases: { en: [], bn: [], hi: [] }, prerequisites: [], related: [], sourceKeys: [],
})) });
const input = { messages: [{ role: "system", content: "Create a valid curriculum" }], sources: [], documentMode: false };
test("curriculum accepts complete JSON inside fences or a prose wrapper", () => {
  assert.equal(parseCurriculum('Here is the curriculum:\n```json\n'+JSON.stringify(fixture())+'\n```', [], false).concepts.length, 3);
  assert.throws(() => parseCurriculum('{"modules": [', [], false), /incomplete or invalid JSON/);
});
test("incomplete JSON is regenerated once with compact validation guidance", async () => {
  let calls = 0;
  const result = await generateCurriculum(input, async messages => {
    calls++;
    if (calls === 1) return { content: '{"modules": [', model: 'fixture' };
    assert.match(messages.at(-1).content, /3-6 concepts/);
    return { content: JSON.stringify(fixture()), model: 'fixture' };
  });
  assert.equal(calls, 2); assert.equal(result.curriculum.concepts.length, 3);
});
test("invalid schema is retried but graph and source checks remain strict", async () => {
  let calls = 0;
  await assert.rejects(generateCurriculum(input, async () => { calls++; const data=fixture(); data.concepts[0].sourceKeys=['invented']; return {content:JSON.stringify(data),model:'fixture'}; }), e => e.code==='INVALID_CURRICULUM_SOURCES');
  assert.equal(calls, 2);
  const cycle=fixture(); cycle.concepts[0].prerequisites=['lists']; cycle.concepts[1].prerequisites=['arrays'];
  assert.throws(()=>parseCurriculum(JSON.stringify(cycle),[],false), /validation/);
});
test("valid curricula do not cause redundant AI requests", async () => {
  let calls = 0;
  await generateCurriculum(input, async (_messages, validate) => { calls++; const content=JSON.stringify(fixture()); validate(content); return {content,model:'fixture'}; });
  assert.equal(calls,1);
});
test("document curricula cannot fall back to invented or AI-only provenance", () => {
  assert.throws(()=>parseCurriculum(JSON.stringify(fixture()),[],true),e=>e.code==='INVALID_CURRICULUM_SOURCES');
});
test("bounded context retains complete evidence JSON and source keys", () => {
  const sources=Array.from({length:100},(_,i)=>({key:`chunk:${i}`,type:'DOCUMENT',title:'Fixture',excerpt:'x'.repeat(1200),documentId:'doc',chunkId:String(i),pageNumber:i+1}));
  const selected=boundedCurriculumEvidence(sources,5000);
  assert.ok(selected.length>0 && selected.length<sources.length);
  const serialized=JSON.stringify(selected);
  assert.ok(serialized.length<=5000); assert.equal(JSON.parse(serialized).at(-1).key,selected.at(-1).key);
});
test("validation failure rotates from primary provider to fallback without paid calls", async t => {
  const keys=['SARVAM_API_KEY','GEMINI_API_KEY']; const saved=keys.map(key=>process.env[key]);
  keys.forEach(key=>{process.env[key]='fixture-key';});
  let calls=0;
  t.mock.method(globalThis,'fetch',async url=>{
    calls++;
    return String(url).includes('sarvam') ? Response.json({model:'fixture',choices:[{message:{content:'invalid'}}]}) : Response.json({candidates:[{content:{parts:[{text:'valid'}]}}]});
  });
  try {
    const { synthesizeWithFallback }=require('../../src/lib/research/providers.ts');
    const result=await synthesizeWithFallback({messages:input.messages,timeoutMs:5000,validate:content=>{if(content!=='valid')throw new Error('invalid structure');}});
    assert.equal(result.provider,'gemini'); assert.equal(calls,2);
  } finally {keys.forEach((key,i)=>{if(saved[i]===undefined)delete process.env[key];else process.env[key]=saved[i];});}
});
test("bounded evidence includes multiple selected PDFs rather than filling context with the first", () => {
  const sources=['one','two','three'].flatMap(documentId=>Array.from({length:10},(_,i)=>({key:`${documentId}:${i}`,type:'DOCUMENT',documentId,title:'Fixture',excerpt:'x'.repeat(500)})));
  assert.deepEqual([...new Set(boundedCurriculumEvidence(sources,2500).map(s=>s.documentId))],['one','two','three']);
});
