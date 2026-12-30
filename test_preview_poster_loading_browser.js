'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

test('an embedded reader prioritizes its first poster without trapping later pages', async t => {
    const user = { ...profile('pear'), book:'PU3', unit:'9', page:'107', previewAssignments:['pu3-u9-p110'] };
    let held, seen;
    const { page, url, errors } = await fixture(t, async (route, u) => {
        if (u.pathname.endsWith('/login')) {
            await route.fulfill({json:{...user, fullName:user.name, token:'fixture'}});
            return true;
        }
        if (u.pathname.endsWith('/poster-1.webp') && held) {
            seen();
            if (await held === 'missing') {
                await route.fulfill({status:404});
                return true;
            }
        }
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), user);
    await page.goto(url);
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    for (const trigger of ['loaded', 'missing', 'scroll', 'hash', 'timeout']) {
        let release;
        held = new Promise(resolve => { release = resolve; });
        const requested = new Promise(resolve => { seen = resolve; });
        try {
            await page.locator('#preview-notes-button').tap();
            await page.locator('[data-assigned-note-id="pu3-u9-p110"]').tap();
            const frame = page.frameLocator('#preview-notes-overlay iframe');
            const images = frame.locator('.note-page img');
            await images.nth(2).waitFor({state:'attached'});
            await requested;
            assert.deepEqual(await images.evaluateAll(list => list.map(img => img.hasAttribute('src'))),
                [true, false, false], trigger);
            if (trigger === 'scroll') await images.nth(2).scrollIntoViewIfNeeded();
            if (trigger === 'hash') await images.first().evaluate(() => { location.hash = '#page-3'; });
            if (trigger === 'loaded' || trigger === 'missing') release(trigger);
            await frame.locator('#page-3 img[src]').waitFor({state:'attached', timeout:trigger === 'timeout' ? 5500 : 1600});
            release();
            for (let i = trigger === 'missing' ? 1 : 0; i < 3; i++) {
                await images.nth(i).scrollIntoViewIfNeeded();
                assert.deepEqual(await images.nth(i).evaluate(async img => {
                    await img.decode();
                    return [img.naturalWidth, img.naturalHeight];
                }), [1024, 1536]);
            }
            await frame.locator('#page-3 .hotspot').first().tap();
            assert.ok(await frame.locator('#replay').isEnabled());
            await frame.locator('#replay').tap();
            await frame.locator('#stop').tap();
            await page.locator('.preview-notes-close-btn').tap();
            await page.locator('#preview-notes-overlay').waitFor({state:'detached'});
        } finally { release(); held = null; }
    }
    // Open a direct page link in an embedded reader. No need to wait for page one.
    await page.evaluate(() => {
        const frame = document.createElement('iframe');
        frame.id = 'deep';
        frame.src = 'pu3_u9_p110_notes.html?embed=1#page-3';
        document.body.append(frame);
    });
    const deep = page.frameLocator('#deep');
    await deep.locator('#page-3 img[src]').waitFor({state:'attached',timeout:1800});
    assert.equal(await deep.locator('.note-page img[src]').count(), 3);
    await page.goto(new URL('pu3_u9_p110_notes.html#page-3', url).href);
    await page.locator('#page-3 img').evaluate(img => img.decode());
    assert.equal(await page.locator('.note-page img[src]').count(), 3);
    assert.deepEqual(errors, []);
});
