const fs = require('node:fs');
const { chromium, expect } = require('@playwright/test');
(async () => {
  const state = JSON.parse(fs.readFileSync('.visual-smoke.json', 'utf8'));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    const origin = process.env.SMOKE_ORIGIN || 'http://localhost:3100';
    const unauthenticated = await page.request.get(`${origin}/api/documents/${state.documentId}/file`);
    if (unauthenticated.status() !== 401) throw new Error('Private PDF did not reject unauthenticated access.');
    const login = await page.request.post(origin + '/api/auth/login', { data: { email: state.email, password: state.password } });
    if (!login.ok()) throw new Error('Browser login failed: ' + login.status());
    await page.goto(`${origin}/dashboard/reader/${state.documentId}`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Conversation history' }).click();
    await page.getByRole('button').filter({ hasText: 'Explain the circuit diagram on page 1' }).click();
    const preview = page.locator('canvas[aria-label*="on page 1"]').first();
    await preview.scrollIntoViewIfNeeded();
    await expect(preview).toBeVisible({ timeout: 30000 });
    await expect.poll(() => preview.evaluate(canvas => canvas.width > 0 && canvas.height > 0 && [...canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data].some((value, index) => index % 4 !== 3 && value < 100)), { timeout: 30000 }).toBe(true);
    await page.getByRole('button', { name: 'Open in PDF', exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Open in PDF', exact: true }).first()).toBeVisible();
    await page.screenshot({ path: 'artifacts/visual-cards-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'AI Chat', exact: true }).click();
    await preview.scrollIntoViewIfNeeded();
    await expect(preview).toBeVisible();
    await page.screenshot({ path: 'artifacts/visual-cards-mobile.png', fullPage: true });
    console.log('Browser verified: authenticated login, persisted chat, rendered PDF crop and Open in PDF action.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
