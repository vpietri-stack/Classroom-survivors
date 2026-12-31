'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

test('PU1 keyboard keeps both languages and grades source letters', async t => {
    const user = {...profile('pear'), unit:'5', page:'61'};
    const {page, url, errors} = await fixture(t, async (route,u) => {
        if (!u.pathname.endsWith('/login')) return false;
        await route.fulfill({json:{...user,fullName:'pear',token:'fixture'}});
        return true;
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), user);
    await page.goto(url);
    await page.locator('#profile-list').getByText('pear',{exact:true}).tap();
    await page.locator('#home-study-start').tap();
    await page.locator('#roundA-container button').first().waitFor();
    for (const width of [320,768,390]) {
        await page.setViewportSize({width,height:740});
        await page.evaluate(()=>{ STUDY_STATE.words=['keyboard']; startRoundC(); });
        const bounds = await page.locator('#scramble-slots .study-slot').evaluateAll(els =>
            els.map(e => { const r=e.getBoundingClientRect(); return [r.left,r.right]; }));
        console.log(width,bounds[0],bounds.at(-1));
        assert.equal(bounds.length,8);
        assert.ok(bounds.every(([l,r])=>r>l && l>=0 && r<=width),'slots fit '+width);
    }
    // Fix just the random word and tile order to match the parent's photo.
    await page.evaluate(() => {
        STUDY_STATE.words = ['keyboard'];
        startRoundC();
        const bank = document.querySelector('#scramble-bank');
        for (const c of 'okeyardb') bank.append(bank.querySelector('[data-char="'+c+'"]'));
    });
    const spell = async word => {
        for (const c of word) await page.locator('#scramble-bank [data-char="'+c+'"]').tap();
    };
    await spell('okey');
    const slot = page.locator('#scramble-slots .study-slot');
    const hint = page.locator('#roundC-translation');
    const check = page.locator('[onclick="checkRoundC()"]');
    const clear = page.locator('[onclick="clearRoundC()"]');
    // Simulate two translation directions separately, respecting HTML inheritance.
    for (const dictionary of [{o:'the',CHECK:'检查',CLEAR:'清除'}, {'键盘':'keyboard'}]) {
        await page.evaluate(dict => {
            const walk = document.createTreeWalker(document.querySelector('#study-game-area'), NodeFilter.SHOW_TEXT);
            while (walk.nextNode()) {
                const node = walk.currentNode;
                if (node.parentElement.translate && Object.hasOwn(dict,node.data)) node.data = dict[node.data];
            }
        },dictionary);
    }
    console.log(await slot.allTextContents(), await page.locator('#scramble-bank button').allTextContents(),
        await check.textContent(), await clear.textContent(), await hint.textContent());
    assert.deepEqual(await slot.allTextContents(), ['o','k','e','y','','','','']);
    assert.equal(await hint.textContent(),'键盘');
    assert.ok(await hint.isVisible());
    assert.equal(await check.textContent(),'CHECK');
    assert.equal(await clear.textContent(),'CLEAR');
    assert.equal(await page.locator('meta[name=google]').getAttribute('content'),'notranslate');
    assert.equal(await hint.evaluate(e=>!!e.closest('.notranslate')),true);
    // A noncompliant tool can still rewrite visible labels, even inside wrappers.
    const corrupt = el => el.innerHTML = '<font><font>the</font></font>';
    await slot.first().evaluate(corrupt);
    assert.equal(await page.evaluate(()=>StudyRuntime.capture().ui.cSlots[0].text),'o');
    await slot.first().tap();
    await page.locator('#scramble-bank [data-char=o]').tap();
    await slot.first().evaluate(corrupt);
    await clear.tap();
    assert.equal(await page.locator('#scramble-bank [data-char=o]').textContent(),'o');
    await spell('keyb');
    await page.locator('#scramble-bank [data-char=o]').evaluate(corrupt);
    await page.keyboard.press('o');
    await spell('ard');
    assert.equal(await slot.nth(4).textContent(),'o');
    await slot.nth(4).evaluate(corrupt);
    await check.tap();
    assert.equal(await page.locator('#scramble-slots .bg-green-500').count(),8);
    assert.equal(await page.evaluate(()=>srStudyResults.at(-1).key), 'keyboard');
    assert.deepEqual(errors,[]);
});

test('PU1 standalone preview protects dynamically rendered bilingual audio labels', async t => {
    const {page,url,errors} = await fixture(t);
    await page.goto(new URL('pu1_u5_p61_notes.html',url).href);
    const spot = page.locator('button.hotspot[aria-label*="keyboard"]').first();
    await spot.waitFor({state:'attached'});
    assert.match(await spot.getAttribute('aria-label'), /^听.*keyboard/i);
    assert.equal(await spot.evaluate(el => el.translate), false);
    assert.equal(await page.locator('meta[name=google]').getAttribute('content'),'notranslate');
    assert.deepEqual(errors,[]);
});
