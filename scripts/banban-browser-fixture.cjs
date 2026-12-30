'use strict';
// Exercise the real student shell on a synthetic loopback origin. The context
// has no access to a deployed API, real profiles, recordings or model files.
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright-core');
const root = path.dirname(__dirname);
const origin = 'http://127.0.0.1:7011';
const url = origin + '/index.html?feedback=1';

function profile(id) {
    return { id, login:id, password:'fixture', name:id, role:'student',
        book:'PU1', unit:'8', page:'97', avatar:'🙂' };
}
async function fixture(t, intercept = () => {}) {
    const browser = process.env.BANBAN_WEBKIT === '1' ? await webkit.launch() :
        await chromium.launch({ executablePath:process.env.BANBAN_CHROMIUM || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
    t.after(() => browser.close());
    const context = await browser.newContext({
        viewport:{width:390,height:740}, hasTouch:true, serviceWorkers:'block'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
        const request = route.request(), u = new URL(request.url());
        if (u.origin !== origin) return route.abort();
        // WebKit routes in-memory media through this handler too. Local blob
        // URLs belong to the browser and have no corresponding file on disk.
        if (u.protocol === 'blob:') return route.continue();
        if (await intercept(route, u, request)) return;
        if (u.pathname === '/__banban_local/api/login') {
            const { id, login } = request.postDataJSON();
            const user = profile(id || login);
            return route.fulfill({json:{...user, fullName:user.name, token:'fixture-' + user.id}});
        }
        if (u.pathname.startsWith('/__banban_local/')) return route.fulfill({json:{enabled:false}});
        if (u.pathname === '/app-config.json') return route.fulfill({json:{}});
        if (/^\/(speech_adaptive_worker\.js|speech_assets\/|models\/|lib\/wasm\/)/.test(u.pathname)) return route.abort();
        const file = path.resolve(root, '.' + u.pathname);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
        return route.fulfill({path:file});
    });
    return { page, errors, url };
}
module.exports = { fixture, profile };
