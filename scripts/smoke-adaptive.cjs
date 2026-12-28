require('./register-ts.cjs');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { prisma } = require('../src/lib/db/prisma.ts');
const { adaptiveRepository } = require('../src/repositories/adaptive.repository.ts');
const { onboardingSchema } = require('../src/lib/adaptive/schemas.ts');
const schema = process.env.ADAPTIVE_TEST_SCHEMA;
if (!/^adaptive_test_[a-f0-9]{16}$/.test(schema || '') || new URL(process.env.DATABASE_URL).searchParams.get('schema') !== schema) throw new Error('Browser smoke test requires its isolated test database.');
const port = 12000 + Math.floor(Math.random() * 2000);
const origin = `http://127.0.0.1:${port}`;
const next = path.join(path.dirname(require.resolve('next/package.json')), 'dist/bin/next');
const server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
  windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, APP_URL: origin,
    AUTH_SECRET: randomUUID() + randomUUID(), SARVAM_API_KEY: '', GEMINI_API_KEY: '', TAVILY_API_KEY: '', BRAVE_SEARCH_API_KEY: '', NODE_ENV: 'production' },
});
let browser, output = '';
server.stdout.on('data', d => { output = (output + d).slice(-4000); });
server.stderr.on('data', d => { output = (output + d).slice(-4000); });
(async () => {
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try { const response = await fetch(origin + '/login', { signal: AbortSignal.timeout(2000) }); if (response.ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.ok(ready, 'Smoke-test server did not start');
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/dashboard/adaptive-learning');
    await page.waitForURL('**/login?**');
    const registered = await context.request.post(origin + '/api/auth/register', { headers: { origin }, data: {
      name: 'Adaptive smoke learner', email: `adaptive_${randomUUID()}@example.invalid`, password: randomUUID() + 'Aa1!', preferredLanguage: 'en-IN',
    } });
    const registration = await registered.json();
    assert.equal(registered.status(), 201, JSON.stringify(registration));
    const userId = registration.data.user.id;
    await page.goto(origin + '/dashboard/adaptive-learning');
    await page.getByRole('heading', { name: 'Adaptive Learning', exact: true }).waitFor();
    await page.getByRole('button', { name: /Learn without PDFs/ }).waitFor();
    await page.getByRole('button', { name: /Learn with My PDFs/ }).click();
    await page.getByRole('link', { name: 'Upload a new PDF' }).waitFor();
    console.log('Browser: authentication, empty-state onboarding and both learning modes passed.');
    const concepts = ['Motion', 'Velocity', 'Acceleration'].map((name, i) => ({ key: `concept_${i}`, name, description: `${name} describes an aspect of how the position of an object changes over time.`, module: 'Mechanics', objectives: [`Explain ${name}`], assessmentObjectives: [`Recognize ${name}`], difficulty: 'EASY', estimatedMinutes: 15, aliases: { en: [], bn: [], hi: [] }, prerequisites: i ? ['concept_0'] : [], related: [], sourceKeys: [] }));
    await adaptiveRepository.saveCurriculum(userId, onboardingSchema.parse({ subject: 'Fixture physics', mode: 'SUBJECT', goals: 'Learn mechanics', dailyMinutes: 30 }),
      { modules: [{ name: 'Mechanics', objectives: ['Understand motion'] }], concepts }, [], randomUUID(), 'fixture', 0);
    await page.reload();
    await page.getByRole('heading', { name: 'Concept Knowledge Graph' }).waitFor({ timeout: 60000 });
    await page.getByRole('button', { name: 'Start Diagnostic', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Motion Not Assessed', exact: true }).click();
    await page.getByText('AI-generated explanation', { exact: true }).waitFor();
    assert.ok(await page.getByText('Not Assessed', { exact: true }).count());
    const task = await prisma.studyTask.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' } });
    assert.ok(task, 'A first study task should be scheduled');
    const completed = await context.request.patch(origin + `/api/adaptive-learning/study-tasks/${task.id}`, { data: { status: 'COMPLETED' } });
    assert.equal(completed.status(), 200);
    assert.equal(await prisma.userConceptMastery.count({ where: { userId } }), 0, 'Completing a study task must not invent mastery');
    fs.mkdirSync('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/adaptive-learning-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'artifacts/adaptive-learning-mobile.png', fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, 'Mobile page should not overflow horizontally');
    assert.deepEqual(errors, [], 'No browser runtime errors');
    console.log('Browser: authenticated dashboard, graph/list, source labels, task completion, and mobile layout passed.');
  } catch (error) {
    console.error(String(error.message).replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[database connection]'));
    console.error(output.replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[database connection]'));
    process.exitCode = 1;
  } finally {
    await browser?.close(); server.kill(); await prisma.$disconnect();
  }
})();
