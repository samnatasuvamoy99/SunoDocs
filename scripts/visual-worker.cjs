require('./register-ts.cjs');
const { prisma } = require('../src/lib/db/prisma.ts');
const { runVisualWorkerBatch } = require('../src/services/visual-worker.service.ts');
let stopping = false;
process.on('SIGINT', () => { stopping = true; });
process.on('SIGTERM', () => { stopping = true; });
(async () => {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is required.');
  do {
    try { console.log('[VISUAL_WORKER]', await runVisualWorkerBatch()); }
    catch (error) { console.error('[VISUAL_WORKER_FAILED]', error.message); }
    if (process.argv.includes('--once')) break;
    for (let elapsed = 0; elapsed < 10000 && !stopping; elapsed += 250) await new Promise(resolve => setTimeout(resolve, 250));
  } while (!stopping);
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
