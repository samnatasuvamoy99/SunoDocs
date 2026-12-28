import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("../../scripts/register-ts.cjs");
const { prefersTextAnswer, studyPageScope, finalizeTextStudyAnswer } = require("../../src/lib/rag/text-study.ts");
const chunks=[{id:'page5-rag',documentId:'owned',pageNumber:5,content:'RAG retrieves relevant document passages to ground the answer. Transformers use attention to connect words.'}];
test("important points and explanations do not require visual evidence",()=>{
  for(const q of ['Give me important points','Summarize this page','Explain RAG','Explain the current page']) assert.equal(prefersTextAnswer(q),true);
  for(const q of ['Explain the circuit diagram','Read this graph','What is the current in the circuit?','Compare the table and chart']) assert.equal(prefersTextAnswer(q),false);
});
test("Reader summaries use current page while explicit page numbers and whole-document requests take precedence",()=>{
  assert.deepEqual(studyPageScope('Give me important points',5),[5]);
  assert.deepEqual(studyPageScope('Summarize page 2',5),[2]);
  assert.deepEqual(studyPageScope('Compare diagrams on pages 2 and 3',5),[2,3]);
  assert.deepEqual(studyPageScope('Explain this diagram',5),[5]);
  assert.deepEqual(studyPageScope('Summarize the entire document',5),[]);
  assert.deepEqual(studyPageScope('Explain this chapter',5),[]);
  assert.deepEqual(studyPageScope('Explain RAG',5),[]);
  assert.deepEqual(studyPageScope('Explain RAG',5,true),[5]);
  assert.deepEqual(studyPageScope('Summarize the whole document',5,true),[]);
  assert.deepEqual(studyPageScope('Explain this chapter',5,true),[]);
});
test("irrelevant malformed visual metadata cannot invalidate a grounded text answer",()=>{
  const result=finalizeTextStudyAnswer(JSON.stringify({answer:'RAG uses retrieved passages.',citedChunkIds:['CHUNK:page5-rag'],visualObservations:'invalid',circuitConclusions:null}),chunks,'en-IN');
  assert.match(result.answer,/RAG/); assert.deepEqual(result.citedChunkIds,['page5-rag']);
});
test("invalid model formatting falls back to verified excerpts with real page citations",()=>{
  for(const raw of ['Plain text without citation IDs.','{"answer":',JSON.stringify({answer:'Not enough visual evidence',citedChunkIds:[]})]) {
    const result=finalizeTextStudyAnswer(raw,chunks,'en-IN');
    assert.match(result.answer,/RAG retrieves/); assert.doesNotMatch(result.answer,/visual evidence/);
    assert.deepEqual(result.citedChunkIds,['page5-rag']);
  }
});
test("forged source IDs are excluded and no content is invented for empty pages",()=>{
  const result=finalizeTextStudyAnswer(JSON.stringify({answer:'Unsupported claim',citedChunkIds:['another-user']}),chunks,'en-IN');
  assert.doesNotMatch(result.answer,/Unsupported claim/); assert.deepEqual(result.citedChunkIds,['page5-rag']);
  assert.deepEqual(finalizeTextStudyAnswer('invalid',[],'en-IN').citedChunkIds,[]);
});
