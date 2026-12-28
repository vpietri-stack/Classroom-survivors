'use strict';
const { app } = require('@azure/functions');
const { CosmosClient } = require('@azure/cosmos');
const auth = require('./shared/auth');
const core = require('./shared/bugReportCore');
const { getContainer } = require('./shared/db');

const PK = 'feedback';
const MAX_BYTES = 16000;
const MAX_DAILY = 100;
const utcDay = t => new Date(t).toISOString().slice(0, 10);
const statusOf = error => Number(error?.code || error?.statusCode);
function response(status, jsonBody, extra = {}) {
    return { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...extra }, jsonBody };
}
async function readJson(req) {
    const length = req.headers.get('content-length');
    if (length && Number(length) > MAX_BYTES) return { error: 413 };
    if (req.body && typeof req.body.getReader === 'function') {
        const reader = req.body.getReader(), chunks = [];
        let size = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > MAX_BYTES) { await reader.cancel().catch(() => {}); return { error: 413 }; }
            chunks.push(Buffer.from(value));
        }
        return { data: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
    }
    const text = await req.text();
    if (Buffer.byteLength(text) > MAX_BYTES) return { error: 413 };
    return { data: JSON.parse(text) };
}
function makeStore(c, maxDaily = MAX_DAILY) {
    async function read(id) {
        try { return (await c.item(id, PK).read()).resource || null; }
        catch (error) { if (statusOf(error) === 404) return null; throw error; }
    }
    return {
        async insert({ id, hash, report }, now) {
            const budgetId = 'budget-' + utcDay(now);
            const receivedAt = new Date(now).toISOString();
            const doc = { id, pk: PK, kind: 'report', hash, receivedAt, sortKey: receivedAt + '/' + id, ttl: core.REPORT_TTL, ...report };
            for (let attempt = 0; attempt < 4; attempt++) {
                const duplicate = await read(id);
                if (duplicate) return duplicate.hash === hash ? 'duplicate' : 'conflict';
                const prior = await read(budgetId);
                if (prior && prior.count >= maxDaily) return 'full';
                if (prior && (typeof prior._etag !== 'string' || !Number.isInteger(prior.count))) throw new Error('Invalid quota document');
                const budget = { id: budgetId, pk: PK, kind: 'budget', count: (prior?.count || 0) + 1, ttl: 2 * 86400 };
                const operations = [
                    { operationType: 'Create', resourceBody: doc },
                    prior ? { operationType: 'Replace', id: budgetId, ifMatch: prior._etag, resourceBody: budget }
                        : { operationType: 'Create', resourceBody: budget }
                ];
                try {
                    const result = await c.items.batch(operations, PK);
                    const codes = (result.result || []).map(item => item.statusCode);
                    if (codes.length === 2 && codes.every(s => s >= 200 && s < 300)) return 'created';
                    if (![409, 412].includes(Number(result.code)) && !codes.some(s => s === 409 || s === 412)) {
                        throw new Error('Could not store report batch');
                    }
                } catch (error) {
                    if (![409, 412].includes(statusOf(error))) throw error;
                }
            }
            return 'busy';
        },
        read,
        async list(since, before) {
            const sql = { query: 'SELECT TOP 26 c.id,c.receivedAt,c.category,c.diagnostics.version AS version, ' +
                    'IS_OBJECT(c.diagnostics) AS hasDiagnostics, ARRAY_LENGTH(c.serverMatches) AS matchedRequests,c.followUp.mode AS followUpMode,c.sortKey FROM c ' +
                    'WHERE c.kind = @kind AND c.sortKey >= @from AND c.sortKey < @to ORDER BY c.sortKey DESC',
                parameters: [{ name: '@kind', value: 'report' }, { name: '@from', value: since }, { name: '@to', value: before }] };
            const { resources } = await c.items.query(sql, { partitionKey: PK, maxItemCount: 26 }).fetchAll();
            return { reports: resources.slice(0, 25).map(r => ({
                id: r.id, receivedAt: r.receivedAt, category: r.category, version: r.version || null,
                hasDiagnostics: r.hasDiagnostics === true, matchedRequests: r.matchedRequests || 0,
                ...(r.followUpMode ? { followUpMode: r.followUpMode } : {})
            })), before: resources.length > 25 ? resources[24].sortKey : null };
        }
    };
}
function settings() {
    return { enabled: process.env.BANBAN_RPT_ENABLED === 'true', origin: process.env.BANBAN_RPT_ORIGIN,
        readKey: process.env.BANBAN_RPT_READ_KEY, signKey: process.env.BANBAN_RPT_SIGN_KEY };
}
let store;
function getStore() {
    if (!store) {
        const endpoint = process.env.BANBAN_RPT_COSMOS_ENDPOINT;
        const key = process.env.BANBAN_RPT_COSMOS_KEY;
        const database = process.env.BANBAN_RPT_COSMOS_DB;
        const container = process.env.BANBAN_RPT_COSMOS_CONTAINER;
        if (!endpoint || !key || !database || !/^banban_bug_reports(?:_preview|_test)?$/.test(container || '')) {
            throw new Error('Bug report storage is not configured');
        }
        const client = new CosmosClient({ endpoint, key,
            connectionPolicy: { requestTimeout: 4000, retryOptions: { maxRetryAttemptCount: 0, maxWaitTimeInSeconds: 0 } } });
        store = makeStore(client.database(database).container(container));
    }
    return store;
}
async function findReporter(id) {
    const { resources } = await getContainer().items.query({
        query: 'SELECT TOP 2 c.id,c.role,c.fullName,c.classTime,c.classGroups,c.sessionRevision,c.needsPasswordChange FROM c WHERE c.id = @id AND NOT IS_DEFINED(c.type)',
        parameters: [{ name: '@id', value: id }]
    }, { maxItemCount: 2 }).fetchAll();
    return resources.length===1 ? resources[0] : null;
}
function makeHandler({ get = getStore, config = settings, now = Date.now, sessionSecret = auth.SESSION_SECRET, reporterLookup = findReporter, identify = auth.identity } = {}) {
    return async (req, context) => {
        const cfg = config(), time = now();
        if (!cfg.enabled || !cfg.origin || !core.keyFormat.test(cfg.signKey || '')) return response(404, { error: 'Report service disabled' });
        const origin = req.headers.get('origin');
        if (origin && origin !== cfg.origin) return response(403, { error: 'Forbidden' });
        const id = req.params?.reportId;
        try {
            if (req.method === 'POST' && !id) {
                if (origin !== cfg.origin || req.headers.has('x-banban-triage-key')) return response(403, { error: 'Forbidden' });
                if (!/^application\/json\s*(?:;|$)/i.test(req.headers.get('content-type') || '')) return response(415, { error: 'Expected JSON' });
                let body;
                try { body = await readJson(req); } catch { return response(400, { error: 'Invalid JSON' }); }
                if (body.error) return response(body.error, { error: 'Report too large' });
                const input = core.sanitize(body.data, cfg.signKey, time);
                if (!input) return response(400, { error: 'Invalid report' });
                if (body.data.followUp?.mode === 'account') {
                    const student = auth.verifyTokenString(req.headers.get('x-auth-token'), sessionSecret());
                    if (!student?.sub || student.role !== 'student') return response(401, { error: 'Student sign-in needed for follow-up' });
                    const profile = await reporterLookup(student.sub);
                    if (!auth.matches(student,profile)) {
                        return response(401, { error: 'Student sign-in needed for follow-up' });
                    }
                    core.attachReporter(input, profile);
                }
                const outcome = await get().insert(input, time);
                if (outcome === 'full') {
                    const tomorrow = Date.parse(utcDay(time + core.DAY) + 'T00:00:00Z');
                    return response(429, { error: 'Daily report limit reached' }, { 'Retry-After': String(Math.ceil((tomorrow - time) / 1000)) });
                }
                if (outcome === 'conflict') return response(409, { error: 'Submission changed; open a new report' });
                if (outcome === 'busy') return response(503, { error: 'Please retry' }, { 'Retry-After': '5' });
                return response(outcome === 'created' ? 201 : 200, { id: input.id, ...(input.report.followUp ? { followUpAttached: true } : {}) });
            }
            if (req.method !== 'GET') return response(405, { error: 'Method not allowed' });
            // App-wide reports are not scoped to a learner, so BM/student tokens do not open this inbox.
            const appToken = auth.verifyTokenString(req.headers.get('x-auth-token'), sessionSecret());
            const service = !origin && !core.keyEqual(cfg.readKey, cfg.signKey) && core.keyEqual(req.headers.get('x-banban-triage-key'), cfg.readKey);
            if (!service && !(appToken?.sub && appToken.role === 'admin' && auth.matches(appToken,await identify(appToken.sub)))) return response(403, { error: 'Forbidden' });
            if (id) {
                if (!core.receiptId.test(id)) return response(400, { error: 'Invalid receipt' });
                const r = await get().read(id);
                if (!r || r.kind !== 'report' || Date.parse(r.receivedAt) <= time - core.REPORT_TTL * 1000) return response(404, { error: 'Report not found' });
                return response(200, core.detailRow(r));
            }
            const since = req.query.get('since');
            const before = req.query.get('before');
            const min = new Date(time - core.REPORT_TTL * 1000).toISOString();
            if ((since && (!core.dateFormat.test(since) || !Number.isFinite(Date.parse(since)))) ||
                (before && (!core.dateFormat.test(before.slice(0, 24)) || before[24] !== '/' || !core.receiptId.test(before.slice(25))))) {
                return response(400, { error: 'Invalid filter' });
            }
            return response(200, await get().list(since && since > min ? since : min, before || '~'));
        } catch (error) {
            context?.warn?.('Bug report store unavailable', statusOf(error) || 'internal');
            return response(503, { error: 'Report store unavailable' });
        }
    };
}
const handler = makeHandler();
app.http('bugReports', { route: 'bugReports/{reportId?}', methods: ['GET', 'POST'], authLevel: 'anonymous', handler });
module.exports = { makeHandler, makeStore };
