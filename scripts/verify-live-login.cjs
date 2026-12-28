// Real browser regression for expired/pre-deployment cookies and mobile login.
require('./register-ts.cjs');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { prisma } = require('../src/lib/db/prisma.ts');
const origin = 'https://sunodocs.suvamoy.online';
let browser, userId;
(async () => {
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const email = `login_${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa1!';
    const signup = await context.request.post(origin + '/api/auth/register', { headers: { origin }, data: { name: 'Login verification', email, password } });
    const registered = await signup.json(); assert.equal(signup.status(), 201, JSON.stringify(registered));
    userId = registered.data.user.id;
    await context.request.post(origin + '/api/auth/sign-out', { headers: { origin } });
    await context.clearCookies();
    await context.addCookies([
      { name: 'better-auth.session_token', value: 'pre-deployment-expired', url: origin },
      { name: '__Secure-better-auth.session_token', value: 'revoked-session', url: origin, secure: true },
    ]);
    const page = await context.newPage();
    let navigations = 0;
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
    await page.goto(origin + '/dashboard', { timeout: 60000 });
    await page.getByRole('heading', { name: 'Sign in to SunoDocs', exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/login');
    assert.ok(navigations < 6, `Unexpected redirect count: ${navigations}`);
    console.log('PASS: expired and pre-deployment cookies reach the sign-in form without looping.');
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.locator('#login-password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(origin + '/dashboard', { timeout: 60000 });
    await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor({ timeout: 60000 });
    assert.match(await page.getByRole('main').innerText(), /Login/);
    await page.waitForTimeout(1500);
    assert.equal(new URL(page.url()).pathname, '/dashboard');
    assert.equal((await context.request.get(origin + '/api/user/me')).status(), 200);
    fs.mkdirSync('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/login-dashboard-mobile.png', fullPage: true });
    console.log('PASS: mobile login renders the main dashboard and remains authenticated.');
    await page.reload();
    await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor({ timeout: 60000 });
    assert.equal(new URL(page.url()).pathname, '/dashboard');
    console.log('PASS: authenticated dashboard survives a full page reload.');
  } finally {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await browser?.close(); await prisma.$disconnect();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
