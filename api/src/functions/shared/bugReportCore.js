'use strict';
const crypto = require('node:crypto');
const DAY = 86400000;
const REPORT_TTL = 14 * 86400;
const categories = new Set(['sign-in', 'lesson', 'save', 'other']);
const steps = new Set(('page-start shell-ready sign-in-start sign-in-response sign-in-rejected sign-in-payload-invalid cached-profile lesson-ready lesson-content-ready lesson-content-missing runtime-ready startup-stalled study-open game-picker-open save-ack-complete save-ack-incomplete save-payload-invalid save-failed save-still-pending asset-load-failed app-script-error sign-in save-progress').split(' '));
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
function makeResponseReceipt(step, status, secret, now = Date.now()) {
    if (!requestSteps.has(step) || !keyFormat.test(secret || '') || !Number.isInteger(status) || status < 100 || status > 599) return '';
    const id = crypto.randomBytes(10).toString('hex');
    return id + '.' + now + '.' + sign(secret, ['response-v1', step, status, id, now].join(':'));
}
function readResponseReceipt(value, event, secret, now) {
    if (typeof value !== 'string' || !keyFormat.test(secret || '')) return null;
    const m = signedFormat.exec(value);
    if (!m || Number(m[2]) < now - DAY || Number(m[2]) > now + 60000) return null;
    const expected = sign(secret, ['response-v1', event.step, event.status, m[1], m[2]].join(':'));
    if (!keyEqual(m[3], expected)) return null;
    return { requestId: m[1], step: event.step, status: event.status, respondedAt: new Date(Number(m[2])).toISOString() };
}
function description(value) {
    return value.trim().replace(/https?:\/\/[^\s]+/gi, '[link removed]')
        .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[email removed]')
        .replace(/\+?\d(?:[\s().-]*\d){7,}\b/g, '[number removed]')
        .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, '[token removed]')
        .replace(/(?:password|passcode|token|密码|验证码)\s*[:=：]\s*[^\s，。；,;]+/gi, '[credential removed]');
}
function sanitize(input, secret, now = Date.now()) {
    if (!input || typeof input.submissionId !== 'string' || !/^[a-f0-9]{32}$/.test(input.submissionId) ||
        !categories.has(input.category) || typeof input.description !== 'string' || input.description.length > 500) return null;
    const text = description(input.description);
    const serverMatches = [];
    const result = { category: input.category, description: text, diagnostics: null, serverMatches };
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
            if (row.step === 'app-script-error' || row.step === 'asset-load-failed') {
                if (typeof row.asset !== 'string' || !/^(?=.{1,120}$)(?:[\w-]+\/)*[\w.-]+\.(?:js|css)$/.test(row.asset)) return null;
                e.asset = row.asset;
                if (row.step === 'app-script-error') {
                    if (!errorTypes.has(row.errorType) || !count(row.line)) return null;
                    e.errorType = row.errorType; e.line = row.line;
                }
            }
            events.push(e);
        }
        result.diagnostics = { version: d.version, os: d.os, browser: d.browser, serviceWorkerControlled: d.serviceWorkerControlled, events };
    }
    // Receipt is stable across a retry and contains no student/installation identifier.
    return { id: 'BB-' + crypto.createHash('sha256').update('report-v1:' + input.submissionId).digest('hex').slice(0, 20).toUpperCase(),
        hash: crypto.createHash('sha256').update(JSON.stringify({ category: result.category, description: text,
            // Use the supplied receipt only as part of this digest so a later expiry does not break an otherwise identical retry.
            diagnostics: input.diagnostics })).digest('hex'), report: result };
}
function indexRow(r) {
    return { id: r.id, receivedAt: r.receivedAt, category: r.category, version: r.diagnostics?.version || null,
        hasDiagnostics: !!r.diagnostics, matchedRequests: r.serverMatches?.length || 0 };
}
function detailRow(r) {
    return { id: r.id, receivedAt: r.receivedAt, category: r.category, description: r.description, diagnostics: r.diagnostics, serverMatches: r.serverMatches };
}
module.exports = { DAY, REPORT_TTL, receiptId, keyFormat, dateFormat, keyEqual, makeResponseReceipt, sanitize, indexRow, detailRow };
