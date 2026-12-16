'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const http = require('node:http');
const { chromium } = require('playwright-core');

test('mobile Study feedback reaches the inbox; retry and load probe report distinct evidence', async () => {
    const index = fs.readFileSync('index.html', 'utf8');
    const feedback = [...index.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('function diagnoseAsset'));
    assert.ok(feedback);
    const study = fs.readFileSync('study_mode.js', 'utf8');
    const finish = study.slice(study.indexOf('async function finishStudySession'), study.indexOf('\nfunction exitStudyMode'));
    assert.ok(finish.includes('updateStudyUI("Session Complete"'));
    const core = require('./api/src/functions/shared/bugReportCore');
    let sent, report, server, browser, probes = 0;
    const fixture = `<!doctype html><html><meta name="viewport" content="width=device-width, initial-scale=1">
        <style>[hidden]{display:none} body{background:#171a24;color:white;font:16px system-ui;padding:1rem} button{min-height:44px}</style>
        <main id="study-game-area"></main><div class="bb-feedback-hint" hidden></div><span id="bb-feedback-load-error" hidden></span><div id="studentBootStatus" hidden><p id="studentBootMessage"></p><a id="studentBootRetry" hidden></a></div>
        <script>${feedback}</script>
        <script src="/sr_engine.js"></script><script src="/teaching_content.js"></script><script>
        var API_BASE_URL = location.origin + '/api';
        </script><script src="/frontend_auth.js"></script><script src="/practice_telemetry.js"></script>
        <script>
        ${finish}
        var selectedStudent='Test learner';
        const STUDY_STATE = { startTime: Date.now()-502000 };
        function updateStudyUI(){}
        function getActiveTargetText(){return '2/10'}
        function finalizeSession(){}
        var srStudyResults=[];
        getAppKey=async ()=>'synthetic';
        authActiveUser={id:'fixture', analytics:[]};
        window.BanBanFeedback.version('2026-12-09b');
        fetch('/control/start', {method:'POST'}).then(() => {
            queueExerciseEvent('spelling', 'study');
            return finishStudySession();
        }).catch(error => { window.fixtureError=String(error.stack || error); });
        </script></html>`;
    let fail = true;
    server = http.createServer(async (req, res) => {
        const path = new URL(req.url, 'http://local.test').pathname;
        if (path === '/') return res.writeHead(200, {'Content-Type':'text/html; charset=UTF-8'}).end(fixture);
        if (path === '/inbox') return res.writeHead(200, {'Content-Type':'text/html; charset=UTF-8'}).end(`<main id="banbanReportInbox">
            <p data-report-status></p><ul data-report-list></ul><div data-report-detail></div>
            <button data-report-close>Close</button><button data-report-older>Older</button>
            </main><script>const API_BASE='/api'; const apiFetch=fetch;</script>
            <script src="/banban_report_dashboard.js"></script><script>BanBanReportInbox.open()</script>`);
        if (path === '/control/start') return res.end('ready');
        if (path === '/control/allow') { fail = false; return res.end('ready'); }
        if (path === '/mockMissing.js') { probes++; return res.writeHead(200, {'Content-Type':'text/html; charset=UTF-8'}).end('<p>upstream error page</p>'); }
        if (path === '/api/saveAnalytics') {
            let body=''; for await (const chunk of req) body+=chunk;
            if (fail) return res.writeHead(503).end('temporary failure');
            return res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({
                addedEventIds: JSON.parse(body).events.map(e=>e.eventId), duplicateEventIds:[]
            }));
        }
        if (path === '/__banban_local/reports') {
            let raw=''; for await (const chunk of req) raw += chunk;
            sent = JSON.parse(raw);
            const accepted = core.sanitize(sent, 'e'.repeat(64));
            if (!accepted) return res.writeHead(400).end('report rejected');
            report = {id: accepted.id, receivedAt: new Date().toISOString(), ...accepted.report};
            return res.writeHead(201, {'Content-Type':'application/json'}).end(JSON.stringify({id: report.id}));
        }
        if (path === '/api/bugReports') return res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({reports:[core.indexRow(report)]}));
        if (path === '/api/bugReports/' + report?.id) return res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify(core.detailRow(report)));
        if (['/sr_engine.js','/teaching_content.js','/frontend_auth.js','/practice_telemetry.js','/banban_feedback_ui.js','/banban_report_dashboard.js'].includes(path))
            return res.writeHead(200, {'Content-Type':'text/javascript; charset=UTF-8'}).end(fs.readFileSync('.'+path));
        return res.writeHead(404).end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    try {
        browser = await chromium.launch({
            executablePath: process.env.BANBAN_CHROMIUM || (fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined), headless:true,
            args: ['--no-sandbox']
        });
        const page = await browser.newPage({viewport:{width:390,height:720}, isMobile:true, hasTouch:true});
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.stack || error.message));
        page.setDefaultTimeout(8000);
        await page.route('**/*', route => route.request().url().startsWith(base+'/') ? route.continue() : route.abort());
        await page.goto(base+'/?feedback=1');
        await page.getByText('练习已完成，学习记录还未确认保存。').waitFor().catch(async error => {
            const state = await page.evaluate(() => ({body:document.body.innerText,err:window.fixtureError,queue:window.analyticsQueue?.length,auth:!!window.authActiveUser}));
            throw new Error(pageErrors.join('; ')+' '+JSON.stringify(state), {cause:error});
        });
        await page.evaluate(async () => {
            BanBanFeedback.failedAsset({src:'/mockMissing.js?v=2026-12-07b'});
            BanBanFeedback.failedAsset({src:'/other.js?v=2026-12-07b'});
        });
        await page.waitForFunction(() => BanBanFeedback.snapshot().events.some(e => e.step === 'asset-probe'));
        assert.equal(probes, 1);
        await page.getByRole('button',{name:'报告此问题'}).click();
        await page.locator('#bb-report [name=followUp]').uncheck();
        await page.locator('#bb-report [name=description]').fill('My Study progress is still waiting to save.');
        await page.getByRole('button',{name:'发送反馈'}).click();
        await page.getByText(/已收到反馈。编号/).waitFor();
        assert.equal(sent.category,'save');
        assert.equal(report.diagnostics.practice.completion, 'queued');
        assert.equal(report.diagnostics.practice.queuedSessions, 1);
        assert.ok(report.diagnostics.events.some(e => e.step==='save-result' && e.persisted && e.queued===2));
        assert.ok(report.diagnostics.events.some(e => e.step==='asset-probe' && e.result==='wrong-type'));
        await page.getByRole('button',{name:'返回',exact:true}).click();
        await page.evaluate(() => fetch('/control/allow').then(r => r.ok));
        await page.getByRole('button',{name:'重试保存'}).click();
        await page.getByText('本次学习记录已保存').waitFor();
        assert.equal(await page.evaluate(() => BanBanFeedback.snapshot().practice.completion),'confirmed');
        assert.equal(await page.getByRole('button',{name:'报告此问题'}).count(),0);
        assert.equal(await page.getByRole('button',{name:'重试保存'}).count(),0);
        await page.goto(base+'/inbox');
        await page.getByRole('button',{name:/BB-/}).click();
        await page.getByText(/local queue persisted/).first().waitFor();
        await page.getByText(/one uncached retry: wrong-type/).waitFor();
        await page.getByText(/Latest study completion queued on device/).waitFor();
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve=>server.close(resolve));
    }
});
