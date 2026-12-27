require('./register-ts.cjs');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { PDFDocument, rgb } = require('pdf-lib');
const { prisma } = require('../src/lib/db/prisma.ts');
const { auth } = require('../src/lib/auth/auth.ts');
const { documentService } = require('../src/services/document.service.ts');
const { runVisualWorkerBatch } = require('../src/services/visual-worker.service.ts');
const { chatService } = require('../src/services/chat.service.ts');

const statePath = '.visual-smoke.json';
(async () => {
  if (process.argv.includes('--cleanup')) {
    const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    await documentService.deleteDocument(state.documentId, state.userId);
    await prisma.user.delete({ where: { id: state.userId } });
    await prisma.user.deleteMany({ where: { id: { startsWith: 'visual_test_' }, email: { endsWith: '@example.invalid' }, name: { in: ['Visual integration fixture', 'Other fixture'] } } });
    fs.unlinkSync(statePath);
    console.log('Removed dedicated smoke-test user, document, and private assets.');
    return;
  }
  const suffix = randomUUID();
  const email = `visual-smoke-${suffix}@example.invalid`;
  const password = randomUUID() + 'Aa1!';
  const signup = await auth.api.signUpEmail({ body: { name: 'Visual smoke fixture', email, password } });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 500]);
  page.drawText('Figure 1: Series electrical circuit', { x: 60, y: 450, size: 20 });
  page.drawText('A battery powers a resistor through a closed switch.', { x: 60, y: 420, size: 13 });
  const line = (x1, y1, x2, y2) => page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 2, color: rgb(0, 0, 0) });
  line(100, 150, 100, 230); line(100, 270, 100, 350); line(100, 350, 250, 350);
  page.drawRectangle({ x: 250, y: 335, width: 100, height: 30, borderWidth: 2, borderColor: rgb(0, 0, 0), color: rgb(1, 1, 1) });
  line(350, 350, 480, 350); line(480, 350, 480, 150); line(480, 150, 100, 150);
  line(70, 270, 130, 270); line(85, 230, 115, 230);
  page.drawText('Battery 9 V', { x: 25, y: 290, size: 12 });
  page.drawText('Resistor 100 ohm', { x: 245, y: 380, size: 12 });
  page.drawText('Closed switch', { x: 250, y: 120, size: 12 });
  const bytes = await pdf.save();
  fs.mkdirSync('artifacts', { recursive: true });
  fs.writeFileSync('artifacts/visual-smoke.pdf', bytes);
  const doc = await documentService.uploadAndQueue({ userId: signup.user.id, fileBytes: bytes, originalFilename: 'visual-smoke.pdf', mimeType: 'application/pdf', title: 'Multimodal live smoke circuit', language: 'en-IN' });
  fs.writeFileSync(statePath, JSON.stringify({ userId: signup.user.id, documentId: doc.id, email, password }));
  console.log('Uploaded generated circuit PDF through real Document AI and private storage:', doc.id);
  for (let attempt = 0; attempt < 30; attempt++) {
    const status = await documentService.pollAndSyncStatus(doc.id, signup.user.id);
    console.log('Extraction:', status.status);
    if (status.status === 'FAILED') throw new Error(status.processingError);
    if (status.status === 'COMPLETED') break;
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  // Invoke the same worker path, scoped to this fixture so no other document is touched.
  process.env.VISUAL_WORKER_DOCUMENT_ID = doc.id;
  console.log('Worker:', await runVisualWorkerBatch());
  const visuals = await prisma.documentVisualElement.findMany({ where: { documentId: doc.id } });
  if (!visuals.length) {
    const pages = await prisma.documentPage.findMany({ where: { documentId: doc.id }, select: { visualStatus: true, visualError: true } });
    throw new Error('No visual evidence: ' + JSON.stringify(pages));
  }
  const answer = await chatService.askDocument({ userId: signup.user.id, documentId: doc.id, question: 'Explain the circuit diagram on page 1, including the battery and resistor values.', language: 'en-IN' });
  if (!answer.sources.some(source => source.visualElementId)) throw new Error('Answer did not cite visual evidence.');
  const persisted = await prisma.message.findUnique({ where: { id: answer.message.id } });
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  fs.writeFileSync(statePath, JSON.stringify({ ...state, conversationId: answer.conversationId }));
  fs.writeFileSync('artifacts/visual-smoke-result.json', JSON.stringify({ visualCount: visuals.length, sources: answer.sources, answer: persisted.content }, null, 2));
  console.log('Live extraction, worker persistence, retrieval and verified visual answer passed.');
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
