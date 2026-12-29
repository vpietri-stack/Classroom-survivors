const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer(async (req, res) => {
    const file = path.resolve(__dirname, '.' + new URL(req.url, 'http://localhost').pathname);
    try {
        assert.ok(file.startsWith(__dirname + path.sep));
        const body = await fs.readFile(file);
        res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
        res.end(body);
    } catch {
        res.writeHead(404).end();
    }
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({
        executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        const errors = [];
        const heavy = [];
        page.on('pageerror', error => errors.push(error.message));
        let releaseLesson;
        const lessonGate = new Promise(resolve => { releaseLesson = resolve; });
        let loginRequests = 0;
        const avatarUpdates = [];
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (/\/(phaser\.min\.js|speech_adaptive_worker\.js|speech_assets\/|models\/|lib\/wasm\/)/.test(url.pathname)) {
                heavy.push(url.pathname);
                return route.abort();
            }
            if (url.port === '7074' && url.pathname.startsWith('/api/')) {
                const headers = {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Headers': 'content-type,x-app-key,x-auth-token',
                    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
                };
                if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
                const login = url.pathname === '/api/login';
                if (login) loginRequests++;
                if (url.pathname === '/api/updateAvatar') avatarUpdates.push(route.request().postDataJSON());
                return route.fulfill({ headers, json: login ? {
                    id: 'startup-fixture', fullName: 'Startup fixture', role: 'student',
                    avatar: '\u{1F642}', book: 'PU1', unit: '1', page: '11'
                } : { enabled: false, addedEventIds: [], duplicateEventIds: [] } });
            }
            if (url.origin !== origin) return route.abort();
            if (/\.(js|css)$/.test(url.pathname) &&
                !/\/(config|frontend_auth|client_diagnostics)\.js$/.test(url.pathname)) {
                await lessonGate;
            }
            return route.continue();
        });
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
            offline: false, latency: 180, downloadThroughput: 192 * 1024, uploadThroughput: 64 * 1024
        });

        await page.goto(origin + '/index.html', { waitUntil: 'commit' });
        const login = page.locator('#loginOverlay');
        await login.waitFor();
        assert.equal(await login.evaluate(el => getComputedStyle(el).display), 'flex');
        await page.locator('#login-username').fill('fixture');
        await page.locator('#login-password').fill('fixture');
        await login.getByRole('button', { name: '\u767b\u5f55', exact: true }).click();
        await page.getByText('\u6b63\u5728\u52a0\u8f7d\u8bfe\u7a0b…').waitFor();
        assert.equal(loginRequests, 1);
        assert.equal(await page.evaluate(() => typeof loadContent), 'undefined');
        assert.equal(await page.locator('#step-greeting').isVisible(), false);
        assert.deepEqual(heavy, [], "No heavy startup work before the welcome screen");
        releaseLesson();

        await page.getByText('Hello, Startup fixture!').waitFor();
        const result = await page.evaluate(() => ({
            lesson: selectedClassContent,
            marks: performance.getEntriesByType('mark').filter(e => e.name.startsWith('student-')).map(e => e.name)
        }));
        assert.deepEqual(result.lesson, { book: 'PU1', unit: '1', page: '11' });
        assert.deepEqual(result.marks, ['student-shell-ready', 'student-sign-in-start', 'student-sign-in-response', 'student-lesson-ready']);
        if (!heavy.includes('/speech_adaptive_worker.js')) {
            await page.waitForRequest(request => new URL(request.url()).pathname === '/speech_adaptive_worker.js');
        }
        const avatarPicker = page.locator('#avatarSelectionOverlay');
        await page.getByRole('button', { name: '\u6362\u5934\u50cf', exact: true }).click();
        await avatarPicker.waitFor();
        const dog = avatarPicker.locator('button').nth(1);
        assert.equal(await dog.evaluate(el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }), true, 'Avatar buttons receive taps above the open student home screen');
        await dog.click({ timeout: 4000 });
        await avatarPicker.waitFor({ state: 'hidden' });
        assert.deepEqual(avatarUpdates, [{ id: 'startup-fixture', avatar: '\u{1F436}' }]);
        assert.equal(await page.locator('#greeting-avatar').innerText(), '\u{1F436}');
        await page.reload();
        await page.getByText('Startup fixture', { exact: true }).waitFor();
        assert.equal(await login.isVisible(), false);
        assert.ok(await page.locator('#profile-list').getByText('\u{1F436}', { exact: true }).isVisible(), 'Chosen avatar persists on the saved sign-in profile');
        assert.ok(heavy.includes('/speech_adaptive_worker.js'), 'Speech warms after the welcome screen');
        assert.ok(!heavy.includes('/phaser.min.js'), 'Game engine remains deferred');
        assert.deepEqual(errors, []);
        console.log('PASS sign-in works while lesson assets are held, the assigned lesson opens after release, and the avatar picker saves the selected avatar across reload');
        await page.close();

        // Recreate a late login while an actual deferred file is still in
        // flight. The page-open timer has already elapsed by the time they log in.
        const delayed = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
        const delayedErrors = [];
        delayed.on('pageerror', error => delayedErrors.push(error.message));
        let unblock, requestedAsset, acceptedReport;
        const oneAsset = new Promise(resolve => { unblock = resolve; });
        const requested = new Promise(resolve => { requestedAsset = resolve; });
        await delayed.route('**/*', async route => {
            const u = new URL(route.request().url());
            if (u.origin === origin && u.pathname === '/translations.js') {
                requestedAsset();
                await oneAsset;
            }
            if (u.origin === origin && u.pathname === '/__banban_local/reports') {
                const core = require('./api/src/functions/shared/bugReportCore');
                acceptedReport = core.sanitize(route.request().postDataJSON(), 'e'.repeat(64));
                return route.fulfill(acceptedReport ? {status:201, json:{id:acceptedReport.id}} : {status:400});
            }
            if (u.origin === origin && u.pathname.startsWith('/__banban_local/api/')) {
                const headers = {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Headers': 'content-type,x-app-key,x-auth-token',
                    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
                };
                if (route.request().method() === 'OPTIONS') return route.fulfill({status:204,headers});
                return route.fulfill({headers,json:u.pathname === '/__banban_local/api/login' ? {
                    id:'late-startup-fixture', fullName:'Late fixture', role:'student',
                    avatar:'\u{1F642}', book:'PU1', unit:'1', page:'11'
                } : {enabled:false,addedEventIds:[],duplicateEventIds:[]}});
            }
            if (u.origin !== origin || /\/(phaser\.min\.js|speech_adaptive_worker\.js|speech_assets\/|models\/|lib\/wasm\/)/.test(u.pathname)) return route.abort();
            return route.continue();
        });
        try {
            delayed.setDefaultTimeout(15000);
            await delayed.goto(origin + '/index.html?feedback=1&lessons=legacy', {waitUntil:'commit'});
            await delayed.locator('#loginOverlay').waitFor();
            await requested;
            // Use real time, not Playwright's fake performance timeline, so asset
            // evidence comes from Chromium's real resource timing entries.
            await delayed.waitForTimeout(12100);
            const stalls = () => delayed.evaluate(() => BanBanFeedback.snapshot().events.filter(e => e.step === 'startup-stalled'));
            assert.deepEqual(await stalls(), [], 'No startup timeout while an already usable sign-in screen is waiting for the student');
            assert.equal(await delayed.locator('#studentBootRetry').isVisible(), false);
            await delayed.locator('#login-username').fill('fixture');
            await delayed.locator('#login-password').fill('fixture');
            await delayed.locator('#loginOverlay').getByRole('button', {name:'\u767b\u5f55',exact:true}).click();
            await delayed.locator('#studentBootStatus').waitFor();
            assert.equal(await delayed.locator('#studentBootRetry').isVisible(), false, 'Previously elapsed shell time does not shorten the post-login deadline');
            await delayed.locator('#studentBootRetry').waitFor();
            const recorded = await stalls();
            assert.equal(recorded.length, 1);
            assert.equal(recorded[0].stage, 'sign-in-response');
            assert.ok(recorded[0].durationMs >= 12000);
            assert.ok(recorded[0].pendingAssetCount >= 1);
            assert.ok(recorded[0].pendingAssets.includes('translations.js'), JSON.stringify(recorded[0]));
            assert.ok(recorded[0].pendingAssets.every(asset => !asset.includes('?')));
            assert.ok(!recorded[0].pendingAssets.includes('frontend_auth.js'));
            await delayed.locator('#studentBootStatus [data-bb-report="lesson"]').click();
            await delayed.locator('#bb-report textarea').fill('Synthetic stalled lesson');
            await delayed.locator('#bb-report [name=followUp]').uncheck();
            await delayed.locator('#bb-report button[type=submit]').click();
            await delayed.locator('#bb-report [data-done]').waitFor();
            assert.ok(acceptedReport, 'The report accepts timeout evidence');
            assert.deepEqual(acceptedReport.report.diagnostics.events.find(e => e.step === 'startup-stalled'), recorded[0]);
            await delayed.locator('#bb-report [data-done] button').click();
            unblock();
            await delayed.getByText('Hello, Late fixture!').waitFor();
            await delayed.locator('#studentBootStatus').waitFor({state:'hidden'});
            assert.equal(await delayed.evaluate(() => window.studentBoot.deadline), null);
            assert.equal((await stalls()).length, 1, 'A successful late boot does not fire a second loading deadline');
            assert.deepEqual(delayedErrors, []);
            console.log('PASS late sign-in gets a fresh loading deadline; stall records safe required filenames and successful load recovers without another timeout');
        } finally {
            unblock();
            await delayed.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch(error => { server.close(); console.error(error); process.exitCode = 1; });
