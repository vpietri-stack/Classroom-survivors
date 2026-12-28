'use strict';
const crypto = require('node:crypto');
const DAY = 86400000;
const REPORT_TTL = 14 * 86400;
const categories = new Set(['sign-in', 'lesson', 'save', 'other']);
const steps = new Set(('page-start shell-ready sign-in-start sign-in-response sign-in-rejected sign-in-payload-invalid cached-profile lesson-ready lesson-content-ready lesson-content-missing runtime-ready startup-stalled study-open game-picker-open save-ack-complete save-ack-incomplete save-payload-invalid save-failed save-still-pending asset-load-failed app-script-error sign-in save-progress save-send save-result asset-probe').split(' '));
const outcomes = {
    'sign-in': ['account-not-found', 'password-rejected', 'session-invalid', 'session-expired', 'server-error', 'access-rejected'],
    'save-progress': ['session-invalid', 'session-expired', 'account-not-found', 'invalid-batch', 'persisted', 'store-conflict', 'store-throttled', 'store-error', 'access-rejected']
};
const diagnosticReason = Symbol('internal BanBan diagnostic reason');
const diagnosticBatch = Symbol('internal BanBan diagnostic batch');
const batchFormat = /^[a-f0-9]{20}$/;
function withReason(response, reason, batch) {
    return { ...response, [diagnosticReason]: reason, [diagnosticBatch]: batch };
}
const requestSteps = new Set(['sign-in', 'save-progress']);
const errorTypes = new Set(['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'URIError']);
const receiptId = /^BB-[0-9A-F]{20}$/;
const keyFormat = /^[A-Fa-f0-9]{64}$/;
const dateFormat = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const signedFormat = /^([a-f0-9]{20})\.([0-9]{13})\.([a-f0-9]{64})$/;
function count(n) { return Number.isInteger(n) && n >= 0 && n <= 2147483647; }
function keyEqual(a, b) {
    return typeof a === 'string' && typeof b === 'string' && keyFormat.test(a) && keyFormat.test(b) &&
        crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
function sign(secret, data) { return crypto.createHmac('sha256', Buffer.from(secret, 'hex')).update(data).digest('hex'); }
function makeResponseReceipt(step, status, secret, now = Date.now(), reason, batch) {
    if (!requestSteps.has(step) || !keyFormat.test(secret || '') || !Number.isInteger(status) || status < 100 || status > 599) return '';
    const id = crypto.randomBytes(10).toString('hex');
    const known = outcomes[step].includes(reason);
    const payload = known && step === 'save-progress' && batchFormat.test(batch || '')
        ? ['response-v3', step, status, id, now, reason, batch]
        : known ? ['response-v2', step, status, id, now, reason] : ['response-v1', step, status, id, now];
    // Same length/format across all reasons. The browser cannot read or test
    // the reason; only report intake with the secret can verify it.
    return id + '.' + now + '.' + sign(secret, payload.join(':'));
}
function readResponseReceipt(value, event, secret, now) {
    if (typeof value !== 'string' || !keyFormat.test(secret || '')) return null;
    const m = signedFormat.exec(value);
    if (!m || Number(m[2]) < now - DAY || Number(m[2]) > now + 60000) return null;
    const expected = sign(secret, ['response-v1', event.step, event.status, m[1], m[2]].join(':'));
    const base = { requestId: m[1], step: event.step, status: event.status, respondedAt: new Date(Number(m[2])).toISOString() };
    if (keyEqual(m[3], expected)) return base;
    if (event.step === 'save-progress' && event.batch) {
        const reason = outcomes[event.step].find(code => keyEqual(m[3],
            sign(secret, ['response-v3', event.step, event.status, m[1], m[2], code, event.batch].join(':'))));
        if (reason) return { ...base, reason, batch: event.batch };
    }
    const reason = (outcomes[event.step] || []).find(code => keyEqual(m[3],
        sign(secret, ['response-v2', event.step, event.status, m[1], m[2], code].join(':'))));
    return reason ? { ...base, reason } : null;
}
function description(value) {
    return value.trim().replace(/\b[A-F0-9]{4}(?:[\s-]?[A-F0-9]{4}){5}\b/gi, '[reset code removed]')
        .replace(/https?:\/\/[^\s]+/gi, '[link removed]')
        .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[email removed]')
        .replace(/\+?\d(?:[\s().-]*\d){7,}\b/g, '[number removed]')
        .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, '[token removed]')
        .replace(/(?:password|passcode|token|密码|验证码)\s*[:=：]\s*[^\s，。；,;]+/gi, '[credential removed]');
}
// The optional identity is separate from diagnostics. Manual details are not verified.
function manualFollowUp(value) {
    const name = typeof value.name === 'string' ? value.name.trim() : '';
    const classTime = typeof value.classTime === 'string' ? value.classTime.trim() : '';
    if (name.length < 1 || name.length > 60 || !/^[\p{L}\p{M}][\p{L}\p{M} .·'’\-]*$/u.test(name)
        || classTime.length > 50 || !/^[\p{L}\p{M}\d :：().·/()\-]*$/u.test(classTime)
        || /(?:\d[\s().-]*){7}/.test(classTime)) return null;
    return { mode: 'manual', name, classTime };
}
function attachReporter(input, profile) {
    const classTimes = [...new Set([profile.classTime, ...(Array.isArray(profile.classGroups) ? profile.classGroups.map(g => g?.classTime) : [])]
        .filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 50)))].slice(0, 8);
    input.report.followUp = { mode: 'account', name: String(profile.fullName || '').trim().slice(0, 120), classTimes };
    // Keep retries stable if a teacher updates the display name/class while the form is open.
    input.hash = crypto.createHash('sha256').update(JSON.stringify([input.hash, profile.id])).digest('hex');
}
const startupStages = new Set(['page-start', 'shell-ready', 'sign-in-start', 'sign-in-response', 'cached-profile',
    'runtime-ready', 'lesson-ready', 'lesson-content-ready', 'lesson-content-missing']);
const assetPath = /^(?=.{1,120}$)(?:[\w-]+\/)*[\w.-]+\.(?:js|css)$/;
// A practice snapshot is optional even on a new client. Project every leaf
// independently so unknown model stages or a partial boot cannot discard the
// report. Never store a client object, exercise key, prompt or response here.
function practiceContext(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return;
    const out = {};
    const pick = (to, from, key, values) => { if (values.includes(from[key])) to[key] = from[key]; };
    const integer = (to, from, key, max = 2147483647, min = 0) => {
        if (count(from[key]) && from[key] >= min && from[key] <= max) to[key] = from[key];
    };
    const modes = ['study','game'], activities = ['study','uno','gomoku','vampireSurvivors','towerDefense'];
    const stages = ['idle','loading','preparing','ready','error','unsupported'];
    const screens = ['study-resume-dialog','game-resume-dialog','preview-notes-overlay','studyModeOverlay','study-complete',
        'spellingGame','wordRecGame','grammarGame','sentenceMatchGame','gameOverScreen','gomokuGameOverScreen',
        'unoGameOverScreen','tdGameOverScreen','gameSelectionOverlay','step-greeting','startScreen',
        'profileSelectionOverlay','loginOverlay','studentBootStatus','game','unknown'];
    for (const key of ['current','lastCompleted','lastExit']) {
        const value = p[key], point = {};
        if (!value || typeof value !== 'object') continue;
        pick(point, value, 'screen', screens);
        pick(point, value, 'activity', [...activities, 'game']);
        pick(point, value, 'exercise', ['wordRecognition','wordScramble','handwriting','sentenceScramble','sentenceMatch',
            'findAndFix','missingWord','spelling','handwritingAssisted','listenRepeat','missingLetters']);
        pick(point, value, 'book', ['PU1','PU2','PU3','Think0','Think1','Think2','Phonics1','Act3']);
        if (typeof value.round === 'string' && /^[A-F][1-3]?$/.test(value.round)) point.round = value.round;
        if (typeof value.id === 'string' && /^[FM]\d{1,3}$/.test(value.id)) point.id = value.id;
        integer(point, value, 'unit', 99);
        integer(point, value, 'page', 999);
        integer(point, value, 'position', 9999, 1);
        integer(point, value, 'atMs');
        if (Object.keys(point).length) out[key] = point;
    }
    if (p.entry && modes.includes(p.entry.mode) && ['fresh','requested','restored','failed','unavailable','cancelled'].includes(p.entry.result)) {
        out.entry = { mode:p.entry.mode, result:p.entry.result };
        integer(out.entry, p.entry, 'atMs');
    }
    for (const key of ['atMs','lastHiddenMs','lastReturnMs']) integer(out, p, key);
    if (typeof p.foreground === 'boolean') out.foreground = p.foreground;
    pick(out, p, 'microphone', ['unknown','prompt','granted','denied','opened','unsupported']);
    pick(out, p, 'recorder', ['idle','starting','recording','busy']);
    for (const key of ['recognizer','grader']) {
        pick(out, p, key, stages);
        integer(out, p, key + 'Pct', 100);
    }
    integer(out, p, 'queuedSessions', 500);
    pick(out, p, 'completion', ['queued','confirmed','unconfirmed']);
    pick(out, p, 'completionActivity', activities);
    if (Object.keys(out).length) return out;
}
function sanitize(input, secret, now = Date.now()) {
    if (!input || typeof input.submissionId !== 'string' || !/^[a-f0-9]{32}$/.test(input.submissionId) ||
        !categories.has(input.category) || typeof input.description !== 'string' || input.description.length > 500) return null;
    const text = description(input.description);
    if (!text) return null;
    const serverMatches = [];
    const result = { category: input.category, description: text, diagnostics: null, serverMatches };
    let followUp = null;
    if (input.followUp != null) {
        if (input.followUp.mode === 'account') followUp = { mode: 'account' };
        else if (input.followUp.mode === 'manual') {
            followUp = manualFollowUp(input.followUp);
            if (!followUp) return null;
            result.followUp = followUp;
        } else return null;
    }
    if (input.diagnostics !== null) {
        const d = input.diagnostics;
        if (!d || typeof d.version !== 'string' || !/^(?:unknown|20\d\d-\d\d-\d\d[a-z]{0,4})$/.test(d.version) ||
            typeof d.browser !== 'string' || !/^(?:unknown|(?:MicroMessenger|HuaweiBrowser|EdgA?|Chrome|CriOS|Firefox|FxiOS|Safari)\/[\d.]{1,28})$/i.test(d.browser) ||
            typeof d.os !== 'string' || !/^(?:unknown|(?:Android |Windows NT |(?:iPhone|CPU) OS |Mac OS X )[\d_.]{1,28})$/i.test(d.os) ||
            typeof d.serviceWorkerControlled !== 'boolean' || !Array.isArray(d.events) || d.events.length > 32) return null;
        const events = [];
        for (const row of d.events) {
            if (!row || !steps.has(row.step) || !count(row.atMs)) return null;
            const e = { step: row.step, atMs: row.atMs };
            if (row.step === 'startup-stalled') {
                if (startupStages.has(row.stage)) e.stage = row.stage;
                if (count(row.durationMs)) e.durationMs = Math.min(row.durationMs, 120000);
                if (count(row.pendingAssetCount)) e.pendingAssetCount = Math.min(row.pendingAssetCount, 300);
                if (Array.isArray(row.pendingAssets)) {
                    e.pendingAssets = [...new Set(row.pendingAssets.slice(0, 4)
                        .filter(a => typeof a === 'string' && assetPath.test(a)))];
                }
            }
            if (['save-send', 'save-result', 'save-progress'].includes(row.step)
                && typeof row.batch === 'string' && batchFormat.test(row.batch)) e.batch = row.batch;
            if (row.step === 'save-send' || row.step === 'save-result') {
                const fields = row.step === 'save-send' ? ['queued', 'sessions', 'exercises', 'bytes'] : ['queued', 'added', 'duplicate'];
                for (const k of fields) if (count(row[k])) e[k] = Math.min(row[k], k === 'bytes' ? 16_777_216 : 500);
                if (row.step === 'save-send' && typeof row.keepalive === 'boolean') e.keepalive = row.keepalive;
                if (row.step === 'save-result') {
                    if (['confirmed', 'incomplete-ack', 'invalid-ack', 'retry-pending'].includes(row.result)) e.result = row.result;
                    if (typeof row.persisted === 'boolean') e.persisted = row.persisted;
                }
            }
            if (requestSteps.has(row.step)) {
                if (!['http', 'pending', 'aborted', 'no-response'].includes(row.outcome) || !count(row.durationMs)) return null;
                e.outcome = row.outcome; e.durationMs = row.durationMs;
                if (e.outcome === 'http') {
                    if (!Number.isInteger(row.status) || row.status < 100 || row.status > 599) return null;
                    e.status = row.status;
                    if (typeof row.serverReceipt === 'string') {
                        const match = readResponseReceipt(row.serverReceipt, e, secret, now);
                        if (match) { e.requestId = match.requestId; serverMatches.push(match); }
                    }
                }
            }
            if (['app-script-error', 'asset-load-failed', 'asset-probe'].includes(row.step)) {
                if (typeof row.asset !== 'string' || !/^(?=.{1,120}$)(?:[\w-]+\/)*[\w.-]+\.(?:js|css)$/.test(row.asset)) return null;
                e.asset = row.asset;
                if (typeof row.assetVersion === 'string' && /^20\d\d-\d\d-\d\d[a-z]{0,4}$/.test(row.assetVersion)) e.assetVersion = row.assetVersion;
                if (row.step === 'asset-probe') {
                    if (['ok', 'http-error', 'wrong-type', 'timeout', 'no-response'].includes(row.result)) e.result = row.result;
                    if (count(row.durationMs)) e.durationMs = row.durationMs;
                    if (Number.isInteger(row.status) && row.status >= 100 && row.status <= 599) e.status = row.status;
                }
                if (row.step === 'app-script-error') {
                    if (!errorTypes.has(row.errorType) || !count(row.line)) return null;
                    e.errorType = row.errorType; e.line = row.line;
                }
            }
            events.push(e);
        }
        result.diagnostics = { version: d.version, os: d.os, browser: d.browser, serviceWorkerControlled: d.serviceWorkerControlled, events };
        const practice = practiceContext(d.practice);
        if (practice) result.diagnostics.practice = practice;
        if (d.startupRetried === true) result.diagnostics.startupRetried = true;
    }
    // Receipt is stable across a retry and contains no student/installation identifier.
    return { id: 'BB-' + crypto.createHash('sha256').update('report-v1:' + input.submissionId).digest('hex').slice(0, 20).toUpperCase(),
        hash: crypto.createHash('sha256').update(JSON.stringify({ category: result.category, description: text,
            // Use the supplied receipt only as part of this digest so a later expiry does not break an otherwise identical retry.
            diagnostics: input.diagnostics, ...(followUp ? { followUp } : {}) })).digest('hex'), report: result };
}
function indexRow(r) {
    return { id: r.id, receivedAt: r.receivedAt, category: r.category, version: r.diagnostics?.version || null,
        hasDiagnostics: !!r.diagnostics, matchedRequests: r.serverMatches?.length || 0,
        ...(r.followUp?.mode ? { followUpMode: r.followUp.mode } : {}) };
}
function detailRow(r) {
    return { id: r.id, receivedAt: r.receivedAt, category: r.category, description: r.description, diagnostics: r.diagnostics, serverMatches: r.serverMatches,
        ...(r.followUp ? { followUp: r.followUp } : {}) };
}
module.exports = { DAY, REPORT_TTL, receiptId, keyFormat, dateFormat, keyEqual, makeResponseReceipt, diagnosticReason, diagnosticBatch, batchFormat, withReason, sanitize, attachReporter, indexRow, detailRow };
