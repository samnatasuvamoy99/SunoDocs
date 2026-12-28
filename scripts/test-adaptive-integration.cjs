// Run migrations and integration fixtures in a fresh, isolated PostgreSQL schema.
// The application schema and its records are never migrated or reset by this runner.
const { PrismaClient } = require('@prisma/client');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const schema = 'adaptive_test_' + randomBytes(8).toString('hex');
const raw = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!raw) throw new Error('Set DIRECT_URL or DATABASE_URL for isolated integration tests.');
const url = new URL(raw);
url.searchParams.set('schema', schema);
const admin = new PrismaClient({ datasourceUrl: raw });
(async () => {
  try {
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    const env = { ...process.env, DATABASE_URL: url.toString(), DIRECT_URL: url.toString(), ADAPTIVE_TEST_SCHEMA: schema };
    // PostgreSQL extensions are database-wide. Qualify the existing vector type
    // in the isolated migration copies instead of moving the live extension.
    const extensions = await admin.$queryRaw`SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='vector'`;
    const extensionSchema = extensions[0]?.nspname || 'public';
    if (!/^[a-zA-Z0-9_]+$/.test(extensionSchema)) throw new Error('Unexpected extension namespace');
    const migrationRoot = path.resolve('artifacts', schema);
    fs.mkdirSync(migrationRoot, { recursive: true });
    fs.copyFileSync('prisma/schema.prisma', path.join(migrationRoot, 'schema.prisma'));
    fs.cpSync('prisma/migrations', path.join(migrationRoot, 'migrations'), { recursive: true });
    for (const name of fs.readdirSync(path.join(migrationRoot, 'migrations'))) {
      const file = path.join(migrationRoot, 'migrations', name, 'migration.sql');
      if (!fs.existsSync(file)) continue;
      const sql = fs.readFileSync(file, 'utf8').replace(/\bvector\(768\)/g, `"${extensionSchema}".vector(768)`).replace(/\bvector_cosine_ops\b/g, `"${extensionSchema}".vector_cosine_ops`);
      fs.writeFileSync(file, sql);
    }
    const cli = path.join(path.dirname(require.resolve('prisma/package.json')), 'build/index.js');
    const migrate = spawnSync(process.execPath, [cli, 'migrate', 'deploy', '--schema', path.join(migrationRoot, 'schema.prisma')], { env, encoding: 'utf8' });
    // Avoid printing connection URLs/credentials in CLI output.
    if (migrate.status !== 0) {
      const output = (migrate.stderr || migrate.stdout || 'Migration failed').replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[database connection]');
      throw new Error(output);
    }
    console.log('Applied all migrations to isolated schema:', schema);
    const args = process.argv.includes('--browser') ? ['scripts/smoke-adaptive.cjs'] : ['--require', './scripts/register-ts.cjs', '--test', 'tests/adaptive/adaptive.test.cjs'];
    const tests = spawnSync(process.execPath, args, { env, stdio: 'inherit' });
    process.exitCode = tests.status ?? 1;
  } finally {
    if (!/^adaptive_test_[a-f0-9]{16}$/.test(schema)) throw new Error('Refusing invalid test-schema cleanup');
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
  }
})().catch(error => { console.error(error.message.replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[database connection]')); process.exitCode = 1; });
