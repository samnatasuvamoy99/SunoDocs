// Explicit operational verification: uses real paid AI services with an original
// generated PDF and a disposable account. Not part of automated test suites.
require('./register-ts.cjs');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { request } = require('@playwright/test');
const { prisma } = require('../src/lib/db/prisma.ts');
const { documentService } = require('../src/services/document.service.ts');
const { processNextVisualPage } = require('../src/services/visual.service.ts');
const origin = process.env.VERIFICATION_ORIGIN || 'https://sunodocs.suvamoy.online';
const report = { origin, startedAt: new Date().toISOString(), checks: [] };
let userId, docId, client;
async function check(name, work) {
  try { const detail = await work(); report.checks.push({ name, passed: true, detail }); console.log('[LIVE_VERIFY]', name, 'passed'); return detail; }
  catch (error) { report.checks.push({ name, passed: false, error: error.message }); console.log('[LIVE_VERIFY]', name, 'FAILED:', error.message); return null; }
}
async function api(path, data) {
  const response = data ? await client.post(origin + path, { data, timeout: 180000 }) : await client.get(origin + path, { timeout: 180000 });
  const result = await response.json();
  if (!response.ok() || !result.success) throw new Error(result.error?.message || `HTTP ${response.status()}`);
  return result.data;
}
async function makePdf() {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
  const titles = ['Original educational verification fixture', 'Circuit diagram', 'Temperature table', 'Temperature graph', 'Ohm law equation', 'Experimental flowchart'];
  const lines = [
    ['This original six-page fixture tests document learning.', 'A circuit, temperature measurements, equation and flowchart follow.'],
    ['Figure 1. Battery: 12 V. Resistor: 6 ohm.', 'The switch is OPEN. The circuit path is broken. Current is 0 A.'],
    ['Table 1. Time (seconds) and temperature (Celsius).', 'Time (s)       Temperature (C)', '0                 20', '10                30', '20                40', '30                50', '40                60', '50                60', '60                60'],
    ['Graph 1. Temperature rises from 20 C at 0 s to 60 C at 40 s.', 'It remains stable at 60 C from 40 to 60 seconds.'],
    ['Equation: V = I * R; for R > 0, I = V / R.', 'With the switch CLOSED, 12 V / 6 ohm = 2 A.', 'With the switch OPEN as on page 2, current remains 0 A.'],
    ['Flowchart: Start -> Measure temperature -> Record reading -> Wait 10 seconds -> Repeat -> Stop.'],
  ];
  for (let i = 0; i < 6; i++) {
    const page = pdf.addPage([595, 842]);
    page.drawText(titles[i], { x: 40, y: 780, size: 20, font });
    (i === 2 ? lines[i].slice(0,1) : lines[i]).forEach((text, n) => page.drawText(text, { x: 40, y: 730 - n * 28, size: 12, font }));
    if (i === 2) {
      const values=[20,30,40,50,60,60,60];
      for(let row=0;row<=8;row++) page.drawLine({start:{x:100,y:650-row*32},end:{x:460,y:650-row*32},thickness:1});
      for(const x of [100,280,460]) page.drawLine({start:{x,y:394},end:{x,y:650},thickness:1});
      page.drawText('Time (s)',{x:115,y:628,size:13,font}); page.drawText('Temperature (C)',{x:295,y:628,size:13,font});
      values.forEach((v,row)=>{page.drawText(String(row*10),{x:115,y:596-row*32,size:13,font});page.drawText(String(v),{x:295,y:596-row*32,size:13,font});});
    }
    if (i === 1) {
      const line = (x1,y1,x2,y2) => page.drawLine({ start: { x:x1,y:y1 }, end: { x:x2,y:y2 }, thickness:2 });
      line(100,500,100,600); line(100,600,240,600); line(240,600,270,625); line(290,600,450,600); line(450,600,450,500); line(450,500,100,500);
      page.drawRectangle({ x:330,y:590,width:70,height:20,borderWidth:2,color:rgb(1,1,1) });
      page.drawText('6 ohm', { x:340,y:565,size:14,font }); page.drawText('12 V', { x:55,y:545,size:14,font }); page.drawText('OPEN', { x:235,y:650,size:14,font });
    }
    if (i === 3) {
      const values=[20,30,40,50,60,60,60];
      for(let j=1;j<values.length;j++) page.drawLine({ start:{x:90+(j-1)*60,y:400+values[j-1]*3}, end:{x:90+j*60,y:400+values[j]*3}, thickness:3,color:rgb(0.15,0.3,0.8) });
      page.drawText('0      10      20      30      40      50      60 seconds', {x:80,y:370,size:12,font});
    }
    page.drawText(`Page ${i+1}`, { x:270,y:35,size:12,font });
  }
  const bytes = Buffer.from(await pdf.save()); fs.writeFileSync('artifacts/live-learning-fixture.pdf', bytes); return bytes;
}
(async () => {
  client = await request.newContext();
  try {
    const ready = await client.get(origin + '/api/adaptive-learning/overview');
    if (ready.status() !== 401) throw new Error(`Deployment is not ready: adaptive API HTTP ${ready.status()}`);
    const registration = await api('/api/auth/register', { name:'Live verification fixture', email:`live_${randomUUID()}@example.invalid`, password:randomUUID()+'Aa1!', preferredLanguage:'en-IN' });
    userId=registration.user.id;
    await check('deployed authenticated overview', async () => { const view=await api('/api/adaptive-learning/overview'); if(view.mastery.estimate!==null) throw new Error('Cold start should be unassessed'); return { coldStart:'Not Assessed' }; });
    const bytes=await makePdf();
    const upload=await client.post(origin+'/api/documents/upload', { multipart:{ title:'Original live-verification physics fixture', language:'en-IN', file:{ name:'live-learning-fixture.pdf', mimeType:'application/pdf', buffer:bytes } }, timeout:180000 });
    const payload=await upload.json(); if(!upload.ok() || !payload.success) throw new Error(payload.error?.message || 'PDF upload failed');
    docId=payload.data.id;
    await check('real PDF extraction and indexing', async () => {
      for(let i=0;i<30;i++) {
        const state=await documentService.pollAndSyncStatus(docId,userId);
        if(state.status==='FAILED') throw new Error(state.processingError || 'Extraction failed');
        if(state.status==='COMPLETED') { const pages=await prisma.documentPage.count({where:{documentId:docId}}); if(pages!==6) throw new Error(`Expected 6 pages, got ${pages}`); return {pages,chunks:await prisma.documentChunk.count({where:{documentId:docId}})}; }
        await new Promise(resolve=>setTimeout(resolve,3000));
      }
      throw new Error('Extraction did not finish within verification window');
    });
    await check('real Gemini visual processing', async () => { for(let i=0;i<6;i++) { await processNextVisualPage(docId,userId); if(await prisma.documentPage.count({where:{documentId:docId,pageNumber:{in:[2,3]},visualStatus:'COMPLETED'}})===2) break; } const count=await prisma.documentVisualElement.count({where:{documentId:docId}}); if(!count) throw new Error('No visual evidence extracted'); return {visualElements:count,pages:await prisma.documentPage.findMany({where:{documentId:docId},select:{pageNumber:true,visualStatus:true,visualError:true}}),elements:await prisma.documentVisualElement.findMany({where:{documentId:docId},select:{pageNumber:true,type:true,modelUsed:true,processingMetadata:true}})}; });
    for (const [question,page,expected] of [['What is the temperature at 30 seconds in the table on page 3?',3,/50/],['Explain the open switch circuit on page 2. What current flows?',2,/(0\s*A|zero|no\s+(?:steady\s+)?current)/i]]) await check('grounded answer page '+page,async()=>{
      const answer=await api('/api/chat',{documentId:docId,question,language:'en-IN'});
      if(!answer.sources.some(s=>s.documentId===docId && s.pageNumber===page) || !expected.test(answer.message.content)) throw new Error('Expected answer or page citation missing: '+JSON.stringify({answer:answer.message.content,sources:answer.sources}));
      if(page===2 && !answer.sources.some(s=>s.visualElementId && s.boundingBox)) throw new Error('Circuit answer did not include visual-card metadata');
      return {answer:answer.message.content,citedPages:answer.sources.map(s=>s.pageNumber),visualCards:answer.sources.filter(s=>s.visualElementId && s.boundingBox).length};
    });
    if (!process.argv.includes('--pdf-only')) await check('live document curriculum and diagnostic generation', async()=>{
      const subject=await api('/api/adaptive-learning/onboarding',{subject:'Verification Physics',mode:'DOCUMENT',documentIds:[docId],goals:'Understand circuits, Ohm law and temperature measurements',dailyMinutes:30,language:'en-IN'});
      const quiz=await api('/api/adaptive-learning/diagnostic',{subjectId:subject.id});
      return {subjectId:subject.id,quizId:quiz.id};
    });
    if (!process.argv.includes('--pdf-only')) await check('live subject learning without PDF', async()=>{ const subject=await api('/api/adaptive-learning/onboarding',{subject:'Verification Basic Algebra',mode:'SUBJECT',goals:'Understand linear equations and algebra foundations',dailyMinutes:30,language:'en-IN'}); return {subjectId:subject.id}; });
  } catch(error) { report.checks.push({name:'verification flow',passed:false,error:error.message}); console.error('[LIVE_VERIFY]',error.message); }
  finally {
    if(docId && userId) await documentService.deleteDocument(docId,userId).catch(()=>console.error('Test PDF cleanup needs retry'));
    if(userId) await prisma.user.delete({where:{id:userId}}).catch(()=>console.error('Test account cleanup needs retry'));
    report.finishedAt=new Date().toISOString(); fs.writeFileSync('artifacts/live-learning-verification.json',JSON.stringify(report,null,2));
    await client.dispose(); await prisma.$disconnect();
    if(report.checks.some(c=>!c.passed)) process.exitCode=1;
  }
})();
