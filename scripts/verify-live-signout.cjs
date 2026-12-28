// Operational check with a disposable account; no AI/provider calls.
require('./register-ts.cjs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { prisma } = require('../src/lib/db/prisma.ts');
const origin = 'https://sunodocs.suvamoy.online';
let browser, userId;
(async () => {
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const email = `logout_${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa1!';
    const signup = await context.request.post(origin + '/api/auth/register', { headers: { origin }, data: { name: 'Sign-out verification', email, password } });
    const registered = await signup.json(); assert.equal(signup.status(), 201, JSON.stringify(registered));
    userId = registered.data.user.id;
    const blocked = await context.request.post(origin + '/api/auth/sign-out', { headers: { origin: 'https://untrusted.example' } });
    assert.equal(blocked.status(), 403);
    assert.equal((await context.request.get(origin + '/api/user/me')).status(), 200);
    const page = await context.newPage();
    await page.goto(origin + '/dashboard/adaptive-learning');
    await page.getByRole('button', { name: 'Sign out', exact: true }).first().click();
    await page.waitForURL('**/login', { timeout: 60000 });
    assert.equal((await context.request.get(origin + '/api/user/me')).status(), 401);
    assert.equal(await prisma.session.count({ where: { userId } }), 0);
    console.log('PASS: browser sign-out redirects to login and revokes the database session; foreign origins remain rejected.');
    const login = await context.request.post(origin + '/api/auth/login', { headers: { origin }, data: { email, password } });
    assert.equal(login.status(), 200);
    const blockedAlias = await context.request.post(origin + '/api/auth/logout', { headers: { origin: 'https://untrusted.example' } });
    assert.equal(blockedAlias.status(), 403);
    assert.equal((await context.request.get(origin + '/api/user/me')).status(), 200);
    const logout = await context.request.post(origin + '/api/auth/logout', { headers: { origin } });
    assert.equal(logout.status(), 200);
    assert.equal((await context.request.get(origin + '/api/user/me')).status(), 401);
    assert.equal(await prisma.session.count({ where: { userId } }), 0);
    console.log('PASS: logout alias preserves origin protection and clears the authenticated session.');
  } finally {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await browser?.close(); await prisma.$disconnect();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
