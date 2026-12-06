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
function fixture(max = 100) {
    const cosmos = fakeCosmos(), cfg = { enabled: true, origin, signKey, readKey };
    let time = now;
    const service = { 'X-BanBan-Triage-Key': readKey };
    const handler = makeHandler({ get: () => makeStore(cosmos, max), config: () => cfg, now: () => time, sessionSecret: () => secret });
    const post = (body, headers) => handler(request({ method: 'POST', body, headers }));
    const list = query => handler(request({ query, headers: service }));
    const detail = id => handler(request({ id, headers: service }));
    return { cosmos, cfg, post, list, detail, handler, setTime: v => { time = v; }, service };
}
const input = (description = '', diagnostics = null) => ({
    submissionId: crypto.randomBytes(16).toString('hex'), category: 'sign-in', description, diagnostics
});
const metadata = events => ({ version: '2026-12-04d', browser: 'MicroMessenger/8.0', os: 'Android 14', serviceWorkerControlled: false, events });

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
    const r = await f.post(input('parent@example.com 密码：doNotSend https://example.com/private', metadata([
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
    assert.doesNotMatch(JSON.stringify(report), /parent@example|doNotSend|example\.com|serverReceipt|nope|password/);
    assert.equal((await f.post(input('', metadata(Array(33).fill({ step: 'page-start', atMs: 2 }))))).status, 400);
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
