// Runs independently of the Reader/browser. Does not call any AI provider.
require('./register-ts.cjs');
const { prisma } = require('../src/lib/db/prisma.ts');
const { reconcileLearningEvents, drainLearningEvents } = require('../src/services/learning-events.service.ts');
const once = process.argv.includes('--once');
const retryFailures = process.argv.includes('--retry-failed');
let stopped = false;
process.on('SIGINT', () => { stopped = true; });
process.on('SIGTERM', () => { stopped = true; });
(async () => {
  if (retryFailures) await prisma.learningEvent.updateMany({ where: { status: 'FAILED' }, data: { attempts: 0, status: 'PENDING', nextAttemptAt: new Date() } });
  do {
    try {
      const queued = await reconcileLearningEvents(undefined, 100);
      const processed = await drainLearningEvents(undefined, 100);
      console.log(JSON.stringify({ worker: 'adaptive-learning', queued, processed }));
    } catch { console.error('[ADAPTIVE_WORKER] Database operation failed; retrying next cycle.'); if (once) process.exitCode = 1; }
    if (!once && !stopped) await new Promise(resolve => setTimeout(resolve, 5000));
  } while (!once && !stopped);
})().catch(() => { process.exitCode = 1; }).finally(() => prisma.$disconnect());
