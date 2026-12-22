// Separate from incident recording. Only the signed-in student receives their own eligibility.
const { randomUUID } = require('crypto');
const DAY = 86400000;
const scope = process.env.COSMOS_CONTAINER_NAME || 'Students';
const partition = '_compatibility_' + scope;
const reportType = 'compatibility_summary';
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
const reply = (status, jsonBody) => ({ status, headers: { 'Cache-Control': 'no-store' }, jsonBody });
const bad = () => reply(400, { error: 'Invalid compatibility request.' });
const conflict = () => reply(409, { error: 'The rollout changed. Refresh before continuing.' });

async function policy(container) {
    try { return (await container.item('rollout', partition).read()).resource || null; }
    catch (error) { if (error.code === 404) return null; throw error; }
}

function eligible(plan, id) {
    if (!plan || plan.stopped || !(Date.parse(plan.endsAt) > Date.now()) || plan.excluded.includes(id)) return false;
    return plan.phase === 'all' || (plan.phase === 'pilot' && plan.pilot.includes(id));
}

function studentConfig(plan, id, version = 2) {
    return eligible(plan, id) && version >= (plan.probeVersion || 1) ? { trial: plan.trial, endsAt: plan.endsAt } : null;
}

const options = {
    system: ['Android', 'HarmonyOS', 'iPadOS', 'iOS', 'Windows', 'macOS', 'Other'],
    browser: ['WeChat', 'Huawei', 'Xiaomi', 'QQ', 'QQ app', 'Baidu', 'Quark', 'UC', 'OPPO', 'Vivo', 'Honor', 'Samsung', '360', 'ArkWeb', 'Edge', 'Firefox', 'Safari', 'Chromium', 'WebView', 'Other'],
    layout: ['portrait', 'landscape'],
    install: ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay', 'prompt available', 'browser'],
    graphics: ['WebGL 2', 'WebGL 1', 'unavailable', 'deferred'],
    micPermission: ['granted', 'prompt', 'denied', 'unknown'],
    reload: ['reload', 'navigate', 'back_forward', 'other']
};
const flags = ['touch', 'conflictingPlatform', 'wasm', 'worker', 'cache', 'indexedDB', 'localStorage',
    'serviceWorker', 'microphone', 'micUsed', 'speechReady', 'longTaskSupport', 'discarded', 't1', 'practiceSeen',
    'sameVisit','promptSeen','restored','desktopHint','webviewHint','graphicsCached'];
const measures = ['width','height','freeMB','startupMs','slowestRequestMs','requests','networkErrors',
    'resourceErrors','saveFailures','missingAcks','saves','longTasks','worstTaskMs','contextLosses',
    'speechMs','speechChecks','speechLoadMs','speechNetworkKB','speechCachedKB','probeMs','scriptErrors',
    'speechErrors','observedSeconds','osMajor','browserMajor','probeVersion',
    'shellMs','beforeLoginMs','signInMs','greetingMs','startupHiddenMs','startupVisibleMs','hiddenSeconds',
    'frameSamples','frameSlow50','frameMedianMs','worstFrameMs',
    'authFailures','profileFailures','speechApiFailures','otherApiFailures',
    'transportErrors','throttled','accessErrors','serverErrors','clientErrors',
    'graderLoadMs','graderNetworkKB','graderCachedKB','graderErrors','preparationErrors','assessmentErrors',
    'workerTimeouts','micBlocked','micUnavailable','uiTimeout','notReady','busySpeech','otherSpeech',
    'filteredText','filteredAudio','unassessed'];

function sanitize(input) {
    if (!input || typeof input !== 'object') return null;
    const result = {};
    for (const [key, allowed] of Object.entries(options)) {
        if (!allowed.includes(input[key])) return null;
        result[key] = input[key];
    }
    for (const key of flags) {
        if (typeof input[key] === 'boolean') result[key] = input[key];
    }
    if (['unobserved','already ready','loading','ready','timeout','failed'].includes(input.speechLoadState))
        result.speechLoadState = input.speechLoadState;
    if (['idle','loading','preparing','ready','error'].includes(input.graderState)) result.graderState = input.graderState;
    for (const key of measures) {
        if (Number.isSafeInteger(input[key]) && input[key] >= 0) result[key] = Math.min(input[key], 10000000);
    }
    return result;
}

async function reports(container, trial) {
    if (!trial) return [];
    const { resources } = await container.items.query({
        query: 'SELECT c.studentId,c.browserId,c.sample,c.updatedAt,c.day,c.stage FROM c WHERE c.type=@type AND c.trial=@trial AND c.environment=@scope',
        parameters: [{ name: '@type', value: reportType }, { name: '@trial', value: trial }, { name: '@scope', value: scope }]
    }, { maxDegreeOfParallelism: 1 }).fetchAll();
    return resources;
}

async function submit(container, plan, studentId, body) {
    if (!eligible(plan, studentId) || plan.trial !== body.trial) return reply(200, { accepted: false });
    const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    if (day !== body.day || typeof body.browserId !== 'string' || !/^[a-f0-9]{24}$/.test(body.browserId)
        || ![1, 2].includes(body.stage)) return bad();
    const sample = sanitize(body.sample);
    if (!sample || (body.stage === 2 && !sample.practiceSeen) || (plan.probeVersion === 2 && sample.probeVersion !== 2)) return bad();
    // Immutable slots bound writes even if a client keeps clearing its local storage.
    // A follow-up must match the profile in that day's first report.
    for (let slot = 0; slot < 6; slot++) {
        const key = ['compat', plan.trial, day, slot].join('_');
        const id = key + '_' + body.stage;
        const doc = { id, type: reportType, studentId, environment: scope, trial: plan.trial,
            browserId: body.browserId, stage: body.stage, day, sample, updatedAt: new Date().toISOString(), ttl: 14 * 86400 };
        if (body.stage === 1) {
            try { await container.items.create(doc); return reply(200, { accepted: true }); }
            catch (error) { if (error.code !== 409) throw error; }
        }
        let first;
        try { first = (await container.item(key + '_1', studentId).read()).resource; }
        catch (error) { if (error.code !== 404) throw error; }
        if (!first) return reply(409, { error: 'First report unavailable.' });
        if (first.browserId !== body.browserId) continue;
        if (body.stage === 2) {
            try { await container.items.create(doc); }
            catch (error) { if (error.code !== 409) throw error; }
        }
        return reply(200, { accepted: true });
    }
    return reply(200, { accepted: false });
}

// Shared by the authenticated admin action and the private deployment operator.
async function expandReviewedPilot(container, revision) {
    const plan = await policy(container);
    if (!plan || plan._etag !== revision || plan.phase !== 'pilot' || plan.stopped ||
        plan.pilot.length !== 5 || new Set(plan.pilot).size !== 5) return conflict();
    const received = new Set((await reports(container, plan.trial)).filter(r =>
        r.stage === 2 && r.sample?.practiceSeen === true).map(r => r.studentId));
    if (!plan.pilot.every(id => received.has(id) && !plan.excluded.includes(id)))
        return reply(409, { error: 'Five participating students must each have a follow-up.' });
    const now = Date.now();
    const next = { ...plan, phase: 'all', trial: randomUUID(), probeVersion: 2,
        startedAt: new Date(now).toISOString(), endsAt: new Date(now + 14 * DAY).toISOString() };
    try {
        await container.item('rollout', partition).replace(next, { accessCondition: { type: 'IfMatch', condition: revision } });
    } catch (error) { if (error.code === 412) return conflict(); throw error; }
    return reply(200, { saved: true });
}

async function handle(container, request, token) {
    const admin = token.role === 'admin';
    if (!admin && (token.role !== 'student' || request.method !== 'POST')) return reply(403, { error: 'Forbidden' });
    const plan = await policy(container);
    if (request.method === 'GET') {
        return reply(200, { schema: 1, revision: plan?._etag || '', phase: plan?.phase || 'off',
            pilot: plan?.pilot || [], excluded: plan?.excluded || [], endsAt: plan?.endsAt, stopped: !!plan?.stopped,
            active: !!plan && !plan.stopped && Date.parse(plan.endsAt) > Date.now(),
            reports: await reports(container, plan?.trial) });
    }
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4096) return bad();
    let body;
    try { body = JSON.parse(raw); } catch { return bad(); }
    if (!body || typeof body !== 'object') return bad();
    if (!admin) return submit(container, plan, token.sub, body);
    if (body.revision !== (plan?._etag || '')) return conflict();
    const now = Date.now();
    const active = !!plan && !plan.stopped && Date.parse(plan.endsAt) > now;
    const excluded = plan?.excluded || [];
    let next;
    if (body.action === 'pilot') {
        if (active || !Array.isArray(body.ids) || body.ids.length !== 5 || new Set(body.ids).size !== 5 ||
            !body.ids.every(id => validId(id) && !excluded.includes(id))) return bad();
        next = { id: 'rollout', studentId: partition, type: 'compatibility_rollout', trial: randomUUID(),
            phase: 'pilot', pilot: body.ids, excluded, probeVersion: 2, endsAt: new Date(now + 7 * DAY).toISOString(), ttl: -1 };
    } else if (body.action === 'expand' && plan?.phase === 'pilot' && !plan.stopped && body.reviewed === true) {
        return expandReviewedPilot(container, body.revision);
    } else if (body.action === 'stop' && plan) {
        next = { ...plan, stopped: true };
    } else if (body.action === 'exclude' && plan && validId(body.id)) {
        next = { ...plan, excluded: [...new Set([...excluded, body.id])] };
    } else return bad();
    try {
        if (plan) await container.item('rollout', partition).replace(next, { accessCondition: { type: 'IfMatch', condition: plan._etag } });
        else await container.items.create(next);
    } catch (error) { if ([409, 412].includes(error.code)) return conflict(); throw error; }
    return reply(200, { saved: true });
}

module.exports = { policy, studentConfig, handle, expandReviewedPilot };
