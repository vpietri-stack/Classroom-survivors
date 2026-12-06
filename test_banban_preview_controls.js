'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.BANBAN_TEST_CHROME ||
        'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const base = 'https://vpietri-stack.github.io/Classroom-survivors-preview/';
    try {
    for (const production of [false, true]) {
    const site = production ? 'https://banban.quest/' : base;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    try {
        await context.route('**/*', async route => {
            const url = route.request().url();
            if (!url.startsWith(site)) return route.abort();
            const asset = new URL(url).pathname.slice(new URL(site).pathname.length) || 'index.html';
            if (asset.split('/').some(s => s.startsWith('.')) || asset === 'app-config.json') return route.fulfill({ status: 404 });
            const file = path.join(__dirname, asset);
            if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        const visit = flags => page.goto(site + '?testMode=true&studentBook=PU3&studentUnit=9&studentPage=109' + flags);
        await visit(production ? '' : '&feedback=1');
        await page.locator('#step-greeting').waitFor();
        const button = page.locator('#bb-home-report');
        const visible = page.locator('[data-bb-report]:visible, #speechDebugToggle:visible');
        assert.equal(await visible.count(), 1);
        assert.equal(await button.textContent(), '反馈问题');
        assert.equal(await page.evaluate(() => typeof window.__speechLog), 'function');
        await page.evaluate(() => BanBanFeedback.issue('save', true));
        assert.equal(await visible.count(), 1);
        assert.equal(await button.textContent(), '报告此问题');
        assert.equal(await page.locator('[data-bb-issue=save] button').textContent(), '重试');
        assert.equal(await button.getAttribute('data-bb-report'), 'save');
        await page.evaluate(() => BanBanFeedback.issue('lesson', true));
        assert.equal(await visible.count(), 1);
        await button.click();
        await page.locator('#bb-report').waitFor();
        assert.equal(await page.locator('#bb-report-category').inputValue(), 'lesson');
        await page.locator('#bb-report form [data-close]').click();
        await page.evaluate(() => BanBanFeedback.issue('lesson', false));
        assert.equal(await button.getAttribute('data-bb-report'), 'save');
        await page.evaluate(() => BanBanFeedback.issue('save', false));
        assert.equal(await button.textContent(), '反馈问题');
        assert.equal(await visible.count(), 1);
        await visit('&feedback=1&speechDebug=1');
        await page.locator('#speechDebugToggle').waitFor();
        if (!production) {
            await visit('');
            await page.locator('#speechDebugToggle').waitFor();
            assert.equal(await page.locator('[data-bb-report]:visible').count(), 0);
        }
        console.log('PASS one report action for the home state and both error states; speech debug stays opt-in during feedback');
    } finally { await context.close(); }
    }
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
