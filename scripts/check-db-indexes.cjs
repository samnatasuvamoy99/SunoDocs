require('./register-ts.cjs');
const { prisma } = require('../src/lib/db/prisma.ts');
(async () => {
  console.log(await prisma.$queryRaw`SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename IN ('Session', 'DocumentChunk', 'DocumentVisualElement') ORDER BY tablename, indexname`);
})().finally(() => prisma.$disconnect());
