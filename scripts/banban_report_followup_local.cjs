'use strict';
// Loopback demo: synthetic account data and a disposable in-memory inbox only.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const auth = require('../api/src/functions/shared/auth');
const core = require('../api/src/functions/shared/bugReportCore');
const { makeHandler } = require('../api/src/functions/bugReports');
const root = path.resolve(__dirname, '..');
const secret = 'synthetic report browser fixture only';
const learner = { id: 'demo-student', role: 'student', fullName: 'Demo Student', classTime: 'Mon 19:00',
    classGroups: [{ classTime: 'Sun 18:10' }] };
const learnerToken = () => auth.signToken({ sub: learner.id, role: learner.role }, secret);
const adminToken = () => auth.signToken({ sub: 'demo-admin', role: 'admin' }, secret);
const css = '<meta name="viewport" content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{background:#edf4fb;color:#172a3f;font:16px system-ui;max-width:42rem;margin:auto;padding:24px}button,a{font:inherit}button{min-height:44px;padding:.5rem;border-radius:8px;background:#075985;color:white;border:0}li{margin:.55rem 0}</style>';
function makeServer() {
    const data = new Map(), requests = [];
    let rejectAccountOnce = false;
    const reader = {
        async insert(x, time) {
            const doc = data.get(x.id);
            if (doc) return doc.hash === x.hash ? 'duplicate' : 'conflict';
            data.set(x.id, { id: x.id, hash: x.hash, kind: 'report', receivedAt: new Date(time).toISOString(), ...x.report });
            return 'created';
        },
        async read(id) { return data.get(id); },
        async list() { return { reports: [...data.values()].reverse().map(core.indexRow), before: null }; }
    };
    let origin;
    const handler = makeHandler({
        get: () => reader, sessionSecret: () => secret,
        config: () => ({ enabled: true, origin, signKey: 'e'.repeat(64), readKey: 'a'.repeat(64) }),
        identify: async id => id === 'demo-admin' ? {id,role:'admin'} : null,
        reporterLookup: async id => id === learner.id ? learner : null
    });
    const server = http.createServer(async (req, res) => {
        try {
            const u = new URL(req.url, origin);
            const url = u.pathname;
            const html = text => res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' }).end(text);
            if (url === '/') {
                const guest = u.searchParams.get('mode') === 'guest';
                return html('<!doctype html><html lang="zh-CN"><meta charset=utf-8>' + css +
                    '<main><h1>BanBan · Local report preview</h1><p>Only synthetic data. Reports disappear when the local preview stops.</p>' +
                    '<p><a href="/">Signed-in student demo</a> · <a href="/?mode=guest">Signed-out demo</a> · <a href="/inbox">Open private inbox demo</a></p>' +
                    '<p>' + (guest ? 'Signed out' : 'Signed in as Demo Student') + '</p><button id="start" data-bb-report="' +
                    (guest ? 'sign-in' : 'lesson') + '">反馈问题</button></main><script>' +
                    'var authActiveUser=' + JSON.stringify(guest ? null : { id: learner.id, role: learner.role, name: learner.fullName }) +
                    ', mockToken=' + JSON.stringify(guest ? null : learnerToken()) +
                    '; var getSessionToken=()=>mockToken; window.BanBanFeedback={local:true,snapshot:()=>({version:"2026-12-11a",os:"unknown",browser:"unknown",serviceWorkerControlled:false,events:[]})};</script>' +
                    '<script src="/banban_feedback_ui.js"></script><script>const start=document.getElementById("start");start.onclick=()=>BanBanFeedback.open(start,BanBanFeedback.snapshot());</script>');
            }
            if (url === '/inbox') return html('<!doctype html><html lang="en"><meta charset=utf-8>' + css +
                '<h1>BanBan · Private inbox demo</h1><p><a href="/">Back to student demo</a></p><main id="banbanReportInbox">' +
                '<p data-report-status></p><button data-report-close>Close</button> <button onclick="BanBanReportInbox.reload()">Refresh</button><ul data-report-list></ul>' +
                '<button data-report-older>Older</button><div data-report-detail></div></main><button hidden id="banbanReportsBtn">Inbox</button>' +
                '<script>const API_BASE="/api";const apiFetch=(u,o)=>fetch(u,{...o,headers:{"X-Auth-Token":' + JSON.stringify(adminToken()) + '}});</script>' +
                '<script src="/banban_report_dashboard.js"></script><script>BanBanReportInbox.open();</script>');
            if (['/banban_report_dashboard.js','/banban_feedback_ui.js'].includes(url))
                return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=UTF-8', 'Cache-Control': 'no-store' }).end(fs.readFileSync(path.join(root, url.slice(1))));
            if (url === '/__banban_local/reports' || /^\/api\/bugReports(?:\/BB-[0-9A-F]{20})?$/.test(url)) {
                const headers = new Headers(req.headers);
                let body = null;
                if (req.method === 'POST') {
                    let raw = '';
                    for await (const chunk of req) raw += chunk;
                    const parsed = JSON.parse(raw);
                    requests.push({ payload: parsed, sentAuth: headers.has('x-auth-token') });
                    if (rejectAccountOnce && parsed.followUp?.mode === 'account') {
                        rejectAccountOnce = false;
                        return res.writeHead(401).end();
                    }
                    body = new Blob([raw]).stream();
                }
                const response = await handler({ method: req.method, headers, body,
                    query: u.searchParams, params: { reportId: /\/(BB-[0-9A-F]{20})$/.exec(url)?.[1] } });
                return res.writeHead(response.status, { 'Content-Type':'application/json', ...response.headers }).end(JSON.stringify(response.jsonBody));
            }
            res.writeHead(404).end();
        } catch {
            res.writeHead(500).end();
        }
    });
    return {
        async start(port = 0) {
            await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
            return origin = 'http://127.0.0.1:' + server.address().port;
        }, close() { return new Promise(resolve => server.close(resolve)); }, requests,
        rejectNextAccount() { rejectAccountOnce = true; }
    };
}
if (require.main === module) makeServer().start(Number(process.argv[2] || 8789)).then(url => console.log(url));
module.exports = { makeServer };
