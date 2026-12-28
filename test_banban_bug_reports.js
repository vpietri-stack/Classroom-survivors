'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const crypto = require('node:crypto');
const cors = require('./api/src/functions/shared/cors');
const auth = require('./api/src/functions/shared/auth');
const core = require('./api/src/functions/shared/bugReportCore');
const { makeStore, makeHandler } = require('./api/src/functions/bugReports');
const origin = 'https://vpietri-stack.github.io', signKey = '11'.repeat(32), readKey = '22'.repeat(32);
const now = Date.parse('2026-12-06T02:00:00Z');
const secret = 'test admin session key only';
const session = role => auth.signToken({ sub: 'synthetic', role }, secret, 600);
const request = ({ method = 'GET', body, token, id, query = {}, headers = {} } = {}) => ({
    method, params: { reportId: id }, query: new URLSearchParams(query),
    headers: new Headers({ ...(method === 'POST' ? { Origin: origin, 'Content-Type': 'application/json' } : {}),
        ...(token ? { 'X-Auth-Token': token } : {}), ...headers }),
    body: body === undefined ? null : new Blob([typeof body === 'string' ? body : JSON.stringify(body)]).stream()
});
function fakeCosmos() {
    const docs = new Map();
    let revision = 0;
    return { docs,
        item(id, pk) { assert.equal(pk, 'feedback'); return { read: async () => {
            const item = docs.get(id); if (!item) throw Object.assign(new Error('absent'), { code: 404 });
            return { resource: structuredClone(item) };
        }}; },
        items: {
            async batch(ops, pk) {
                assert.equal(pk, 'feedback');
                for (const [index, op] of ops.entries()) {
                    const current = docs.get(op.resourceBody.id);
                    const failed = op.operationType === 'Create' ? (current && 409) : (op.ifMatch !== current?._etag && 412);
                    if (failed) return { code: failed, result: [{ statusCode: index === 0 ? failed : 424 }, { statusCode: index === 1 ? failed : 424 }] };
                    assert.equal(op.resourceBody.pk, pk);
                }
                for (const op of ops) docs.set(op.resourceBody.id, { ...structuredClone(op.resourceBody), _etag: 'v' + ++revision });
                return { code: 200, result: [{ statusCode: 201 }, { statusCode: 200 }] };
            },
            query(q, opts) {
                assert.equal(opts.partitionKey, 'feedback');
                assert.match(q.query, /SELECT TOP 26/);
                const p = Object.fromEntries(q.parameters.map(({ name, value }) => [name, value]));
                return { fetchAll: async () => ({ resources: [...docs.values()].filter(r => r.kind === p['@kind'] &&
                    r.sortKey >= p['@from'] && r.sortKey < p['@to'])
                    .sort((a, b) => b.sortKey.localeCompare(a.sortKey)).slice(0, 26).map(r => ({
                        ...core.indexRow(r), sortKey: r.sortKey
                    })) }) };
            }
        }
    };
}
function fixture(max = 100, options = {}) {
    const cosmos = fakeCosmos(), cfg = { enabled: true, origin, signKey, readKey };
    let time = now;
    const service = { 'X-BanBan-Triage-Key': readKey };
    const handler = makeHandler({ get: () => makeStore(cosmos, max), config: () => cfg, now: () => time, sessionSecret: () => secret, identify: async id=>({id,role:'admin'}), ...options });
    const post = (body, headers) => handler(request({ method: 'POST', body, headers }));
    const list = query => handler(request({ query, headers: service }));
    const detail = id => handler(request({ id, headers: service }));
    return { cosmos, cfg, post, list, detail, handler, setTime: v => { time = v; }, service };
}
const input = (description = 'Could not open the lesson', diagnostics = null) => ({
    submissionId: crypto.randomBytes(16).toString('hex'), category: 'sign-in', description, diagnostics
});
const metadata = events => ({ version: '2026-12-04d', browser: 'MicroMessenger/8.0', os: 'Android 14', serviceWorkerControlled: false, events });

test('all report categories require a non-blank description before writing', async () => {
    const f = fixture();
    for (const category of ['sign-in', 'lesson', 'save', 'other']) {
        for (const description of [undefined, '', ' \t\n\u3000', null]) {
            const result = await f.post({ ...input(), category, description });
            assert.equal(result.status, 400);
        }
    }
    assert.equal(f.cosmos.docs.size, 0);
    const result = await f.post({ ...input('  \u5361\u4f4f  '), category: 'other' });
    assert.equal(result.status, 201);
    assert.equal((await f.detail(result.jsonBody.id)).jsonBody.description, '\u5361\u4f4f');
});

test('opt-in follow-up distinguishes verified accounts, manual names and anonymous reports', async () => {
    const lookupCalls = [];
    const f = fixture(100, { reporterLookup: async id => {
        lookupCalls.push(id);
        return { id, role: 'student', fullName: 'Example Learner', classTime: 'Mon 19:00',
            classGroups: [{ classTime: 'Sun 18:10' }], password: 'must-not-leak' };
    } });
    const token = session('student');
    const anonymous = await f.post(input(), { 'X-Auth-Token': token });
    assert.equal(anonymous.status, 201);
    assert.equal((await f.detail(anonymous.jsonBody.id)).jsonBody.followUp, undefined);
    assert.deepEqual(lookupCalls, []);
    const typed = { ...input(), followUp: { mode: 'manual', name: ' Test-Student ', classTime: 'Sun 18:10', extra: 'ignore' } };
    const manual = await f.post(typed);
    assert.equal(manual.status, 201);
    assert.deepEqual((await f.detail(manual.jsonBody.id)).jsonBody.followUp,
        { mode: 'manual', name: 'Test-Student', classTime: 'Sun 18:10' });
    assert.equal((await f.post({ ...input(), followUp: { mode: 'manual', name: 'bad@example.test', classTime: '' } })).status, 400);
    assert.equal((await f.post({ ...input(), followUp: { mode: 'manual', name: 'Learner', classTime: '13812345678' } })).status, 400);
    const optIn = { ...input(), followUp: { mode: 'account', id: 'forged-id', name: 'forged-name' } };
    assert.equal((await f.post(optIn)).status, 401);
    assert.equal((await f.post(optIn, { 'X-Auth-Token': session('admin') })).status, 401);
    assert.equal((await f.post(optIn, { 'X-Auth-Token': 'stale' })).status, 401);
    assert.deepEqual(lookupCalls, []);
    const linked = await f.post(optIn, { 'X-Auth-Token': token });
    assert.equal(linked.status, 201);
    assert.deepEqual(lookupCalls, ['synthetic']);
    const id = linked.jsonBody.id;
    assert.deepEqual(linked.jsonBody, { id, followUpAttached: true });
    const detail = (await f.detail(id)).jsonBody;
    assert.deepEqual(detail.followUp, { mode: 'account', name: 'Example Learner', classTimes: ['Mon 19:00', 'Sun 18:10'] });
    assert.doesNotMatch(JSON.stringify(detail), /synthetic|must-not-leak|forged|token/i);
    assert.equal((await f.handler(request({ id, token }))).status, 403);
    const index = (await f.list()).jsonBody.reports;
    assert.equal(index.find(r => r.id === id).followUpMode, 'account');
    assert.doesNotMatch(JSON.stringify(index), /Example Learner|Test-Student|18:10/);
    assert.equal((await f.post(optIn, { 'X-Auth-Token': token })).status, 200);
    const other = auth.signToken({ sub: 'another-account', role: 'student' }, secret, 600);
    assert.equal((await f.post(optIn, { 'X-Auth-Token': other })).status, 409);
    assert.equal((await f.post({ ...optIn, followUp: undefined })).status, 409);
});

test('startup stall stores only bounded same-origin file paths and milestone', async () => {
    const f = fixture();
    const r = await f.post(input('Please check the lesson', metadata([{
        step: 'startup-stalled', atMs: 42701, stage: 'sign-in-response', durationMs: 12000,
        pendingAssetCount: 2, pendingAssets: ['game.js', 'api/src/functions/shared/previewNotesCore.js',
            'https://external.test/private.js', 'config.js?secret=123', 'beyond-cap.js'], stack: 'private'
    }])));
    assert.equal(r.status, 201);
    const e = (await f.detail(r.jsonBody.id)).jsonBody.diagnostics.events[0];
    assert.deepEqual(e, { step: 'startup-stalled', atMs: 42701, stage: 'sign-in-response', durationMs: 12000,
        pendingAssetCount: 2, pendingAssets: ['game.js', 'api/src/functions/shared/previewNotesCore.js'] });
});


test('anonymous intake, private admin/service reads, no write scope on reader key', async () => {
    const f = fixture();
    const r = await f.post(input('Tester reports sign-in failed'));
    assert.equal(r.status, 201);
    assert.match(r.jsonBody.id, core.receiptId);
    const hidden = args => f.handler(request(args));
    for (const args of [{}, { id: r.jsonBody.id }, { token: session('student') }, { token: session('BM') },
        { headers: { ...f.service, Origin: origin } }, { query: { authToken: session('admin') } },
        { headers: { 'X-BanBan-Triage-Key': signKey } }]) assert.equal((await hidden(args)).status, 403);
    assert.equal((await hidden({ token: session('admin'), headers: { Origin: origin } })).status, 200);
    assert.equal((await f.post(input(), f.service)).status, 403);
    assert.equal((await f.post(input(), { Origin: 'https://unrelated.example' })).status, 403);
    assert.equal((await f.post(input(), { Origin: '' })).status, 403);
    const list = await f.list();
    assert.equal(list.headers['Cache-Control'], 'private, no-store');
    assert.deepEqual(list.jsonBody.reports, [{ id: r.jsonBody.id, receivedAt: new Date(now).toISOString(),
        category: 'sign-in', version: null, hasDiagnostics: false, matchedRequests: 0 }]);
    const detail = await f.detail(r.jsonBody.id);
    assert.equal(detail.jsonBody.description, 'Tester reports sign-in failed');
    assert.equal(detail.jsonBody.hash, undefined);
    assert.equal(detail.jsonBody.pk, undefined);
});
test('receipt verifies the exact route/status; errors and contact details stay bounded', async () => {
    const f = fixture();
    const receipt = core.makeResponseReceipt('sign-in', 401, signKey, now);
    const r = await f.post(input('parent@example.com CAFE-42BA-DACE-BABE-9ACE-FACE 密码：doNotSend https://example.com/private', metadata([
        { step: 'sign-in', atMs: 1, durationMs: 42, outcome: 'http', status: 401, serverReceipt: receipt, password: 'nope' },
        { step: 'save-progress', atMs: 9, durationMs: 3, outcome: 'http', status: 401, serverReceipt: receipt },
        { step: 'sign-in', atMs: 10, durationMs: 3, outcome: 'http', status: 200, serverReceipt: receipt },
        { step: 'sign-in', atMs: 19, durationMs: 3, outcome: 'no-response' }
    ])));
    assert.equal(r.status, 201);
    const { jsonBody: report } = await f.detail(r.jsonBody.id);
    assert.equal(report.serverMatches.length, 1);
    assert.equal(report.serverMatches[0].status, 401);
    assert.match(report.serverMatches[0].requestId, /^[a-f0-9]{20}$/);
    assert.equal(report.diagnostics.events[2].status, 200);
    assert.equal(report.diagnostics.events[2].requestId, undefined);
    assert.equal(report.diagnostics.events[3].outcome, 'no-response');
    assert.doesNotMatch(JSON.stringify(report), /parent@example|CAFE-42BA|doNotSend|example\.com|serverReceipt|nope|password/);
    assert.equal((await f.post(input('Please check the lesson', metadata(Array(33).fill({ step: 'page-start', atMs: 2 }))))).status, 400);
    assert.equal((await f.post('A'.repeat(17001))).status, 413);
});
test('duplicate submission is idempotent, daily cap is atomic, and TTL blocks old reads', async () => {
    const f = fixture(2);
    const body = input('first');
    const first = await f.post(body);
    assert.equal(first.status, 201);
    assert.equal((await f.post(body)).status, 200);
    assert.equal((await f.post({ ...body, description: 'changed' })).status, 409);
    const candidates = await Promise.all([f.post(input('second')), f.post(input('third'))]);
    assert.deepEqual(candidates.map(r => r.status).sort(), [201, 429]);
    assert.equal((await f.list()).jsonBody.reports.length, 2);
    assert.equal((await f.post(body)).jsonBody.id, first.jsonBody.id);
    const stored = f.cosmos.docs.get(first.jsonBody.id);
    assert.equal(stored.ttl, 14 * 86400);
    f.setTime(now + (14 * 86400 + 10) * 1000);
    assert.equal((await f.detail(first.jsonBody.id)).status, 404);
    assert.deepEqual((await f.list()).jsonBody.reports, []);
});
test('index cursor is complete, including reports with identical timestamps', async () => {
    const f = fixture();
    const ids = [];
    for (let i = 0; i < 27; i++) ids.push((await f.post(input())).jsonBody.id);
    const first = (await f.list()).jsonBody;
    assert.equal(first.reports.length, 25);
    assert.ok(first.before);
    const second = (await f.list({ before: first.before })).jsonBody;
    assert.equal(second.reports.length, 2);
    assert.equal(second.before, null);
    assert.deepEqual(first.reports.concat(second.reports).map(x => x.id).sort(), ids.sort());
    assert.equal((await f.list({ before: 'bad' })).status, 400);
    assert.equal((await f.list({ since: 'bad' })).status, 400);
    assert.equal((await f.list({ since: '2026-12-06T02:00:01.000Z' })).jsonBody.reports.length, 0);
});
test('disabled service fails closed, and CORS is tied to the intended app origin', async () => {
    const f = fixture();
    f.cfg.enabled = false;
    assert.equal((await f.list()).status, 404);
    assert.equal((await f.post(input())).status, 404);
    assert.equal(f.cosmos.docs.size, 0);
    const headers = cors.withCors(request({ headers: { Origin: origin } }), { status: 200 }).headers;
    assert.equal(headers['Access-Control-Allow-Origin'], origin);
    assert.doesNotMatch(headers['Access-Control-Allow-Headers'], /triage/i);
});

test('the admin sees verified reasons, and save reasons are bound to the original batch', async () => {
    const f = fixture();
    const batch = '2'.repeat(20), wrong = '3'.repeat(20);
    const loginA = core.makeResponseReceipt('sign-in', 401, signKey, now, 'account-not-found');
    const loginB = core.makeResponseReceipt('sign-in', 401, signKey, now, 'password-rejected');
    assert.equal(loginA.length, loginB.length);
    assert.doesNotMatch(loginA + loginB, /password|account/);
    const receipt = core.makeResponseReceipt('save-progress', 500, signKey, now, 'store-throttled', batch);
    const response = (step, atMs, status, serverReceipt, batch) => ({ step, atMs, status, serverReceipt, batch, outcome: 'http', durationMs: 34, reason: 'forged' });
    const rows = [
        response('sign-in', 1, 401, loginA),
        response('sign-in', 2, 401, loginB),
        { step: 'save-send', atMs: 3, batch, queued: 25, sessions: 1, exercises: 24, bytes: 8274, keepalive: true, body: 'not captured' },
        response('save-progress', 4, 500, receipt, batch),
        { step: 'save-result', atMs: 5, batch, result: 'retry-pending', queued: 25, persisted: true },
        response('save-progress', 6, 500, receipt, wrong),
        { step: 'asset-load-failed', atMs: 7, asset: 'non_spelling_content.js', assetVersion: '2026-12-07b' },
        { step: 'asset-probe', atMs: 8, asset: 'non_spelling_content.js', assetVersion: '2026-12-07b', result: 'wrong-type', status: 200, durationMs: 23, url: 'https://private.example' }
    ];
    const out = await f.post(input('Please check the lesson', metadata(rows)));
    assert.equal(out.status, 201);
    const { jsonBody: report } = await f.detail(out.jsonBody.id);
    assert.deepEqual(report.serverMatches.map(e => e.reason), ['account-not-found', 'password-rejected', 'store-throttled']);
    assert.equal(report.serverMatches[2].batch, batch);
    assert.equal(report.diagnostics.events[5].requestId, undefined);
    assert.equal(report.diagnostics.events[2].exercises, 24);
    assert.equal(report.diagnostics.events[4].persisted, true);
    assert.equal(report.diagnostics.events[7].result, 'wrong-type');
    assert.doesNotMatch(JSON.stringify(report), /forged|not captured|private.example|serverReceipt/);
});

test('a concurrent save re-reads a legacy learner in the same partition and signs the actual result', async () => {
    const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
    const source = path.join(__dirname, 'api/src/functions/saveAnalytics.js');
    const row = {id:'fixture', _etag:'v1', analytics:[]};
    const events = [{type:'session', sessionType:'study', eventId:'session-fixture', timestamp:new Date().toISOString()}];
    let handler, written, attempt = 0, readCount = 0;
    const container = {
        items: {
            query: () => ({fetchAll: async () => ({resources:[structuredClone(row)]})}),
            upsert: async () => ({})
        },
        item(id, partition) {
            assert.equal(id, 'fixture');
            assert.equal(partition, undefined);
            return {
                read: async () => {readCount++; return {resource:{...structuredClone(row), _etag:'v2'}}},
                replace: async (doc, options) => {
                    assert.equal(options.accessCondition.condition, attempt ? 'v2' : 'v1');
                    if (!attempt++) throw Object.assign(new Error('Precondition failed'), {code:412});
                    written = doc; return {};
                }
            };
        }
    };
    const scopedRequire = require('node:module').createRequire(source);
    vm.runInNewContext(fs.readFileSync(source, 'utf8'), {
        module:{exports:{}},
        require(name) {
            if (name === '@azure/functions') return {app:{http: (name, spec) => {handler = spec.handler;}}};
            if (name === './shared/validateApiKey') return {validateApiKey: () => true};
            if (name === './shared/db') return {getContainer: () => container};
            if (name === './shared/auth') return {claims: () => ({token:{sub:'fixture'}}),matches:(token,user)=>token.sub===user.id};
            return scopedRequire(name);
        }
    });
    const batch = 'a'.repeat(20);
    const result = await handler({headers:new Headers(), json:async()=>({events, diagnosticBatch:batch})}, {log(){},warn(){},error(){}});
    assert.equal(result.status, 200);
    assert.equal(readCount, 1);
    assert.equal(written.analytics.length, 1);
    assert.equal(result.jsonBody.addedEventIds.join(','), 'session-fixture');
    assert.equal(result[core.diagnosticReason], 'persisted');
    assert.equal(result[core.diagnosticBatch], batch);
});

test('practice at report open is bounded, optional and projected without any raw learner data', () => {
    const point = { screen:'studyModeOverlay', activity:'study', round:'D', exercise:'findAndFix',
        position:2, book:'PU1', unit:8, page:97, id:'F7' };
    const valid = { current:point, lastCompleted:{ ...point, atMs:310 }, entry:{mode:'study',result:'restored',atMs:122},
        foreground:true, lastHiddenMs:159, lastReturnMs:212, atMs:500, microphone:'denied', recognizer:'ready',
        recognizerPct:100, grader:'loading', graderPct:23, completion:'queued', completionActivity:'study', queuedSessions:1 };
    const malicious = { ...valid, current:{...point, answer:'raw', input:'raw', key:'raw', url:'raw'},
        lastCompleted:{...valid.lastCompleted, accountId:'raw'}, entry:{...valid.entry, runId:'raw'},
        lastExit:{screen:'<raw>', activity:'raw', exercise:'raw', position:1e6, book:'raw', unit:-1, page:4000, id:'M2 raw', round:'E4'},
        audio:'raw', eventId:'raw', recorder:'raw', token:'raw' };
    const project = d => core.sanitize(input('Practice stopped', d), signKey, now).report.diagnostics;
    assert.deepEqual(project({...metadata([]), practice:malicious, startupRetried:true}),
        {...metadata([]), practice:valid, startupRetried:true});
    assert.deepEqual(project({...metadata([]), practice:{microphone:['denied'], recognizerPct:101, graderPct:-1,
        entry:{mode:'study',result:'raw'}, completion:1, queuedSessions:501, foreground:'yes'}, startupRetried:'1'}), metadata([]));
    assert.deepEqual(project(metadata([])), metadata([]));
    assert.equal(project(null), null);
});
