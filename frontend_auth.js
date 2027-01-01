// API_BASE_URL is defined in config.js (loaded before this script)
const API_BASE = API_BASE_URL;
var authActiveUser = null;

// ---------------------------------------------------------------------------
// APP_VERSION — single source of truth for the deployment stamp. The deploy
// script (or a manual edit) bumps this on every release; index.html appends it
// as ?v=... to every <script> so a fresh deploy breaks the browser cache, and
// the service worker uses it to know when an update is available. Bump this
// whenever you ship a fix that frontend clients must pick up immediately
// (e.g. the July-2026 stale-token / cache freeze fix).
// ---------------------------------------------------------------------------
// 🔴 DEPLOY STAMP — MUST match "version" in version.json on EVERY deploy.
// The version watchdog (startVersionWatchdog) compares this to the live
// version.json; a mismatch means stale WeChat builds never self-heal or
// permanently nag. See DEPLOY_VERSION_STAMP.md. Bump BOTH together.
const APP_VERSION = '2027-01-01a';
window.BanBanFeedback?.version(APP_VERSION);

// Keep student requests bound to the account selected in this tab. The
// shared profile list holds no new passwords. A remembered student session
// can only refresh its own ID. Staff tokens follow just the dashboard tab.
const STAFF_SESSION = 'csStaffSession_v1';
// Explicitly opted-in admin shortcut only on a private browser. Never store
// passwords, never use this token as the active session implicitly, and keep
// remembered staff separate from the children's profile cache.
function rememberedAdminKey() {
    const scope = location.pathname.replace(/(?:index|teacher_dashboard)\.html$/i,'').replace(/\/+$/,'');
    return 'csRememberedAdmin_v1:' + scope;
}
function getRememberedAdmin() {
    try {
        const r = JSON.parse(localStorage.getItem(rememberedAdminKey()) || 'null');
        return r && r.role === 'admin' && typeof r.id === 'string' && r.id &&
            typeof r.token === 'string' && r.token ? r : null;
    } catch (_) { return null; }
}
function rememberAdminSession(data) {
    if (data?.role !== 'admin' || !data.id || !data.token || data.needsPasswordChange) return false;
    try {
        localStorage.setItem(rememberedAdminKey(),JSON.stringify({
            id:data.id, login:data.login || '', name:data.fullName || data.name || data.login || 'Admin',
            role:'admin', token:data.token
        }));
        return true;
    } catch (_) { return false; }
}
function forgetAdminSession(id, expectedToken) {
    try {
        const current=getRememberedAdmin();
        if (current && current.id === id && (expectedToken === undefined || current.token === expectedToken)) {
            localStorage.removeItem(rememberedAdminKey());
        }
        return true;
    } catch (_) { return false; }
}
function studentSessionKey(id) {
    const scope = location.pathname.replace(/index\.html$/i,'').replace(/\/+$/,'');
    return 'csStudentSession_v1:' + scope + ':' + encodeURIComponent(id);
}
let tabSessionToken;
function getSessionToken() {
    if (tabSessionToken !== undefined) return tabSessionToken;
    try {
        return /\/teacher_dashboard\.html$/.test(location.pathname) ? sessionStorage.getItem(STAFF_SESSION) : null;
    } catch (_) { return null; }
}
function setSessionToken(token) {
    tabSessionToken = token || null;
    if (!token) {
        try { sessionStorage.removeItem(STAFF_SESSION); } catch (_) {}
    }
}
function acceptSession(data) {
    setSessionToken(data.token);
    if (!data.id || !data.token) return;
    try {
        if (data.role === 'BM' || data.role === 'admin') {
            if (!data.needsPasswordChange) sessionStorage.setItem(STAFF_SESSION,data.token);
        } else if (!data.needsPasswordChange && (!data.role || data.role === 'student')) {
            localStorage.setItem(studentSessionKey(data.id),data.token);
        }
    } catch (_) { /* an active tab can save even when storage is full */ }
    // Old tabs keep their own in-memory token. Never adopt a global one.
    try { localStorage.removeItem('csSessionToken'); } catch (_) {}
}
function resumeProfile(user,signal,owner) {
    let token = null;
    try { token = localStorage.getItem(studentSessionKey(user.id)); } catch (_) {}
    // Only an existing pre-upgrade profile may supply an old password.
    const body = token ? {id:user.id,login:user.login,resume:true} :
        {id:user.id,login:user.login,password:user.password};
    return apiFetch(API_BASE+'/login',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body),signal},owner ? {owner} : undefined,token);
}

async function apiFetch(url, options = {}, diagnosticMeta, profileToken) {
    const appKey = await getAppKey();
    if (diagnosticMeta?.owner && diagnosticMeta.owner !== authActiveUser) throw new Error('Account changed before request');
    const token = profileToken === undefined ? getSessionToken() : profileToken;
    options.headers = {
        ...options.headers,
        'X-App-Key': appKey
    };
    if (token) {
        // Azure SWA's managed-functions proxy OWNS the `Authorization` header
        // (it overwrites it with the host's own token), so we ship our session
        // token in X-Auth-Token — the only header that reaches the function
        // intact. Without this, every token-protected call returns 403.
        options.headers['X-Auth-Token'] = token;
    }
    // NOTE: we no longer append ?creatorId — the server scopes by the token.
    const diagnosticStart = Date.now();
    const diagnosticOwner = authActiveUser;
    const feedback = window.BanBanFeedback;
    const diagnosticRequest = feedback?.begin(url, diagnosticMeta);
    try {
        const response = await fetch(url, options);
        feedback?.finish(diagnosticRequest, response);
        if (window.ClientDiagnostics && authActiveUser === diagnosticOwner) ClientDiagnostics.network(url, response.status, Date.now() - diagnosticStart);
        return response;
    } catch (error) {
        feedback?.finish(diagnosticRequest, null, error);
        if (window.ClientDiagnostics && authActiveUser === diagnosticOwner) ClientDiagnostics.network(url, 0, Date.now() - diagnosticStart, error);
        throw error;
    }
}
// --- AUTH & ANALYTICS STATE (Moved to teaching_content.js) ---

// --- TEST MODE FLAG ---
var isTestMode = false;

// --- SR STATE (set on login, finalised at session end) ---
var srPendingState = null;       // computed new srState waiting for the next flush
var srIncrementSession = false;  // whether this flush should increment sessionCount
var srIncrementSeq = 0;         // first update that requested the pending daily increment
var srPendingSeq = 0;            // monotonic seq tagging the pending SR update (2026-09-10)
var confirmedSrSeq = 0;          // highest server-confirmed srSeq (persisted)
var srPendingDelta = null;       // wire payload: session delta (2026-09-16); null = fall back to full state
var srPendingIsDelta = false;    // whether srPendingDelta is a merge-delta (server merges) vs full replace

/** Current session index = completed sessions so far (0-based). */
function getCurrentSession() {
    return (authActiveUser && authActiveUser.sessionCount) || 0;
}

// --- ONCE-PER-DAY SESSION ADVANCE ---
// SR intervals are counted in sessions, so several game runs in one afternoon
// used to burn through cooldowns (an interval-2 item could return the same
// day). The session counter now advances at most once per calendar day per
// student; extra same-day runs still record results (in-session sets give
// within-day reinforcement) but don't move the clock, making cooldowns real
// time gaps. Guard lives in localStorage — same-day runs on another device may
// still double-advance, which is acceptable.
function srSessionDayKey() {
    return 'csSRSessionDay_' + ((authActiveUser && authActiveUser.id) || 'anon');
}
function hasAdvancedSRSessionToday() {
    try { return localStorage.getItem(srSessionDayKey()) === new Date().toDateString(); } catch { return false; }
}
function markSRSessionAdvancedToday() {
    try { localStorage.setItem(srSessionDayKey(), new Date().toDateString()); } catch { /* non-fatal */ }
}

/**
 * Called by study_mode.js / game.js at the end of every session (in game mode
 * the whole run's accumulated results are finalised once at game-over).
 * Computes the new srState and marks the next analytics flush to persist it.
 *
 * SR interval + success/failure are written ONCE per session per item — at the
 * FIRST check — then locked. A session is a single finalizeSession call (one
 * game run / one study session), and its results are accumulated in
 * srGameResults / srStudyResults before this fires. We therefore collapse each
 * (type,key) to its canonical first-check outcome so a later same-session
 * prompt (fail-then-success on the same item) is recorded once, as a failure,
 * and never re-doubles an interval.
 *
 * Canonical outcome for an item's first check this session:
 *   - firstAttempt correct (firstAttempt === true)            -> success
 *   - firstAttempt wrong, later correct (firstAttempt false)  -> failure
 *   - firstAttempt wrong, never succeeded this prompt         -> failure
 *   (firstAttempt === false means "first recorded check was wrong".)
 *
 * @param {Array} sessionResults  [{ type, key, firstAttempt }, ...]
 */
function finalizeSession(sessionResults, shouldIncrementSession = true, studyRunId = null) {
    if (!authActiveUser || isTestMode || !sessionResults || sessionResults.length === 0) return;

    const currentSession = getCurrentSession();
    const currentSRState = authActiveUser.srState || { vocab: {}, sentences: {}, sentencePairs: {} };

    // Collapse each (type,key) to its canonical FIRST-check outcome.
    // First occurrence in the batch wins (fail-then-success -> recorded as failure).
    const canonical = new Map();
    for (const r of sessionResults) {
        if (!r || !r.type || r.key === undefined || r.key === null) continue;
        if (typeof selectedClassContent !== 'undefined' && selectedClassContent?.book === 'Act3'
            && !((r.type === 'vocab' && String(r.key).startsWith('act3:recognition:'))
                || (r.type === 'sentences' && String(r.key).startsWith('act3:scramble:')))) continue;
        const result = typeof selectedClassContent !== 'undefined' && selectedClassContent?.book === 'Phonics1' && r.type === 'vocab' && !String(r.key).startsWith('phonics1:word:')
            ? { ...r, key: 'phonics1:word:' + r.key } : r;
        const id = result.type + '|' + result.key;
        if (!canonical.has(id)) canonical.set(id, result);
    }
    const merged = Array.from(canonical.values());
    if (merged.length === 0) return;

    const newSRState = updateSRStateForSession(currentSRState, merged, currentSession, studyRunId);

    // Eagerly update in-memory user so the next session in the same page-load gets fresh data
    authActiveUser.srState = newSRState;
    const nextSeq = Math.max(Date.now(), srPendingSeq + 1, confirmedSrSeq + 1);
    if (shouldIncrementSession && !hasAdvancedSRSessionToday()) {
        authActiveUser.sessionCount = currentSession + 1;
        srIncrementSession = true;
        srIncrementSeq = nextSeq;
        markSRSessionAdvancedToday();
    }

    // Queue for next flush.
    // DELTA SYNC (2026-09-16, "poisoned account"): ship ONLY the entries
    // this session touched (lastSession === currentSession), not the full
    // state. A 65KB full-state packet exceeds Chromium's ~64KB keepalive cap
    // and EVERY flush fails. The server merges the delta onto stored state.
    // Keep unacknowledged results across sessions, including a save still
    // in flight. Newer outcomes win only for keys actually touched again.
    const pending = srPendingSeq > confirmedSrSeq && srPendingState
        ? (srPendingIsDelta && srPendingDelta) || srPendingState : null;
    if (srIncrementSession && !srIncrementSeq) srIncrementSeq = srPendingSeq || nextSeq;
    srPendingState = newSRState;
    srPendingIsDelta = true;
    try {
        const delta = (typeof extractSRDelta === 'function')
            ? extractSRDelta(newSRState, currentSession, currentSRState) : newSRState;
        srPendingDelta = pending && typeof mergeSRDelta === 'function'
            ? mergeSRDelta(pending, delta) : delta;
    } catch { srPendingDelta = newSRState; }
    srPendingSeq = nextSeq;
    if (typeof persistPendingSR === 'function') persistPendingSR(); // survive app-kill between here and successful flush

    // Check if we need to auto-advance the page
    const detachedPreview = typeof STUDY_STATE !== 'undefined' && STUDY_STATE.active && STUDY_STATE.previewNote && window.PreviewNotesState?.atPage(authActiveUser)?.id !== STUDY_STATE.previewNote.id;
    if (!detachedPreview && (shouldIncrementSession || authActiveUser.book !== 'Phonics1')) checkAndAdvancePageIfAllOnCooldown();
}

function startExerciseTracking() {
    exerciseStartTime = Date.now();
    exerciseAttempts = 1; // First attempt counts as 1
}

function incrementExerciseAttempts() {
    exerciseAttempts++;
}

function queuePracticeLifecycle(record) {
    if (!authActiveUser || isTestMode || (authActiveUser.role && authActiveUser.role !== 'student')) return;
    const event = { type: 'practice', ...record, timestamp: new Date().toISOString(),
        eventId: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
        ownerId: authActiveUser.id, ps: csPageSessionId, appVersion: APP_VERSION };
    analyticsQueue.push(event);
    persistAnalyticsQueue();
    if (!authActiveUser.analytics) authActiveUser.analytics = [];
    authActiveUser.analytics.push(event);
    scheduleAnalyticsFlush();
    if (window.ClientDiagnostics) ClientDiagnostics.record('practice', record);
}

function queueExerciseEvent(exerciseType, mode, itemDetails = null, customAttempts = null) {
    if (!authActiveUser || isTestMode) return;  // Skip recording in test mode
    const durationMs = Date.now() - exerciseStartTime;

    const event = {
        type: 'exercise',
        exerciseType: exerciseType,
        practiceRunId: window.PracticeTelemetry ? PracticeTelemetry.current() : null,
        mode: mode,
        attempts: customAttempts !== null ? customAttempts : exerciseAttempts,
        durationMs: durationMs,
        timestamp: new Date().toISOString(),
        // Stable id so the server can de-duplicate if this event is flushed
        // again after a retry (tab-close + next-launch re-send).
        eventId: 'ex_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
        // Owner tag (2026-09-16, cross-account): the flush drops events whose
        // owner differs from the logged-in user instead of sending them under
        // the wrong name.
        ownerId: authActiveUser.id,
        // Restart telemetry: ties this event to its page load so a hard-kill
        // restart can be correlated with the last delivered tail.
        ps: csPageSessionId
    };
    
    if (itemDetails) {
        event.itemDetails = itemDetails;
    }
    
    if (window.StudyRecovery) StudyRecovery.decorate(event);
    if (window.GameRecovery) GameRecovery.decorate(event);
    analyticsQueue.push(event);
    persistAnalyticsQueue();
    window.BanBanFeedback?.practice?.exercise(exerciseType, mode, itemDetails);
    csPageHeartbeat({ ex: exerciseType, mode: mode });
    if (authActiveUser) {
        if (!authActiveUser.analytics) authActiveUser.analytics = [];
        authActiveUser.analytics.push(event);
        saveActiveUserToCache();
    }
    scheduleAnalyticsFlush();
}

function queueSessionEvent(sessionType, data) {
    if (!authActiveUser || isTestMode) return;  // Skip recording in test mode
    saveRetryIndex = 0;
    const event = {
        type: 'session',
        sessionType: sessionType,
        practiceRunId: window.PracticeTelemetry ? PracticeTelemetry.current(sessionType) : null,
        data: data,
        timestamp: new Date().toISOString(),
        // Stable id so the server can de-duplicate if this event is flushed
        // again after a retry (tab-close + next-launch re-send).
        eventId: 'se_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
        ownerId: authActiveUser.id, // cross-account guard (2026-09-16, see queueExerciseEvent)
        ps: csPageSessionId // restart telemetry page-session stamp
    };
    if (window.StudyRecovery) StudyRecovery.decorate(event);
    if (window.GameRecovery) GameRecovery.decorate(event);
    analyticsQueue.push(event);
    persistAnalyticsQueue();
    // A second tab on the same student can replace the main queue with its
    // own pending exercises. Protect completions independently until ACK.
    if (typeof updateRecoverySessions === 'function') updateRecoverySessions(event);
    window.BanBanFeedback?.practice?.completion(event);
    if (window.StudyRecovery) StudyRecovery.complete(event);
    if (window.GameRecovery) GameRecovery.complete(event);
    window.PracticeSaveStatus?.refresh(event);
    if (window.PracticeTelemetry) PracticeTelemetry.complete(sessionType);
    csPageHeartbeat({ sess: sessionType });
    if (authActiveUser) {
        if (!authActiveUser.analytics) authActiveUser.analytics = [];
        if (!authActiveUser.analytics.some(e => e?.eventId === event.eventId)) authActiveUser.analytics.push(event);
        saveActiveUserToCache();
    }
    scheduleAnalyticsFlush();
    return event.eventId;
}

// A story opening uses the durable, owner-scoped event queue, without a Study
// completion, target credit, recovery completion, or SR/session increment.
function queuePictureBookAccessEvent(id) {
    if (!authActiveUser || isTestMode || window.PreviewNotesState?.find(id)?.kind !== 'picture-book') return;
    const event = { type: 'picture-book-access', data: { id }, timestamp: new Date().toISOString(),
        eventId: 'pb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10), ownerId: authActiveUser.id, ps: csPageSessionId };
    analyticsQueue.push(event);
    persistAnalyticsQueue();
    if (!authActiveUser.analytics) authActiveUser.analytics = [];
    authActiveUser.analytics.push(event);
    saveActiveUserToCache();
    scheduleAnalyticsFlush();
}


function queuePreviewReadEvent(note) {
    if (!authActiveUser || isTestMode || !note?.listenOnly || !window.PreviewNotesState?.assigned(authActiveUser).some(n=>n.id===note.id)) return null;
    const event = {type:'preview-note-read',data:{previewNote:{id:note.id,version:note.version,book:note.book,unit:note.unit,page:note.page}},timestamp:new Date().toISOString(),
        eventId:'pn_'+Date.now()+'_'+Math.random().toString(36).slice(2,10),ownerId:authActiveUser.id,ps:csPageSessionId};
    analyticsQueue.push(event);persistAnalyticsQueue();(authActiveUser.analytics ||= []).push(event);
    saveActiveUserToCache();scheduleAnalyticsFlush();return event;
}
// --- DEVICE TELEMETRY (2026-07-29, one-month OS census) --------------------
// Logs one `type:'device'` event per student per device per calendar day at
// login, so we can count which OS the class actually plays on (APK/EXE
// decision). Deliberately NOT type:'exercise' (would pollute the dashboard
// exercise tables) and NOT type:'session' (would count toward weekly targets);
// both dashboards filter by type, so 'device' events are invisible to them.
// iPadOS Safari masquerades as "Macintosh" — maxTouchPoints > 1 disambiguates.
function queueDeviceInfoEvent() {
    if (!authActiveUser || isTestMode) return;
    // DRAIN REPORT first (2026-09-08, "session-1 ghost"): describe the backlog
    // BEFORE this login's own events join it — the next login after any silent
    // completion-flush failure tells us exactly what the device was holding.
    queueDrainReportEvent();
    const dayKey = 'csDeviceLogDay_' + authActiveUser.id;
    try { if (localStorage.getItem(dayKey) === new Date().toDateString()) return; } catch { /* log anyway */ }
    let uaData = null;
    try {
        const d = navigator.userAgentData;
        if (d) uaData = { platform: d.platform || '', mobile: !!d.mobile, brands: (d.brands || []).map(b => b.brand + ' ' + b.version).join(', ') };
    } catch { /* non-fatal */ }
    const event = {
        type: 'device',
        ua: (navigator.userAgent || '').slice(0, 300),
        platform: navigator.platform || '',
        maxTouchPoints: navigator.maxTouchPoints || 0,
        uaData: uaData,
        screen: (window.screen && window.screen.width) ? window.screen.width + 'x' + window.screen.height : '',
        appVersion: APP_VERSION,
        timestamp: new Date().toISOString(),
        eventId: 'dv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
        ps: csPageSessionId // restart telemetry page-session stamp
    };
    analyticsQueue.push(event);
    persistAnalyticsQueue();
    if (!authActiveUser.analytics) authActiveUser.analytics = [];
    authActiveUser.analytics.push(event);
    saveActiveUserToCache();
    scheduleAnalyticsFlush();
    try { localStorage.setItem(dayKey, new Date().toDateString()); } catch { /* non-fatal */ }
}

// Login location requests share the browser's origin-wide permission. Reserve
// the first request before calling geolocation so subsequent logins can only
// obtain a fix after the browser confirms permission has already been granted.
function csGeoRound(value) { return Math.round(Number(value) * 100) / 100; }

async function csGeoPermissionState() {
    try {
        return (await navigator.permissions?.query?.({ name: 'geolocation' }))?.state;
    } catch (_) { return undefined; }
}

async function csMaybeCaptureGeo() {
    const user = authActiveUser;
    if (!user || isTestMode || !navigator.geolocation) return;
    const permission = await csGeoPermissionState();
    if (authActiveUser !== user) return;

    const statusKey = 'csGeoDone_' + user.id;
    const requestedKey = 'csGeoRequested';
    const knownPermission = permission === 'granted' || permission === 'denied';
    try {
        const alreadyRequested = localStorage.getItem(requestedKey) || localStorage.getItem(statusKey);
        localStorage.setItem(requestedKey, '1');
        if (!knownPermission && alreadyRequested) return;
    } catch (_) {
        // With no way to remember a request, only act on a known permission.
        if (!knownPermission) return;
    }

    function remember(status) {
        try { localStorage.setItem(statusKey, JSON.stringify({ status, ts: new Date().toISOString() })); } catch (_) {}
    }

    function enqueue(fields) {
        const timestamp = new Date().toISOString();
        const event = {
            ...fields, timestamp, ownerId: user.id, ps: csPageSessionId,
            eventId: 'geo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10)
        };
        analyticsQueue.push(event);
        persistAnalyticsQueue();
        if (!user.analytics) user.analytics = [];
        user.analytics.push(event);
        saveActiveUserToCache();
        scheduleAnalyticsFlush();
    }

    function recordDenied() {
        if (authActiveUser !== user) return;
        let oldStatus;
        try { oldStatus = JSON.parse(localStorage.getItem(statusKey) || 'null')?.status; } catch (_) {}
        if (oldStatus !== 'denied') {
            enqueue({ type: 'device', diagnostic: 'locationPermission', locationPermission: 'denied' });
            remember('denied');
        }
    }

    if (permission === 'denied') {
        recordDenied();
        return;
    }

    try {
        navigator.geolocation.getCurrentPosition(
            position => {
                if (authActiveUser !== user) return;
                if (!position?.coords) { remember('fail'); return; }
                enqueue({ type: 'geo', lat: csGeoRound(position.coords.latitude), lng: csGeoRound(position.coords.longitude) });
                remember('ok');
            },
            async error => {
                if (authActiveUser !== user) return;
                if (error?.code === 1) {
                    const current = await csGeoPermissionState();
                    if (authActiveUser !== user) return;
                    if (current === 'denied' || current === undefined) recordDenied();
                    else remember('fail');
                } else remember('fail');
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 86400000 }
        );
    } catch (_) { remember('fail'); }
}

/**
 * DRAIN REPORT (2026-09-08, "session-1 ghost"): a self-describing backlog
 * snapshot queued at login BEFORE this login's own events. type:'device' so
 * dashboards ignore it; carries queue length, oldest queued timestamp, and
 * whether a persisted SR/session increment is still awaiting delivery.
 * Runs EVERY login (not day-capped like the census event above) — it is the
 * permanent answer to "what was the device holding when it came back?".
 */
function queueDrainReportEvent() {
    if (!authActiveUser || isTestMode) return;
    try {
        const q = (typeof analyticsQueue !== 'undefined' && Array.isArray(analyticsQueue)) ? analyticsQueue : [];
        let oldestTs = null, nSession = 0, nExercise = 0;
        for (const e of q) {
            if (!e) continue;
            if (e.type === 'session') nSession++;
            else if (e.type === 'exercise') nExercise++;
            if (e.timestamp && (!oldestTs || e.timestamp < oldestTs)) oldestTs = e.timestamp;
        }
        let pendingSR = false, pendingIncr = false;
        try {
            // Scoped keys (2026-09-16): read this account's keys, falling back
            // to legacy global keys so old persisted state still reports.
            const id = (authActiveUser && authActiveUser.id) ? '_' + authActiveUser.id : '';
            pendingSR = !!(localStorage.getItem('csPendingSRState' + id) || localStorage.getItem('csPendingSRState'));
            pendingIncr = localStorage.getItem('csPendingSRIncrement' + id) === '1' || localStorage.getItem('csPendingSRIncrement') === '1';
        } catch { /* non-fatal */ }
        // Silent when there is genuinely nothing to report (keeps the diag doc quiet).
        if (q.length === 0 && !pendingSR && !pendingIncr) return;
        const event = {
            type: 'device',
            diagnostic: 'queueDrain',
            queueLen: q.length,
            nSession, nExercise,
            oldestQueuedTs: oldestTs,
            pendingSR, pendingIncr,
            appVersion: APP_VERSION,
            timestamp: new Date().toISOString(),
            eventId: 'dv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
            ps: (typeof csPageSessionId !== 'undefined') ? csPageSessionId : null
        };
        analyticsQueue.push(event);
        persistAnalyticsQueue();
        if (!authActiveUser.analytics) authActiveUser.analytics = [];
        authActiveUser.analytics.push(event);
        saveActiveUserToCache();
    } catch { /* telemetry must never break login */ }
}

function scheduleAnalyticsFlush() {
    if (analyticsFlushTimer) clearTimeout(analyticsFlushTimer);
    const owner = authActiveUser;
    analyticsFlushTimer = setTimeout(() => {
        analyticsFlushTimer = null;
        if (owner === authActiveUser) void flushAnalytics();
    }, 2000);
}

// --- RESTART TELEMETRY (2026-08-26a, "Doris mid-session reload" round 2) -----
// The mum's video proved iOS Safari kills the page's WebContent process and
// auto-reloads it ("此网页已重新载入") MID-SESSION, not only at completion.
// A process kill runs no JS at all — no pagehide, no flush — so the only way
// to learn WHEN/WHAT was running when it died is a breadcrumb that SURVIVES
// the kill (localStorage) and is interpreted by the NEXT page load.
//
// Mechanics:
//  - every queued event stamps a page-session id + updates the breadcrumb;
//  - a graceful pagehide/close sets csCleanUnload=1;
//  - on the next student login, if the breadcrumb shows a RECENT (<1h) page
//    session with no clean-unload marker and no delivered tail (i.e. the
//    flush never completed), we queue ONE type:'device' diagnostic event
//    (diagnostic:'restart') that rides the next flush to the server.
// Deliberately type:'device' + diagnostic flag: invisible to both dashboards
// and weekly targets, exactly like the OS-census events.
const CS_HB_KEY = 'csPageHeartbeat';
const CS_UNLOAD_KEY = 'csCleanUnload';
let csPageSessionId = null;
let csPageLoadTime = Date.now();
let csRestartDetectionDone = false;

function csNewPageSession() {
    csPageSessionId = 'ps_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    csPageLoadTime = Date.now();
    try { localStorage.removeItem(CS_UNLOAD_KEY); } catch { /* non-fatal */ }
}

/**
 * Update the kill-surviving breadcrumb. state is a small optional object
 * (e.g. { mode:'study', round:'D', ex:'sentenceScramble' }) merged over the
 * previous one, so callers only pass what they know.
 */
function csPageHeartbeat(state) {
    if (window.PracticeTelemetry) PracticeTelemetry.checkpoint(state);
    if (window.ClientDiagnostics) ClientDiagnostics.checkpoint('activity', state);
    try {
        if (!csPageSessionId) csNewPageSession();
        let prev = {};
        try { prev = JSON.parse(localStorage.getItem(CS_HB_KEY) || '{}') || {}; } catch { prev = {}; }
        const hb = Object.assign({}, prev.state || {}, state || {});
        localStorage.setItem(CS_HB_KEY, JSON.stringify({
            ps: csPageSessionId,
            ts: Date.now(),
            loadTs: csPageLoadTime,
            v: APP_VERSION,
            state: hb
        }));
    } catch { /* storage unavailable — telemetry is best-effort */ }
}

// Pure decision helper (unit-tested): returns a diagnostic event descriptor
// or null. A "hard kill" = recent breadcrumb + no clean-unload marker + no
// evidence that the killed session's last events were already delivered.
function csBuildRestartDiagnostic(last, nowMs, hasRecentDeliveredEvent) {
    if (!last || !last.ps || !last.ts) return null;
    const ageMs = nowMs - last.ts;
    if (ageMs < 0 || ageMs > 3600000) return null;   // >1h stale = normal close, not a kill
    if (typeof hasRecentDeliveredEvent === 'function' && hasRecentDeliveredEvent(last.ts)) return null;
    return {
        diagnostic: 'restart',
        lastTs: new Date(last.ts).toISOString(),
        secondsSinceLastEvent: Math.round(ageMs / 1000),
        secSincePageLoad: (last.loadTs && last.ts >= last.loadTs)
            ? Math.round((last.ts - last.loadTs) / 1000) : null,
        appVersion: last.v || null,
        pageState: last.state || {},
        pageSessionId: last.ps
    };
}

function csDetectRestartAndQueueDiagnostic() {
    if (csRestartDetectionDone) return;
    csRestartDetectionDone = true;
    try {
        if (localStorage.getItem(CS_UNLOAD_KEY) === '1') return; // graceful end
        const last = JSON.parse(localStorage.getItem(CS_HB_KEY) || 'null');
        // Self-breadcrumb guard (2026-08-26c): localStorage is shared across
        // tabs of the same origin. With two Safari tabs open (seen on Doris's
        // mum's iPhone), tab B's freshly-written breadcrumb can be read by
        // tab A's detection and misreported as a kill — producing a bogus
        // diagnostic with secSinceLastEvent≈0. A TRUE kill always leaves a
        // breadcrumb from a DIFFERENT page session, so same-ps means "this
        // breadcrumb is ours" → skip.
        if (last && last.ps === csPageSessionId) return;
        const hasRecentDeliveredEvent = (lastTs) => {
            if (!authActiveUser || !Array.isArray(authActiveUser.analytics)) return false;
            // The fresh login response carries the server's current history:
            // if any event delivered AFTER the last heartbeat exists, the
            // previous page session flushed fine before it ended.
            return authActiveUser.analytics.some(e => e && e.timestamp && e.timestamp > new Date(lastTs).toISOString());
        };
        const diag = csBuildRestartDiagnostic(last, Date.now(), hasRecentDeliveredEvent);
        if (!diag) return;
        const event = Object.assign({
            type: 'device',
            timestamp: new Date().toISOString(),
            eventId: 'rs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10)
        }, diag);
        analyticsQueue.push(event);
        persistAnalyticsQueue();
    } catch { /* non-fatal */ }
}

// Graceful exits (tab close / navigation) mark the breadcrumb as explained,
// so only TRUE hard kills (process termination runs no JS) get reported.
try {
    if (typeof window.addEventListener === 'function') {
        window.addEventListener('pagehide', () => {
            try { localStorage.setItem(CS_UNLOAD_KEY, '1'); } catch { /* non-fatal */ }
        });
    }
} catch { /* non-browser environment — telemetry is best-effort */ }

/**
 * FIX #2: fire-and-forget flush on page hide / tab close.
 *
 * Mobile Safari (iOS) and most browsers do NOT run async `fetch` started in
 * `beforeunload`/`pagehide` to completion — the request is abandoned when the
 * page unloads, which is exactly when a kid closes the app after game-over. The
 * reliable mechanism is `navigator.sendBeacon`, which is guaranteed to be
 * delivered even as the page goes away. We also try `fetch(..., {keepalive:true})`
 * as a synchronous-enough fallback.
 *
 * This is the PRIMARY writer on unload. The persisted localStorage queue (fix #3)
 * is the SECONDARY safety net: if even sendBeacon fails (e.g. offline at the
 * moment of closing), the events remain in localStorage and are retried on the
 * next launch.
 */
let _unloadFlushBound = false;
function bindUnloadAnalyticsFlush() {
    if (_unloadFlushBound) return;
    _unloadFlushBound = true;

    const sendNow = () => flushAnalyticsViaBeacon().catch(() => {});
    const retryPending = () => {
        if (!authActiveUser) return;
        if (_offlineFallback) { void retryOfflineLogin(); return; }
        if (analyticsQueue.length) {
            if (analyticsQueue.some(e => e?.type === 'session')) void flushAnalytics({ foreground: true });
            else scheduleAnalyticsFlush();
        }
    };
    window.addEventListener('online', retryPending);
    window.addEventListener('pageshow', event => { if (event.persisted) retryPending(); });
    // `pagehide` is the modern, reliable unload signal (covers mobile Safari).
    // `visibilitychange` -> hidden catches tab switches / app backgrounding on
    // iOS where pagehide may not fire promptly.
    window.addEventListener('pagehide', sendNow);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') sendNow();
        else if (document.visibilityState === 'visible') retryPending();
    });
}

async function flushAnalyticsViaBeacon() {
    if (!authActiveUser || _offlineFallback || !analyticsQueue.length) return;

    const owner = authActiveUser;
    const events = analyticsQueue.filter(e => e && (!e.ownerId || e.ownerId === owner.id));
    // Capture pending SR state for this final send.
    const srPayload = srPendingState;
    const incrementSession = srIncrementSession;

    const body = { studentId: owner.id, events };
    if (srPayload && srPendingSeq > confirmedSrSeq) {
        body.srState = srPendingIsDelta && srPendingDelta ? srPendingDelta : srPayload;
        body.srSeq = srPendingSeq;
        if (srPendingIsDelta && srPendingDelta) body.srDelta = true;
        if (incrementSession) {
            body.incrementSession = true;
            body.srIncrementSeq = srIncrementSeq || body.srSeq;
        }
    }

    const token = getSessionToken();
    const appKey = await getAppKey();
    if (authActiveUser !== owner) return;

    // Unload can send a body without custom headers, including an opaque
    // origin. Never duplicate a token in the URL or proxy request logs.
    if (token)  body.authToken = token;
    if (appKey) body.appKey   = appKey;

    const payload = JSON.stringify(body);
    if (new Blob([payload]).size > 48 * 1024) return;

    const url = API_BASE + '/saveAnalytics';
    let sent = false;
    try {
        if (navigator.sendBeacon) {
            // text/plain is the only content type sendBeacon reliably delivers.
            const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
            sent = navigator.sendBeacon(url, blob);
        }
    } catch { sent = false; }

    // Fallback for browsers without sendBeacon: keepalive fetch is accepted by
    // the browser even during unload.
    if (!sent && typeof fetch === 'function') {
        try {
            fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: payload,
                keepalive: true
            }).catch(() => {});
            sent = true;
        } catch { sent = false; }
    }

    // NOTE: we deliberately do NOT clear the queue here. `sendBeacon` returns
    // true the moment the browser accepts the payload for *buffering* — which
    // can happen even when the device is offline (the request is then lost if
    // connectivity never returns before the app is killed). By leaving the
    // queue persisted in localStorage, the next app launch will re-send these
    // same events; the server's eventId de-dup makes that re-send idempotent,
    // so we never double-count even on a successful beacon + retry. This trades
    // a little redundant traffic for guaranteed delivery.
    if (sent) {
        persistAnalyticsQueue(); // no-op if empty; ensures on-disk state matches
    }
}

// A bounded, in-memory list of explicit session acknowledgments. An event
// missing from the queue is NOT proof that it was saved (quota, eviction, etc).
const confirmedStudyReceipts = new Set();
function sessionSaveConfirmed(eventId) {
    return !!eventId && confirmedStudyReceipts.has(eventId);
}
function confirmStudyReceipts(events) {
    const acknowledged = new Set();
    for (const e of events) {
        if (e?.type !== 'session' || !e.eventId) continue;
        acknowledged.add(e.eventId);
        confirmedStudyReceipts.add(e.eventId);
        if (confirmedStudyReceipts.size > 128) confirmedStudyReceipts.delete(confirmedStudyReceipts.values().next().value);
    }
    if (!acknowledged.size) return;
    if (typeof updateRecoverySessions === 'function') updateRecoverySessions(null, acknowledged);
    // The profile returned at login can predate a successful recovery POST.
    // Merge only confirmed completions and never count a duplicate receipt twice.
    const history = authActiveUser.analytics || (authActiveUser.analytics = []);
    let recovered = false;
    for (const row of events) {
        if (row?.type !== 'session' || !row.eventId || history.some(e => e?.eventId === row.eventId)) continue;
        history.push(row);
        recovered = true;
    }
    if (recovered) saveActiveUserToCache();
    // Presentation cannot turn a confirmed write into a retry or restore an
    // already-applied spaced-review increment.
    try { updateConfirmedSessionUI(); } catch (error) { console.warn('Could not refresh save status', error); }
}
function updateConfirmedSessionUI() {
    window.PracticeSaveStatus?.refresh();
    const targetText = getActiveTargetText();
    if (targetText) {
        for (const id of ['greeting-target-banner', 'study-target-text', 'gomoku-target-banner', 'uno-target-banner', 'vs-target-banner']) {
            const label = document.getElementById(id);
            if (label) { label.textContent = targetText; label.classList.remove('hidden'); }
        }
    }
    const indicator = document.getElementById('study-save-state');
    if (indicator && sessionSaveConfirmed(indicator.dataset.eventId)) {
        indicator.textContent = '本次学习记录已保存';
        const panel = indicator.closest('[data-study-save]');
        if (panel) {
            panel.dataset.studySave = 'confirmed';
            panel.querySelectorAll('button').forEach(button => { button.hidden = true; });
        }
        const credit = document.getElementById('study-credit');
        if (credit) credit.hidden = false;
    }
}

// Only one foreground POST can consume an owner's pending SR at a time.
let saveInFlight = null;
let preferForegroundSave = false;
let saveRetryTimer = null, saveRetryIndex = 0;
const saveRetryDelays = [5000, 15000, 45000];

function clearSaveRetries() {
    clearTimeout(saveRetryTimer);
    saveRetryTimer = null;
    saveRetryIndex = 0;
    preferForegroundSave = false;
}

function resetSaveRecovery() {
    window.PracticeSaveStatus?.reset();
    window.BanBanFeedback?.practice?.reset();
    clearSaveRetries();
    saveInFlight = null;
    confirmedStudyReceipts.clear();
    noteFlushNetworkSuccess();
}

function scheduleCompletionRetry(owner) {
    if (saveRetryTimer || saveRetryIndex >= saveRetryDelays.length ||
        !analyticsQueue.some(e => e?.type === 'session') || document.visibilityState === 'hidden') return;
    saveRetryTimer = setTimeout(() => {
        saveRetryTimer = null;
        if (authActiveUser === owner && document.visibilityState !== 'hidden' &&
            analyticsQueue.some(e => e?.type === 'session')) void flushAnalytics({ foreground: true });
    }, saveRetryDelays[saveRetryIndex++]);
}

async function flushAnalytics(opts = {}) {
    const owner = authActiveUser;
    if (!owner || _offlineFallback || !analyticsQueue.length) return;
    if (saveInFlight?.owner === owner) return saveInFlight.promise;
    if (typeof analyticsFlushTimer !== 'undefined' && analyticsFlushTimer) {
        clearTimeout(analyticsFlushTimer);
        analyticsFlushTimer = null;
    }
    const flight = { owner };
    saveInFlight = flight;
    flight.promise = sendAnalyticsBatch(opts).finally(() => {
        if (saveInFlight === flight) saveInFlight = null;
    });
    return flight.promise;
}

async function sendAnalyticsBatch(opts) {

    // Cross-account guard (2026-09-16): drop events owned by a DIFFERENT
    // login instead of flushing them under this account's name. (Pre-scoped
    // keys make this rare; the tag makes it impossible.)
    const ownerAtSend = authActiveUser;
    const before = analyticsQueue.length;
    const unique = new Set();
    analyticsQueue = analyticsQueue.filter(e => {
        if (!e || (e.ownerId && e.ownerId !== ownerAtSend.id)) return false;
        const key = e.eventId || e;
        if (unique.has(key)) return false;
        unique.add(key);
        return true;
    });
    if (analyticsQueue.length !== before) persistAnalyticsQueue();
    if (analyticsQueue.length === 0) return;

    // Session-first ordering (2026-09-16, "Val 2-session log"): the session
    // record is queued LAST but matters MOST. A failed completion flush used
    // to re-queue the whole batch to the FRONT, so the session event kept
    // rejoining a pile it could never escape (~60 exercises delivered, 0
    // sessions confirmed). Sessions now sort to the front, so the first
    // successful batch always confirms them. Stable for the rest.
    const sessFirst = analyticsQueue.filter(e => e && e.type === 'session');
    if (sessFirst.length > 0) {
        const rest = analyticsQueue.filter(e => !e || e.type !== 'session');
        analyticsQueue = [...sessFirst, ...rest];
        persistAnalyticsQueue();
    }

    // Chunk cap (2026-09-16, "Val PC freeze"): a hostile network (blocker,
    // offline) lets the queue grow without bound; the next flush then builds
    // a body so large JSON.stringify throws Invalid string length and the
    // page wedges. Send at most one batch per flush; the 2s debounce +
    // game-over retry drain the rest progressively.
    // Sessions ride in the FIRST batch: with sessions sorted front, the
    // session ack depends on one small packet, not a 60-event batch.
    const MAX_BATCH = 200;
    const batch = analyticsQueue.slice(0, MAX_BATCH);
    const events = [...batch];

    // Snapshot without consuming. A second session may finish during this request.
    const srPayload = srPendingState;
    const incrementSession = srIncrementSession;
    const srSeqAtSend = srPendingSeq;
    // Wire payload: the session delta when available (few KB), else the full
    // state (legacy path). A retry keeps the same increment identity.
    const srWire = (srPendingIsDelta && srPendingDelta) ? srPendingDelta : srPayload;
    const srIsDelta = !!(srPendingIsDelta && srPendingDelta);
    function discardSentSR() {
        if (srPendingSeq !== srSeqAtSend) return;
        srPendingState = null;
        srIncrementSession = false;
        srIncrementSeq = 0;
        srPendingSeq = 0;
        srPendingDelta = null;
        srPendingIsDelta = false;
        if (srSeqAtSend && typeof clearPersistedSR === 'function') clearPersistedSR(srSeqAtSend);
        else if (typeof persistPendingSR === 'function') persistPendingSR();
    }

    // SR rides ONLY when newer than server-confirmed (2026-09-10, Doris
    // stuck-flag fix): an obsolete pending update is dropped locally instead
    // of re-sent; events still ship either way. The increment is created
    // together with its state in finalizeSession, so it rides only with it —
    // sending increment without its state is what double-counted across
    // beacon+fetch duplicates.
    const sendSr = !!(srPayload && srSeqAtSend && srSeqAtSend > (confirmedSrSeq || 0));
    if (!sendSr && (srPayload || incrementSession)) discardSentSR();

    const body = { studentId: authActiveUser.id, events };
    if (sendSr) {
        body.srState = srWire;
        body.srSeq = srSeqAtSend;
        if (srIsDelta) body.srDelta = true; // server merges; absent = legacy full replace
        if (incrementSession) {
            body.incrementSession = true;
            body.srIncrementSeq = srIncrementSeq || body.srSeq;
        }
    }

    let batchId, reachedHttp = false, shrunkWithoutSr = false, requestTimer;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    try {
        // keepalive:true lets the browser complete the request even if the page
        // is being torn down (WeChat/iOS WebView killing the tab right after
        // game-over). This is our primary in-session delivery path; the
        // unload beacon is the backstop for events queued after the flush.
        // NOTE (2026-09-16, keepalive cap): keepalive bodies are capped (~64KB
        // in Chromium) — over-cap bodies fail with Failed to fetch WITHOUT
        // server contact. Delta sync keeps completion packets at a few KB, so
        // most uploads are small; larger foreground batches omit keepalive.
        // Stringify guard (2026-09-16): a huge backlog can exceed the engine's
        // max string length and throw SYNCHRONOUSLY — without this, the throw
        // skips the catch below (it happens before try's await) and wedges the
        // caller. Shrink to a survivable batch instead.
        const feedback = window.BanBanFeedback;
        const batch = batchId = feedback?.newBatch?.();
        if (batch) body.diagnosticBatch = batch;
        let bodyJson;
        try {
            bodyJson = JSON.stringify(body);
        } catch (stringifyErr) {
            console.warn('flush body too large, sending oldest 50 only:', stringifyErr);
            const tiny = { studentId: body.studentId, events: events.slice(0, 50) };
            if (batch) tiny.diagnosticBatch = batch;
            shrunkWithoutSr = sendSr;
            bodyJson = JSON.stringify(tiny);
            events.splice(50); // keep accounted/drain logic consistent with what ships
        }
        const wireBytes = typeof TextEncoder === 'function'
            ? new TextEncoder().encode(bodyJson).length : bodyJson.length * 3;
        // Browser keepalive has a small shared byte budget. Allow a larger
        // foreground retry to drain without relying on that budget.
        const foreground = (opts.foreground || preferForegroundSave) && document.visibilityState !== 'hidden';
        const keepalive = !foreground && wireBytes <= 48 * 1024;
        if (batch) feedback?.evidence?.('save-send', {
            batch, queued: analyticsQueue.length,
            sessions: events.filter(e => e.type === 'session').length,
            exercises: events.filter(e => e.type === 'exercise').length,
            bytes: wireBytes, keepalive
        });
        // The completion screen has its own shorter deadline. Also release a
        // wedged connection so it can't block later foreground saves forever.
        if (controller) requestTimer = setTimeout(() => controller.abort(), 12000);
        const response = await apiFetch(`${API_BASE}/saveAnalytics`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyJson,
            signal: controller?.signal,
            keepalive
        }, { batch, owner: ownerAtSend });
        reachedHttp = true;
        // A response from the old account must never drain the new queue or SR.
        if (authActiveUser !== ownerAtSend) return;

        // FIX #1: a non-2xx (e.g. 401 from an expired/invalid session token)
        // resolves fine as fetch never throws. Treat it as a hard failure so we
        // re-queue instead of silently dropping the student's data.
        if (!response.ok) {
            // FIX #4: if the server rejected our session token, try ONE silent
            // re-login with the cached credentials, then retry the flush once.
            // If that also fails, re-queue and surface a recoverable error.
            if (response.status === 401 && !opts._retried) {
                const relogged = await trySilentRelogin(controller?.signal);
                if (authActiveUser !== ownerAtSend) return;
                if (controller?.signal.aborted) throw new Error('Save timed out during sign-in recovery');
                if (relogged) {
                    return await sendAnalyticsBatch({ ...opts, _retried: true });
                }
            }
            // Do not infer a newer app version from an authentication failure.
            if (response.status === 401) registerUpdateBanner('save-401');
            throw new Error('saveAnalytics responded ' + response.status);
        }

        // Success: these events are now safely persisted server-side.
        // Remove only the events we just sent from the persisted queue (they may
        // have been joined by newer events during the await above).
        //
        // ACK DISCIPLINE (2026-09-03a, "Doris silent-200"): a 200 alone is no
        // longer trusted. Doris's iPad received ok-looking responses for 6 days
        // while nothing persisted server-side, so the persisted queue must only
        // drain when the response lists EVERY shipped eventId as added or
        // duplicate. Servers older than the ack contract (or proxies faking
        // 200s) fail this check -> the queue stays persisted and the proven
        // sendBeacon path re-ships it on the next launch (server de-dups).
        const resBody = await response.json().catch(() => {
            window.BanBanFeedback?.mark('save-payload-invalid');
            return null;
        });
        if (authActiveUser !== ownerAtSend) return;
        const acked = new Set([
            ...(Array.isArray(resBody?.addedEventIds) ? resBody.addedEventIds : []),
            ...(Array.isArray(resBody?.duplicateEventIds) ? resBody.duplicateEventIds : [])
        ]);
        // The API echoes the sent sequence, including for duplicates. A reply
        // for a different update cannot advance this owner's watermark.
        // Older event-only receipts omitted both SR fields.
        const srSent = sendSr && !shrunkWithoutSr;
        const legacyReceipt = resBody && resBody.srApplied === undefined && resBody.srSeq === undefined;
        const matchingReceipt = srSent && resBody?.srSeq === srSeqAtSend;
        const accounted = (!srSent || matchingReceipt || legacyReceipt) &&
            events.every(e => !e.eventId || acked.has(e.eventId));
        window.BanBanFeedback?.mark(accounted ? 'save-ack-complete' : 'save-ack-incomplete');
        window.BanBanFeedback?.issue('save', !accounted);
        if (window.ClientDiagnostics) ClientDiagnostics.record('network', 'progress-ack: ' + acked.size + '/' + events.length + ', complete=' + accounted);
        if (typeof noteFlushNetworkSuccess === 'function') noteFlushNetworkSuccess();
        if (accounted) {
            clearSaveRetries();
            const sentSet = new Set(events);
            analyticsQueue = analyticsQueue.filter(e => !sentSet.has(e));
            const persisted = persistAnalyticsQueue();
            confirmStudyReceipts(events);
            feedback?.evidence?.('save-result', {
                batch, result: 'confirmed', queued: analyticsQueue.length, persisted,
                added: events.filter(e => resBody?.addedEventIds?.includes?.(e.eventId)).length,
                duplicate: events.filter(e => resBody?.duplicateEventIds?.includes?.(e.eventId)).length
            });
            if (analyticsQueue.length) scheduleAnalyticsFlush();
            // Confirmed (applied, obsolete, or legacy response): clear the
            // persisted flag and advance the confirmed watermark.
            if (srSent) {
                // Older snapshots lack the count. A duplicate acknowledgement
                // after a lost reply also carries the server's absolute count.
                if (incrementSession && srPendingSeq === srSeqAtSend && matchingReceipt &&
                    Number.isSafeInteger(resBody.sessionCount)) {
                    ownerAtSend.sessionCount = Math.max(ownerAtSend.sessionCount || 0, resBody.sessionCount);
                }
                discardSentSR();
            }
            if (matchingReceipt && srSeqAtSend > (confirmedSrSeq || 0)) {
                confirmedSrSeq = srSeqAtSend;
                if (typeof persistConfirmedSrSeq === 'function') persistConfirmedSrSeq();
            }
        } else {
            // Delivered-but-unacked: leave everything queued; the next login
            // beacon / debounce re-ships it and the server de-dups by eventId.
            console.warn('saveAnalytics 200 without full event ack — keeping queue for re-send');
            const persisted = persistAnalyticsQueue();
            scheduleCompletionRetry(ownerAtSend);
            feedback?.evidence?.('save-result', {
                batch, result: resBody ? 'incomplete-ack' : 'invalid-ack',
                queued: analyticsQueue.length, persisted
            });
        }
    } catch (e) {
        if (authActiveUser !== ownerAtSend) return;
        // Network threw (blocked/offline/timeout) — track the streak for the
        // save-blocked banner, then keep the batch and SR for retry.
        if (!reachedHttp) {
            preferForegroundSave = true;
            noteFlushNetworkFailure();
        }
        if (_updateBannerReason !== 'save-401') scheduleCompletionRetry(ownerAtSend);
        window.BanBanFeedback?.mark('save-failed');
        window.BanBanFeedback?.issue('save', true);
        console.warn('Failed to flush analytics:', e);
        // The batch was only sliced, never removed. Copying it back here
        // duplicated every retry and could evict unrelated unsent work.
        const persisted = persistAnalyticsQueue();
        window.BanBanFeedback?.evidence?.('save-result', {
            batch: batchId, result: 'retry-pending', queued: analyticsQueue.length, persisted
        });
    } finally {
        clearTimeout(requestTimer);
    }
}

/**
 * Reliable flush for game-over / session-complete screens. Retries up to 3
 * times with short delays so transient network blips don't lose the session
 * record + SR state. Returns a promise that resolves when the flush succeeds
 * or all retries are exhausted (data remains in localStorage either way).
 * (2026-09-16, "slightly longer": the completion screen awaits this, so the
 * retry waits are the hang the user feels. Back off fast — the first retry
 * after 400ms catches most blips; longer waits just hold the child staring
 * at a frozen screen. Cap total added delay ~1.2s; the 4s deadline + next-
 * login drain cover the rest.)
 */
async function flushAnalyticsOnGameOver() {
    const owner = authActiveUser;
    const completion = analyticsQueue.slice().reverse().find(e => e?.type === 'session');
    for (let attempt = 1; attempt <= 3; attempt++) {
        if (!owner || owner !== authActiveUser || !analyticsQueue.length || _offlineFallback) return;
        await flushAnalytics({ foreground: attempt > 1 });
        // An exercise-only POST already in flight can drain part of the queue
        // without touching the completion that the result card is waiting for.
        if (owner !== authActiveUser || !analyticsQueue.length || _updateBannerReason === 'save-401' ||
            (completion && sessionSaveConfirmed(completion.eventId))) return;
        if (attempt < 3) await new Promise(r => setTimeout(r, 400 * attempt));
    }
}

/**
 * Deadline-guaranteed completion flush (2026-08-25, "Doris refresh" fix).
 * On iPad/iOS (both Safari and WeChat's WKWebView) the page process can be
 * restarted by the OS/browser within ~1s of the session-complete overlay —
 * e.g. when the student switches away to send the result screenshot, or on a
 * WebKit process recycle. A fire-and-forget flush routinely loses the session
 * record + SR state to that restart. Callers therefore AWAIT this before
 * showing the completion screen; the deadline guarantees the UI never hangs
 * longer than maxMs (worst case the events stay in the persisted localStorage
 * queue for the next-launch drain). Returns true when the queue drained.
 */
async function flushAnalyticsWithDeadline(maxMs = 4000) {
    try {
        await Promise.race([
            flushAnalyticsOnGameOver(),
            new Promise(r => setTimeout(r, maxMs))
        ]);
    } catch (e) {
        console.warn('flushAnalyticsWithDeadline error:', e);
    }
    return (typeof analyticsQueue === 'undefined') ? false : analyticsQueue.length === 0;
}

/**
 * Immediate best-effort login flush (2026-08-28a, "Doris refresh" follow-up).
 *
 * Every other flush path is debounced by 2s (scheduleAnalyticsFlush) or gated
 * behind a LATER surviving login (restart telemetry). That left a deadly blind
 * spot proven on 2026-08-27: Doris's mum ran TWO sessions that iOS WebKit
 * killed within the first ~2s — before the debounced flush fired, and with no
 * later surviving login to drain the queue. Result: a TOTAL server blackout
 * for the day, not even the login device event arrived.
 *
 * Fix: on student login, ship the queued login event RIGHT NOW via sendBeacon
 * (non-blocking, no debounce). A startup kill at least leaves its login
 * breadcrumb on the server — closing the blackout and giving the restart
 * detector a real "previous session" to compare against.
 *
 * Additive + non-blocking: a browser without sendBeacon (or a failed beacon)
 * simply no-ops here; the existing 2s debounce stays the reliable path. The
 * server's eventId de-dup makes any duplicate (beacon + later debounce) idempotent.
 */
function flushAnalyticsOnLogin() {
    // Fire-and-forget — do NOT await. The login device event must leave NOW.
    return flushAnalyticsViaBeacon().catch(() => {});
}

/**
 * Last-breath diagnostic beacon (2026-08-31a, "Doris forced refresh" round 3).
 *
 * Doris's iPad+WeChat (iPad|tp5|wx) lost every post-login event on 2026-08-31
 * because the iOS WKWebView killed the page between login and the 2s debounce
 * flush. ALL existing flush paths fail to capture a forensic breadcrumb for
 * that failure mode:
 *   - flushAnalyticsViaBeacon (pagehide/visibilitychange) early-returns when
 *     the queue is empty (the very state at the moment of death).
 *   - csDetectRestartAndQueueDiagnostic only fires on the NEXT page load,
 *     so it cannot tell us what the dying tab actually saw.
 *
 * Fix: on every unload/visibility-hidden/beforeunload signal, send ONE small
 * device event carrying whatever forensic context we have at the moment of
 * death (current kill-surviving breadcrumb, queue length, build stamp, and
 * WHICH signal triggered the beacon). This is independent of analyticsQueue
 * so it always fires, even if the queue is empty. Lands server-side as a
 * single `device` event with `diagnostic:'lastBreath'`, forensically
 * decodable from one event so the next failure is debuggable.
 *
 * No risk: additive, fire-and-forget, dedup-safe (single-fire flag below
 * + server eventId de-dup). NOT a fix for data loss — only makes the next
 * loss self-describing so the real fix can be designed from data.
 */
let _lastBreathFired = false;
let _lastBreathBound = false;
function csLastBreathBeacon(cause) {
    if (_lastBreathFired) return;
    _lastBreathFired = true;
    // Best-effort studentId — try active user, then localStorage mirror.
    let studentId = null;
    if (typeof authActiveUser !== 'undefined' && authActiveUser && authActiveUser.id) {
        studentId = authActiveUser.id;
    } else {
        try {
            const saved = JSON.parse(localStorage.getItem('savedUsers') || '[]');
            if (Array.isArray(saved) && saved[0] && saved[0].id) studentId = saved[0].id;
        } catch { /* storage unavailable — beacon still ships, just anonymous */ }
    }
    if (!studentId) return; // no student to attribute the death to; nothing useful to send

    // Snapshot the kill-surviving breadcrumb + queue length at the moment of death.
    let breadcrumb = null;
    try { breadcrumb = JSON.parse(localStorage.getItem(CS_HB_KEY) || 'null'); } catch {}
    const queueLen = (typeof analyticsQueue !== 'undefined' && analyticsQueue.length) || 0;

    const event = {
        type: 'device',
        diagnostic: 'lastBreath',
        appVersion: (typeof APP_VERSION !== 'undefined') ? APP_VERSION : '?',
        timestamp: new Date().toISOString(),
        eventId: 'lb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        ps: (typeof csPageSessionId !== 'undefined' && csPageSessionId) ? csPageSessionId : undefined,
        lastBreath: {
            cause: cause || 'unknown',
            queueLenAtDeath: queueLen,
            breadcrumb: breadcrumb || undefined
        }
    };
    const body = JSON.stringify({ studentId, events: [event] });

    const url = (typeof API_BASE !== 'undefined' ? API_BASE : API_BASE_URL) + '/saveAnalytics';
    let sent = false;
    try {
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
            const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
            sent = navigator.sendBeacon(url, blob);
        }
    } catch { sent = false; }
    if (!sent && typeof fetch === 'function') {
        try { fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {}); }
        catch { /* truly offline at death — nothing more we can do */ }
    }
}
function bindLastBreathBeacon() {
    if (_lastBreathBound) return;
    _lastBreathBound = true;
    window.addEventListener('pagehide', () => csLastBreathBeacon('pagehide'));
    window.addEventListener('beforeunload', () => csLastBreathBeacon('beforeunload'));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') csLastBreathBeacon('visibilitychange:hidden');
    });
}

// Refresh the current account only. Expired or revoked sessions need a
// password in this tab. Leave the pending queue available for that retry.
async function trySilentRelogin(signal) {
    const owner = authActiveUser;
    if (!owner) return false;
    try {
        const me = savedProfileChoices().find(u=>u?.id === owner.id);
        if (!me) return false;
        const response = await resumeProfile(me,signal,owner);
        if (!response.ok) return false;
        const data = await response.json();
        if (signal?.aborted || !data?.token || owner !== authActiveUser ||
            data.id !== owner.id || data.needsPasswordChange) return false;
        acceptSession(data);
        delete owner.password;
        if (data.fullName) owner.fullName = data.fullName;
        saveActiveUserToCache();
        return true;
    } catch (_) { return false; }
}

function showStudentBootStatus(message, retry = false) {
    const status = document.getElementById('studentBootStatus');
    status.hidden = false;
    if (retry) window.studentBoot?.clearDeadline?.();
    document.getElementById('studentBootMessage').textContent = message;
    document.getElementById('studentBootRetry').hidden = !retry;
    window.BanBanFeedback?.issue('lesson', retry);
}

// Keep only the current login's timing. No account data or diagnostic request here.
let loginClock;
function noteLoginVisibility() {
    if (!loginClock || loginClock.ready != null) return;
    const now = performance.now();
    if (loginClock.hiddenAt != null) loginClock.hidden += now - loginClock.hiddenAt;
    loginClock.hiddenAt = document.hidden ? now : null;
}
function noteLoginStage(stage) {
    const now = performance.now();
    if (stage === 'sign-in-start') {
        loginClock = { start: now, hidden: 0, hiddenAt: document.hidden ? now : null };
        window.studentLoginTimings = null;
        document.addEventListener('visibilitychange', noteLoginVisibility);
    } else if (stage === 'sign-in-response' && loginClock) {
        loginClock.response = now;
    } else if (stage === 'lesson-ready') {
        document.removeEventListener('visibilitychange', noteLoginVisibility);
        const clock = loginClock;
        window.studentLoginTimings = null;
        if (!clock || clock.ready != null) return;
        noteLoginVisibility();
        clock.ready = now;
        const shell = performance.getEntriesByName('student-shell-ready')[0]?.startTime;
        const hasResponse = clock.response >= clock.start && clock.response <= now;
        window.studentLoginTimings = {
            shellMs: Number.isFinite(shell) ? Math.round(shell) : undefined,
            beforeLoginMs: shell <= clock.start ? Math.round(clock.start - shell) : undefined,
            startupMs: Math.round(now - clock.start),
            signInMs: hasResponse ? Math.round(clock.response - clock.start) : undefined,
            greetingMs: hasResponse ? Math.round(now - clock.response) : undefined,
            startupHiddenMs: Math.round(Math.min(clock.hidden, now - clock.start)),
            startupVisibleMs: Math.max(0, Math.round(now - clock.start - clock.hidden))
        };
    }
}
function markStudentStartup(stage) {
    try { if (window.studentBoot) noteLoginStage(stage); } catch (_) {}
    window.BanBanFeedback?.mark(stage);
    if (window.studentBoot && window.performance && performance.mark) {
        performance.mark('student-' + stage);
    }
}

function startStudentShell() {
    const boot = window.studentBoot;
    const testMode = new URLSearchParams(location.search).get('testMode') === 'true';
    boot.testMode = testMode;
    const retryProfile = !testMode && boot.takeProfile?.();
    if (!testMode && !retryProfile) {
        initAuth();
        document.getElementById('studentBootStatus').hidden = true;
        boot.clearDeadline?.();
        markStudentStartup('shell-ready');
    }
    registerAppUpdateServiceWorker();
    startVersionWatchdog();
    document.addEventListener('DOMContentLoaded', () => {
        boot.ready = !boot.failed && typeof loadContent === 'function' && !!window.StudyRuntime &&
            (!boot.grouped || !!window.LessonLoader);
        if (!boot.ready) {
            if (testMode || retryProfile || boot.pending) showStudentBootStatus('课程加载失败。', true);
            return;
        }
        boot.clearDeadline?.();
        boot.clearRetryFlag?.();
        window.BanBanFeedback?.mark('runtime-ready');
        if (boot.timedOut) window.BanBanFeedback?.issue('lesson', false);
        document.getElementById('studentRuntimeContent').hidden = false;
        document.getElementById('studentBootStatus').hidden = true;
        if (testMode) initAuth();
        if (retryProfile) {
            const { profiles, index } = retryProfile;
            showProfileSelection(profiles);
            const selected = document.querySelectorAll('#profile-list .profile-btn')[index];
            void loginWithProfile(profiles[index], selected);
        }
        if (boot.pending && authActiveUser === boot.pending) finishLogin();
        boot.pending = null;
    }, { once: true });
}

document.addEventListener('DOMContentLoaded', () => {
    if (window.studentBoot) return;
    initAuth();
    registerAppUpdateServiceWorker();
    startVersionWatchdog();
});

// ---------------------------------------------------------------------------
// APP-UPDATE BANNER + SERVICE WORKER
// ---------------------------------------------------------------------------
// A confirmed newer version asks for a refresh. A rejected save after silent
// sign-in recovery asks for sign-in again. Queued progress still follows the
// existing persistence and navigation/flush hooks.
//
// Consecutive missing responses do not identify a particular network cause.
// Keep this retry separate from version and authentication prompts.
let _netFailStreak = 0;
const NET_FAIL_BANNER_AFTER = 5;
let _netBannerShown = false;
function noteFlushNetworkFailure() {
    _netFailStreak++;
    if (_netFailStreak >= NET_FAIL_BANNER_AFTER && !_netBannerShown) {
        _netBannerShown = true;
        registerSaveBlockedBanner();
    }
}
function noteFlushNetworkSuccess() {
    _netFailStreak = 0;
    if (_netBannerShown && !_updateBannerReason && !_offlineFallback) {
        const banner = document.getElementById('appUpdateBanner');
        if (banner) banner.style.display = 'none';
        _netBannerShown = false;
    }
}
function registerSaveBlockedBanner() {
    if (_updateBannerReason) return;
    let banner = document.getElementById('appUpdateBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'appUpdateBanner';
        banner.style.cssText = [
            'position:fixed', 'left:0', 'right:0', 'bottom:0', 'z-index:999998',
            'background:#92400e', 'color:#fff', 'font-family:system-ui,sans-serif',
            'font-size:14px', 'padding:12px 16px', 'text-align:center', 'cursor:pointer',
            'box-shadow:0 -4px 12px rgba(0,0,0,.3)'
        ].join(';');
        banner.setAttribute('role', 'alert');
        try { document.body.appendChild(banner); } catch { return; }
    }
    banner.innerHTML = '⚠️ 进度还未确认保存。请检查网络，点击重试。';
    banner.onclick = () => { void flushAnalytics({ foreground: true }); };
    banner.style.display = 'block';
}
let _updateBannerReason = null;
function refreshForAppUpdate() {
    // Preserve the current screen and saved sign-in; refresh only this tab.
    const url = new URL(location.href);
    url.searchParams.set('_cb', String(Date.now()));
    location.replace(url.href);
}
function registerUpdateBanner(reason) {
    if (_updateBannerReason === 'version-watchdog' || _updateBannerReason === reason) return;
    _updateBannerReason = reason;
    const isUpdate = reason === 'version-watchdog';
    let banner = document.getElementById('appUpdateBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'appUpdateBanner';
        document.body.appendChild(banner);
    }
    banner.style.cssText = [
        'position:fixed', 'left:0', 'right:0', 'bottom:0', 'z-index:999998',
        'background:#b91c1c', 'color:#fff', 'font-family:system-ui,sans-serif',
        'text-align:center', 'box-shadow:0 -4px 12px rgba(0,0,0,.3)'
    ].join(';');
    banner.setAttribute('role', 'alert');
    banner.onclick = null;
    const action = document.createElement('button');
    action.type = 'button';
    action.style.cssText = 'display:block;width:100%;padding:12px 16px;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;cursor:pointer';
    action.textContent = isUpdate
        ? '班班已更新，点击刷新页面即可继续'
        : '无法同步进度，点击重新登录';
    action.onclick = isUpdate ? refreshForAppUpdate : showReloginOverlay;
    banner.replaceChildren(action);
    if (isUpdate) document.getElementById('reloginOverlay')?.remove();
}

// This form is also reachable from an interrupted save, without abandoning
// the lesson or moving its pending queue to a different student.
function showReloginOverlay() {
    if (document.getElementById('reloginOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'reloginOverlay';
    overlay.lang = 'zh-CN';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;overflow-y:auto;align-items:flex-start;align-items:safe center;touch-action:pan-y';
    overlay.innerHTML = `
      <div style="background:#1e293b;border-radius:16px;padding:28px 24px;max-width:340px;width:90%;text-align:center;color:#f1f5f9">
        <div style="font-size:36px;margin-bottom:12px">🔐</div>
        <h3 style="margin:0 0 8px;font-size:18px">需要重新登录</h3>
        <p style="margin:0 0 16px;font-size:13px;color:#94a3b8">密码可能已被老师修改，请输入当前密码</p>
        <input id="reloginPwd" type="password" placeholder="输入密码" style="width:100%;box-sizing:border-box;padding:12px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f1f5f9;font-size:16px;margin-bottom:12px" />
        <div id="reloginError" style="color:#f87171;font-size:13px;min-height:20px;margin-bottom:8px"></div>
        <button id="reloginSubmit" style="width:100%;padding:12px;border:none;border-radius:8px;background:#3b82f6;color:#fff;font-size:16px;font-weight:600;cursor:pointer">确认登录</button>
        <button id="reloginForce" style="width:100%;padding:10px;border:none;border-radius:8px;background:transparent;color:#64748b;font-size:13px;cursor:pointer;margin-top:8px">强制刷新页面</button>
      </div>`;
    document.body.appendChild(overlay);

    const reloginOwner = authActiveUser;
    const input = document.getElementById('reloginPwd');
    const errDiv = document.getElementById('reloginError');
    const submitBtn = document.getElementById('reloginSubmit');
    const forceBtn = document.getElementById('reloginForce');
    setTimeout(() => input.focus(), 100);

    submitBtn.onclick = async () => {
        const user = reloginOwner;
        if (!user?.id || user !== authActiveUser) {
            input.value = '';
            overlay.remove();
            return;
        }
        const pwd = input.value.trim();
        if (!pwd) { errDiv.innerText = '请输入密码'; return; }
        submitBtn.disabled = true;
        submitBtn.innerText = '登录中...';
        errDiv.innerText = '';
        try {
            const resp = await apiFetch(`${API_BASE}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: user.id, password: pwd })
            });
            if (resp.ok) {
                const data = await resp.json();
                if (authActiveUser !== user) {
                    input.value = '';
                    overlay.remove();
                    return;
                }
                if (data.id !== user.id || !data.token) throw Error('Sign-in could not be confirmed');
                if (data.needsPasswordChange) {
                    errDiv.innerText = '请先在另一台设备设置新密码，再回到这里保存。不要关闭页面。';
                    submitBtn.disabled = false;
                    submitBtn.innerText = '重试保存';
                    return;
                }
                acceptSession(data);
                // A valid sign-in can still save when the profile cache is full.
                input.value = '';
                if (typeof data.login === 'string' && data.login) user.login = data.login;
                if (_offlineFallback) connectedProfile(data);
                delete authActiveUser.password;
                saveActiveUserToCache();
                // Hide overlay + banner, retry the flush
                overlay.remove();
                if (_updateBannerReason === 'save-401') {
                    const banner = document.getElementById('appUpdateBanner');
                    if (banner) banner.style.display = 'none';
                    _updateBannerReason = null;
                }
                flushAnalytics();
            } else {
                errDiv.innerText = '密码不正确，请重试或联系老师';
                submitBtn.disabled = false;
                submitBtn.innerText = '确认登录';
            }
        } catch (e) {
            errDiv.innerText = '网络错误，请检查网络后重试';
            submitBtn.disabled = false;
            submitBtn.innerText = '确认登录';
        }
    };

    forceBtn.onclick = async () => {
        if (window.ClientDiagnostics) ClientDiagnostics.record('app_navigation', 'force-refresh button', true);
        // Unregister all service workers then hard-reload with cache bust
        try {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => r.unregister()));
        } catch {}
        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
        }
        location.replace(location.origin + location.pathname + '?_cb=' + Date.now());
    };
}

// Register a service worker that force-updates the whole app (including
// index.html) on every load. This is what actually rescues iOS/Android
// home-screen "PWA" shortcuts that pin the old HTML/JS and ignore Cache-Control
// max-age. Without it, a stale build can persist indefinitely on those devices.
function registerAppUpdateServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    try {
        navigator.serviceWorker.register('sw.js?v=' + APP_VERSION)
            .catch(e => console.warn('SW registration failed:', e));
    } catch (e) { /* SW unsupported — normal cache-busting still applies */ }
}

// ---------------------------------------------------------------------------
// VERSION WATCHDOG  (SW-independent self-heal for browsers WITHOUT service
// workers — most importantly WeChat's iOS in-app WebView, which is a WKWebView
// and has NO navigator.serviceWorker, AND aggressively caches index.html/JS
// while ignoring Cache-Control. Those clients never install our SW and can be
// pinned to a pre-July-2026 build forever, silently 401-ing to the server.)
//
// This polls a tiny version.json (fetched with cache:'no-store' so WeChat can't
// serve a cached copy) every 60s. When the live version is newer than the
// running APP_VERSION, offer a cache-busted refresh of the current page.
// Only a confirmed newer build changes the banner to the update message.
// ---------------------------------------------------------------------------
let _versionWatchdogStarted = false;
function _parseVersion(v) {
    // "2026-07-23c" -> [2026,7,23,99] (letters become a trailing minor so
    // "a"<"b"); allows simple greater-than comparison.
    const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})([a-z]?)$/);
    if (!m) return null;
    const letter = m[4] ? m[4].charCodeAt(0) - 96 : 0;
    return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10), letter];
}
function _versionGreater(live, running) {
    const a = _parseVersion(live), b = _parseVersion(running);
    if (!a || !b) return false;
    for (let i = 0; i < 4; i++) { if (a[i] !== b[i]) return a[i] > b[i]; }
    return false;
}
async function startVersionWatchdog() {
    if (_versionWatchdogStarted) return;
    _versionWatchdogStarted = true;
    const tick = async () => {
        try {
            const res = await fetch('version.json?v=' + Date.now(), { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                if (data && data.version && _versionGreater(data.version, APP_VERSION)) {
                    registerUpdateBanner('version-watchdog');
                }
            }
        } catch { /* offline / blocked — try again next tick */ }
    };
    // Check once shortly after load (catches a stale build immediately) + every 60s.
    setTimeout(tick, 5000);
    setInterval(tick, 60000);
}

// The profile picker is a convenience. An unavailable or damaged list must
// leave password sign-in usable without deleting anyone's saved queue.
function savedProfileChoices() {
    let profiles = [];
    try {
        const stored = JSON.parse(localStorage.getItem('savedUsers') || '[]');
        if (Array.isArray(stored)) profiles = stored.filter(user => user && user.id);
    } catch {}
    const admin = getRememberedAdmin();
    if (admin) {
        profiles = profiles.filter(user => user.id !== admin.id);
        profiles.unshift({id:admin.id,login:admin.login,name:admin.name,role:'admin',rememberedAdmin:true,avatar:'🛡️'});
    }
    return profiles;
}

function initAuth() {
    // Only run on pages that have the student UI (not teacher_dashboard.html)
    if (!document.getElementById('loginOverlay')) return;

    // Check for test mode (teacher testing student content)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('testMode') === 'true') {
        isTestMode = true;
        const studentName = urlParams.get('studentName') || 'Test Student';
        const studentAvatar = urlParams.get('studentAvatar') || '👤';
        const studentBook = urlParams.get('studentBook') || '';
        const studentUnit = urlParams.get('studentUnit') || '';
        const studentPage = urlParams.get('studentPage') || '';
        const studentClassTime = urlParams.get('studentClassTime') || '';

        authActiveUser = {
            id: 'test-mode',
            name: studentName,
            avatar: studentAvatar,
            role: 'student',
            classTime: studentClassTime,
            book: studentBook,
            unit: studentUnit,
            page: studentPage
        };

        // Hide start screen and go directly to greeting
        document.getElementById('startScreen').classList.add('hidden');
        selectedStudent = studentName;
        if (studentBook && studentUnit && studentPage) {
            loadContent();
        } else if (studentClassTime) {
            resolveContentFromClassTime(studentClassTime, studentName);
        }

        document.getElementById('startScreen').classList.remove('hidden');
        ['step-day', 'step-time', 'step-student', 'step-book', 'step-unit'].forEach(id => {
            document.getElementById(id).classList.add('hidden');
        });
        document.getElementById('step-greeting').classList.remove('hidden');
        document.getElementById('greeting-text').innerText = `Hello, ${studentName}!`;
        document.getElementById('greeting-avatar').innerText = studentAvatar || '👤';
        return;
    }

    // Hide start screen if it is visible
    document.getElementById('startScreen')?.classList.add('hidden');
    
    const savedUsers = savedProfileChoices();
    if (savedUsers.length > 0) {
        showProfileSelection(savedUsers);
    } else {
        showLoginScreen(true); // true means no cancel button since no profiles exist
    }
}

function hideAllAuthScreens() {
    document.getElementById('profileSelectionOverlay').classList.add('hidden');
    document.getElementById('loginOverlay').classList.add('hidden');
    document.getElementById('changePasswordOverlay').classList.add('hidden');
    document.getElementById('avatarSelectionOverlay').classList.add('hidden');
}

function showProfileSelection(users) {
    hideAllAuthScreens();
    const overlay = document.getElementById('profileSelectionOverlay');
    overlay.classList.remove('hidden');
    
    const container = document.getElementById('profile-list');
    container.innerHTML = '';
    
    users.forEach(user => {
        const btn = document.createElement(user.rememberedAdmin ? 'button' : 'div');
        if (user.rememberedAdmin) {
            btn.type = 'button';
            btn.dataset.rememberedAdmin = 'true';
            btn.setAttribute('aria-label', 'Sign in as admin: ' + user.name);
        }
        btn.className = 'profile-btn flex flex-col items-center gap-2 cursor-pointer transform hover:scale-110 transition-transform';
        btn.onclick = () => loginWithProfile(user, btn);
        
        const img = document.createElement('div');
        img.className = 'w-24 h-24 sm:w-32 sm:h-32 rounded-md flex items-center justify-center text-5xl bg-[#333] border-4 border-transparent hover:border-white transition-all shadow-lg';
        img.innerText = user.avatar || '👤';
        
        const name = document.createElement('span');
        name.className = 'text-gray-300 font-bold text-lg mt-2';
        name.innerText = user.name;
        
        btn.appendChild(img);
        btn.appendChild(name);
        if (user.rememberedAdmin) {
            const group = document.createElement('div');
            group.className = 'flex flex-col items-center';
            const badge = document.createElement('small');
            badge.textContent = 'Admin / 管理员';
            badge.className = 'text-gray-400';
            btn.appendChild(badge);
            const forget = document.createElement('button');
            forget.type = 'button';
            forget.textContent = 'Forget / 忘记';
            forget.className = 'text-sm text-gray-400 hover:text-white underline mt-2';
            forget.dataset.forgetAdmin = 'true';
            forget.onclick = () => {
                if (window.authLoading) return;
                if (!forgetAdminSession(user.id)) {
                    alert('Could not remove the saved sign-in. Clear this site’s browser data to forget it.');
                    return;
                }
                const remaining = savedProfileChoices();
                if (remaining.length) showProfileSelection(remaining);
                else showLoginScreen(true);
            };
            group.appendChild(btn);
            group.appendChild(forget);
            container.appendChild(group);
        } else container.appendChild(btn);
    });
    
    // Add "添加新用户" button
    const addBtn = document.createElement('div');
    addBtn.className = 'profile-btn flex flex-col items-center gap-2 cursor-pointer transform hover:scale-110 transition-transform';
    addBtn.onclick = () => { if (!window.authLoading) showLoginScreen(false); };
    
    const addImg = document.createElement('div');
    addImg.className = 'w-24 h-24 sm:w-32 sm:h-32 rounded-md border-4 border-gray-600 flex items-center justify-center text-5xl text-gray-500 hover:text-white hover:border-white bg-transparent transition-all shadow-lg';
    addImg.innerHTML = '+';
    
    const addText = document.createElement('span');
    addText.className = 'text-gray-300 font-bold text-lg mt-2';
    addText.innerText = '添加新用户';
    
    addBtn.appendChild(addImg);
    addBtn.appendChild(addText);
    container.appendChild(addBtn);
}

async function readStudentLoginResponse(response) {
    try {
        const data = await response.json();
        markStudentStartup('sign-in-response');
        return data;
    } catch (error) {
        window.BanBanFeedback?.mark('sign-in-payload-invalid');
        throw error;
    }
}

async function loginWithRememberedAdmin(user, clickedBtn) {
    if (window.authLoading) return;
    const saved = getRememberedAdmin();
    if (!saved || saved.id !== user.id) {
        showLoginScreen(!savedProfileChoices().length);
        document.getElementById('login-username').value = user.login || '';
        return;
    }
    window.authLoading = true;
    clickedBtn.disabled = true;
    clickedBtn.setAttribute('aria-busy','true');
    const label = clickedBtn.querySelector('span');
    const oldLabel = label?.textContent;
    if (label) label.textContent = 'Signing in…';
    const openPassword = () => {
        showLoginScreen(!savedProfileChoices().length);
        document.getElementById('login-username').value = user.login || '';
        const error = document.getElementById('login-error');
        error.textContent = '管理员登录已过期，请重新登录。 / Admin sign-in expired. Please sign in again.';
        error.classList.remove('hidden');
    };
    try {
        // Only the server can confirm the selected account and live admin role.
        const response = await apiFetch(API_BASE+'/login',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({id:saved.id,resume:true})
        },undefined,saved.token);
        if (response.status === 401 || response.status === 403) {
            forgetAdminSession(saved.id,saved.token);
            openPassword();
            return;
        }
        if (!response.ok) throw Error('Admin sign-in unavailable');
        const data = await response.json();
        if (data.id !== saved.id || data.role !== 'admin' || !data.token || data.needsPasswordChange) {
            forgetAdminSession(saved.id,saved.token);
            openPassword();
            return;
        }
        // A concurrent Forget action must not silently recreate trusted access.
        if (getRememberedAdmin()?.token !== saved.token) {
            openPassword();
            return;
        }
        // Keep the original remembered token's server expiry. The renewed
        // verified token is only the active dashboard tab credential.
        acceptSession(data);
        window.location.href = 'teacher_dashboard.html';
    } catch (_) {
        alert('Could not verify your admin account. Check your connection and try again.');
    } finally {
        window.authLoading = false;
        clickedBtn.disabled = false;
        clickedBtn.removeAttribute('aria-busy');
        if (label) label.textContent = oldLabel;
    }
}
async function loginWithProfile(user, clickedBtn) {
    if (user?.rememberedAdmin && user.role === 'admin') return loginWithRememberedAdmin(user, clickedBtn);
    if (user?.role && user.role !== 'student') {
        showLoginScreen(false);
        document.getElementById('login-username').value = user.login || '';
        return;
    }
    // Prevent double-clicks while a login is already in progress
    if (window.authLoading) return;
    window.authLoading = true;
    markStudentStartup('sign-in-start');

    // Only after an explicit choice, overlap the public book download with
    // sign-in. A saved assignment is a hint, never the authority for practice.
    if (window.studentBoot?.grouped) {
        window.studentBoot.courseHint = user.book;
        window.LessonLoader?.hint(user.book);
    }

    // --- Visual feedback: dim all profiles, show spinner on the clicked one ---
    const allProfileBtns = document.querySelectorAll('#profile-list .profile-btn');
    const originalAvatar = clickedBtn ? clickedBtn.querySelector('div')?.innerText : null;
    const originalName = clickedBtn ? clickedBtn.querySelector('span')?.innerText : null;
    allProfileBtns.forEach(b => {
        if (b !== clickedBtn) {
            b.style.opacity = '0.35';
            b.style.pointerEvents = 'none';
        }
    });
    if (clickedBtn) {
        clickedBtn.style.pointerEvents = 'none';
        const avatarDiv = clickedBtn.querySelector('div');
        const nameSpan = clickedBtn.querySelector('span');
        if (avatarDiv) avatarDiv.innerHTML = '<i class="fas fa-circle-notch fa-spin text-white"></i>';
        if (nameSpan) nameSpan.innerText = '登录中...';
    }

    // Helper to restore the profile list UI (used on failure / fallback)
    function restoreProfileUI() {
        window.LessonLoader?.cancel();
        if (window.studentBoot) window.studentBoot.courseHint = null;
        allProfileBtns.forEach(b => {
            b.style.opacity = '';
            b.style.pointerEvents = '';
        });
        if (clickedBtn) {
            const avatarDiv = clickedBtn.querySelector('div');
            const nameSpan = clickedBtn.querySelector('span');
            if (avatarDiv) avatarDiv.innerText = originalAvatar || '👤';
            if (nameSpan) nameSpan.innerText = originalName || '';
        }
        window.authLoading = false;
    }

    try {
        const response = await resumeProfile(user);
        if (response.status === 401) {
            window.BanBanFeedback?.mark('sign-in-rejected');
            window.BanBanFeedback?.issue('sign-in', true);
            // Cached password is stale — show login form instead of silent fallback
            window.authLoading = false;
            restoreProfileUI();
            showLoginScreen(false);
            const errorDiv = document.getElementById('login-error');
            errorDiv.innerText = `"${user.name}"的密码可能已被修改，请重新输入密码。`;
            errorDiv.classList.remove('hidden');
            document.getElementById('login-username').value = user.login || '';
            return;
        }
        if (response.ok) {
            const data = await readStudentLoginResponse(response);
            if (data.id !== user.id || !data.token || data.role && data.role !== 'student') {
                restoreProfileUI();
                showLoginScreen(false);
                return;
            }
            acceptSession(data);
            authActiveUser = {
                id: data.id,
                login: user.login,
                name: data.fullName,
                avatar: data.avatar,
                role: data.role,
                classTime: data.classTime,
                book: data.book,
                unit: data.unit,
                page: data.page,
                srState: data.srState || { vocab: {}, sentences: {}, sentencePairs: {} },
                srSeq: data.srSeq || 0,
                sessionCount: data.sessionCount || 0,
                targets: data.targets || [],
                analytics: data.analytics || [],
                teacher: data.teacher || null,
                vsPromoSeen: !!data.vsPromoSeen,
                previewAssignments: data.previewAssignments || [],
                previewNotes: data.previewNotes || {}
            };
            window.authLoading = false;
            if (data.needsPasswordChange) {
                // Keep the same verified progress during an administrator reset.
                showChangePasswordScreen(data.fullName);
                return;
            }
            saveUserToLocalAndStart(authActiveUser);
            return;
        }
    } catch(e) {
        console.warn("Failed to refresh profile from server, falling back to local cache", e);
    }

    // Fallback to cached user if offline or server error
    // A cached profile alone cannot establish which student owns the
    // browser's stored token. Hold saves until this profile reconnects.
    tabSessionToken = null;
    _offlineFallback = true;
    window.BanBanFeedback?.mark('cached-profile');
    authActiveUser = user;
    window.authLoading = false;
    finishLogin();
    if (_offlineFallback) showOfflineBanner();
}

// --- OFFLINE FALLBACK BANNER (total connectivity failure) ---
let _offlineFallback = false;
let _offlineRetryTimer = null;

function showOfflineBanner() {
    if (!_offlineRetryTimer) _offlineRetryTimer = setInterval(retryOfflineLogin, 30000);
    if (_updateBannerReason) return;
    let banner = document.getElementById('appUpdateBanner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'appUpdateBanner';
        banner.style.cssText = [
            'position:fixed', 'left:0', 'right:0', 'bottom:0', 'z-index:999998',
            'background:#b45309', 'color:#fff', 'font-family:system-ui,sans-serif',
            'font-size:14px', 'padding:12px 16px', 'text-align:center',
            'box-shadow:0 -4px 12px rgba(0,0,0,.3)'
        ].join(';');
        banner.setAttribute('role', 'alert');
        document.body.appendChild(banner);
    }
    banner.innerHTML = '⚠️ 无法连接服务器 — 进度暂时无法保存，请检查网络';
    banner.onclick = () => retryOfflineLogin();
    banner.style.display = 'block';
}

function connectedProfile(data) {
    const localSessionCount = authActiveUser.sessionCount;
    authActiveUser.srState = data.srState || {vocab:{},sentences:{},sentencePairs:{}};
    authActiveUser.sessionCount = data.sessionCount ?? authActiveUser.sessionCount;
    authActiveUser.srSeq = data.srSeq || 0;
    if (typeof rebasePendingSR === 'function') rebasePendingSR(localSessionCount);
    authActiveUser.targets = data.targets || authActiveUser.targets;
    authActiveUser.analytics = data.analytics || authActiveUser.analytics;
    _offlineFallback = false;
    clearInterval(_offlineRetryTimer);
    _offlineRetryTimer = null;
    delete authActiveUser.password;
    saveActiveUserToCache();
    const banner = document.getElementById('appUpdateBanner');
    if (banner && !_updateBannerReason) banner.style.display = 'none';
}

async function retryOfflineLogin() {
    if (!_offlineFallback || !authActiveUser) return;
    const owner = authActiveUser;
    try {
        const res = await resumeProfile(owner,undefined,owner);
        if (owner !== authActiveUser || !_offlineFallback) return;
        if (res.status === 401) {
            clearInterval(_offlineRetryTimer);
            _offlineRetryTimer = null;
            registerUpdateBanner('save-401');
            return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (owner !== authActiveUser || owner.id !== data.id || !_offlineFallback || !data.token) return;
        if (data.needsPasswordChange) {
            registerUpdateBanner('save-401');
            return;
        }
        acceptSession(data);
        connectedProfile(data);
        if (analyticsQueue.length > 0) flushAnalytics();
    } catch (_) { /* still offline */ }
}

function showLoginScreen(isFirstTime = false) {
    hideAllAuthScreens();
    document.getElementById('loginOverlay').classList.remove('hidden');
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
    
    const cancelBtn = document.getElementById('login-cancel-btn');
    if (isFirstTime) {
        cancelBtn.classList.add('hidden');
    } else {
        cancelBtn.classList.remove('hidden');
    }
}

function cancelLogin() {
    const savedUsers = savedProfileChoices();
    if (savedUsers.length > 0) {
        showProfileSelection(savedUsers);
    }
}

async function handleLoginSubmit() {
    // Prevent double-clicks while a login is already in progress
    if (window.authLoading) return;

    const loginVal = document.getElementById('login-username').value.trim();
    const passVal = document.getElementById('login-password').value.trim();
    const errorDiv = document.getElementById('login-error');
    const submitBtn = document.querySelector('#loginOverlay .game-btn.bg-red-600');
    const cancelBtn = document.getElementById('login-cancel-btn');
    const usernameInput = document.getElementById('login-username');
    const passwordInput = document.getElementById('login-password');
    
    if (!loginVal || !passVal) {
        errorDiv.innerText = "请输入用户名和密码。";
        errorDiv.classList.remove('hidden');
        return;
    }

    // --- Visual feedback: disable form, show spinner on button ---
    const canCancel = cancelBtn && !cancelBtn.classList.contains('hidden');
    window.authLoading = true;
    markStudentStartup('sign-in-start');
    window.BanBanFeedback?.issue('sign-in', false);
    errorDiv.classList.add('hidden');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '登录中... <i class="fas fa-circle-notch fa-spin ml-2"></i>';
        submitBtn.classList.add('opacity-70', 'cursor-not-allowed');
    }
    if (usernameInput) usernameInput.disabled = true;
    if (passwordInput) passwordInput.disabled = true;
    if (cancelBtn) cancelBtn.classList.add('hidden');

    // A family may add another student without reloading this document.
    // Restore the form after success as well as after a rejected login.
    function restoreLoginUI() {
        window.authLoading = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '登录';
            submitBtn.classList.remove('opacity-70', 'cursor-not-allowed');
        }
        if (usernameInput) usernameInput.disabled = false;
        if (passwordInput) passwordInput.disabled = false;
        if (canCancel) cancelBtn.classList.remove('hidden');
    }
    
    try {
        const response = await apiFetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login: loginVal, password: passVal })
        });
        
        if (!response.ok) {
            window.BanBanFeedback?.mark('sign-in-rejected');
            window.BanBanFeedback?.issue('sign-in', true);
            const errText = await response.text();
            errorDiv.innerText = errText || "登录失败。";
            errorDiv.classList.remove('hidden');
            restoreLoginUI();
            return;
        }
        
        const data = await readStudentLoginResponse(response);
        acceptSession(data);
        authActiveUser = {
            id: data.id,
            login: loginVal,
            name: data.fullName,
            avatar: data.avatar,
            role: data.role,
            classTime: data.classTime,
            book: data.book,
            unit: data.unit,
            page: data.page,
            srState: data.srState || { vocab: {}, sentences: {}, sentencePairs: {} },
            srSeq: data.srSeq || 0,
            sessionCount: data.sessionCount || 0,
            targets: data.targets || [],
            analytics: data.analytics || [],
            teacher: data.teacher || null,
            vsPromoSeen: !!data.vsPromoSeen,
            previewAssignments: data.previewAssignments || [],
                    previewNotes: data.previewNotes || {}
        };
        
        restoreLoginUI();
        usernameInput.value = '';
        passwordInput.value = '';
        if (data.needsPasswordChange) {
            showChangePasswordScreen(data.fullName);
        } else if (data.role === 'admin') {
            saveUserToLocalAndStart(authActiveUser);
        } else if (!data.avatar) {
            showAvatarSelectionScreen();
        } else {
            saveUserToLocalAndStart(authActiveUser);
        }
    } catch (e) {
        window.BanBanFeedback?.issue('sign-in', true);
        errorDiv.innerText = "连接服务器出错。";
        errorDiv.classList.remove('hidden');
        restoreLoginUI();
    }
}

function showChangePasswordScreen(name) {
    hideAllAuthScreens();
    document.getElementById('changePasswordOverlay').classList.remove('hidden');
    document.getElementById('change-pw-greeting').innerText = `你好，${name}`;
    document.getElementById('change-pw-error').classList.add('hidden');
    document.getElementById('new-password').value = '';
}

async function handleChangePasswordSubmit() {
    const owner = authActiveUser;
    const newPass = document.getElementById('new-password').value.trim();
    const errorDiv = document.getElementById('change-pw-error');
    
    if (!newPass) {
        errorDiv.innerText = "请输入新密码。";
        errorDiv.classList.remove('hidden');
        return;
    }
    
    try {
        const response = await apiFetch(`${API_BASE}/changePassword`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: authActiveUser.id, newPassword: newPass })
        });
        
        if (!response.ok) {
            errorDiv.innerText = "修改密码失败。";
            errorDiv.classList.remove('hidden');
            return;
        }
        
        const result = await response.json();
        if (authActiveUser !== owner) return;
        document.getElementById('new-password').value = '';
        if (result.token) acceptSession({...owner,token:result.token,needsPasswordChange:false});
        delete owner.password;
        showAvatarSelectionScreen();
    } catch (e) {
        errorDiv.innerText = "连接服务器出错。";
        errorDiv.classList.remove('hidden');
    }
}

function showAvatarSelectionScreen() {
    hideAllAuthScreens();
    document.getElementById('avatarSelectionOverlay').classList.remove('hidden');
    document.getElementById('avatar-error').classList.add('hidden');
}

async function selectAvatar(avatarEmoji) {
    const errorDiv = document.getElementById('avatar-error');
    
    try {
        const response = await apiFetch(`${API_BASE}/updateAvatar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: authActiveUser.id, avatar: avatarEmoji })
        });
        
        if (!response.ok) {
            errorDiv.innerText = "更新头像失败。";
            errorDiv.classList.remove('hidden');
            return;
        }
        
        authActiveUser.avatar = avatarEmoji;
        saveUserToLocalAndStart(authActiveUser);
    } catch (e) {
        errorDiv.innerText = "连接服务器出错。";
        errorDiv.classList.remove('hidden');
    }
}

function saveUserToLocalAndStart(user) {
    if (window.StudyRecovery && authActiveUser && authActiveUser.id !== user.id) StudyRecovery.detach();
    if (window.GameRecovery && authActiveUser && authActiveUser.id !== user.id) GameRecovery.detach();
    if (window.PracticeTelemetry && authActiveUser && authActiveUser.id !== user.id) PracticeTelemetry.detach('account_changed');
    authActiveUser = user;
    // Caching is optional. A quota failure must not turn a verified login
    // into an offline profile or block this account's pending uploads.
    saveActiveUserToCache();
    try { localStorage.setItem('activeUserId', user.id); } catch {}
    finishLogin();
}

/**
 * Updates the currently active user in the local storage cache.
 * HARDENED (2026-08-25, "Doris refresh" fix): this runs after EVERY queued
 * event and serializes the user's WHOLE analytics history, so it is the most
 * quota-hungry localStorage write in the app. An unguarded setItem throwing
 * QuotaExceededError here propagates into queueExerciseEvent/queueSessionEvent
 * and aborts the session-completion path mid-way. Never throw; on quota error
 * retry with a trimmed analytics mirror (the server remains the source of
 * truth — full history is re-fetched on every login).
 */
function saveActiveUserToCache() {
    if (!authActiveUser) return;
    try {
        let savedUsers = JSON.parse(localStorage.getItem('savedUsers') || '[]');
        savedUsers = savedUsers.filter(u => u.id !== authActiveUser.id);
        const {password,token,...profile} = authActiveUser;
        if (!profile.role || profile.role === 'student') savedUsers.unshift(profile);
        try {
            localStorage.setItem('savedUsers', JSON.stringify(savedUsers));
        } catch {
            // Storage full (likely the analytics mirror): retry once with the
            // most recent 500 events only.
            const original = authActiveUser.analytics;
            if (Array.isArray(original) && original.length > 500) {
                if (profile.role && profile.role !== 'student') return;
                savedUsers[0] = { ...profile, analytics:original.slice(-500) };
                try { localStorage.setItem('savedUsers', JSON.stringify(savedUsers)); } catch {}
            }
        }
    } catch { /* storage unavailable — non-fatal */ }
}

// The full loader has already run on older pages and in the placement wizard.
// Gate all SR, auto-advance and resume work on a complete assignment.
function ensureStudentLessons(user) {
    const boot = window.studentBoot;
    if (!boot?.grouped) return false;
    const ready = window.LessonLoader.assignment(user);
    if (!ready) return false;
    const current = () => authActiveUser === user && boot.lessonRequest === ready;
    boot.lessonRequest = ready;
    showStudentBootStatus('正在加载课程…');
    boot.armDeadline?.(() => showStudentBootStatus('课程仍在加载…', true));
    return ready.then(() => {
        if (!current()) return;
        boot.lessonRequest = null;
        boot.clearDeadline?.();
        document.getElementById('studentBootStatus').hidden = true;
        finishStudentLogin();
    }, () => {
        if (!current()) return;
        const retry = new URL(location.href);
        retry.searchParams.set('lessons', 'legacy');
        document.getElementById('studentBootRetry').href = retry.href;
        showStudentBootStatus('课程加载失败，请重新加载。', true);
    });
}

function finishLogin() {
    hideAllAuthScreens();

    // Redirect teachers and admins to the dashboard
    if (authActiveUser && (authActiveUser.role === 'BM' || authActiveUser.role === 'admin')) {
        window.location.href = 'teacher_dashboard.html';
        return;
    }

    const boot = window.studentBoot;
    if (boot?.grouped) {
        boot.courseHint = null;
        if (!boot.ready && !boot.failed) window.LessonLoader?.ensure(authActiveUser)?.catch(() => {});
    }
    if (boot && !boot.ready) {
        boot.pending = authActiveUser;
        boot.canResume = !_offlineFallback;
        showStudentBootStatus(boot.failed ? '课程加载失败。' : '正在加载课程…', boot.failed);
        if (!boot.failed) boot.armDeadline?.(() => showStudentBootStatus('课程仍在加载…', true));
        else if (!_offlineFallback) boot.tryRecovery?.();
        return;
    }

    return ensureStudentLessons(authActiveUser) || finishStudentLogin();
}

function finishStudentLogin() {
    // Both saved-profile and password login arrive here, including a login
    // completed before the deferred runtime. Hydrate BEFORE the first enqueue
    // can overwrite a previous browser session's pending work.
    resetInMemorySessionState();
    resetSaveRecovery();
    reloadAnalyticsQueueForActiveUser();
    window.BanBanFeedback?.practice?.reset(analyticsQueue);
    loadPersistedSR();
    window.PracticeSaveStatus?.refresh();
    window.PreviewNotes?.remapPlacement(authActiveUser);

    // FIX #2: arm the pagehide/visibilitychange flush now that a student is
    // logged in, so a tab-close / app-background right after game-over still
    // ships the queued analytics.
    bindUnloadAnalyticsFlush();

    // FIX #5 (2026-08-31a): arm the last-breath diagnostic beacon so the NEXT
    // tab-death (WeChat WKWebView kill on iPad, app reload, OS memory pressure)
    // leaves a single forensically decodable server event — even when the
    // analytics queue is empty. Independent of bindUnloadAnalyticsFlush so a
    // kill at any time (not only mid-flush) is self-describing.
    bindLastBreathBeacon();

    // Restart telemetry — ORDER IS LOAD-BEARING (fixed 2026-08-26c after the
    // 2026-08-26 field data showed only self-reads): detection MUST run
    // BEFORE csNewPageSession()/csPageHeartbeat(). Reasons:
    //   1. csPageHeartbeat overwrites the shared breadcrumb key with THIS
    //      page's ps — a later detection would read its own breadcrumb and
    //      either self-report a bogus kill or (with the same-ps guard) never
    //      report anything at all.
    //   2. csNewPageSession clears the csCleanUnload marker set by the
    //      previous page's graceful pagehide — detection must still see it.
    // A genuine kill always leaves a breadcrumb whose ps differs from the
    // page session we are about to start.
    csDetectRestartAndQueueDiagnostic();

    // Restart telemetry (2026-08-26a): this page load is a new page-session.
    // On Doris's iPad the WebKit WebContent process is killed mid-session
    // and the browser silently reloads ("此网页已重新载入"); the breadcrumb
    // below survives the kill and lets the NEXT load report when and where
    // the previous one died. Runs BEFORE queueDeviceInfoEvent so the login
    // device event already carries this page-session id.
    csNewPageSession();
    if (window.PracticeTelemetry && !isTestMode) PracticeTelemetry.attach(authActiveUser, queuePracticeLifecycle);
    // 2026-08-26b: stamp a compact device signature into the breadcrumb so a
    // restart diagnostic is self-describing across devices (Doris is now
    // testing iPhone vs iPad). Format: platform|tp<touchpoints>|wx/br —
    // e.g. "iPad|tp5|wx", "MacIntel|tp5|br" (iPadOS Safari spoofs Macintosh),
    // "iPhone|tp5|wx". Lands in pageState.dev of the diagnostic event.
    try {
        const ua = navigator.userAgent || '';
        csPageHeartbeat({
            dev: (navigator.platform || '?') + '|tp' + (navigator.maxTouchPoints || 0)
                + '|' + (ua.includes('MicroMessenger') ? 'wx' : 'br')
        });
    } catch { csPageHeartbeat(); }

    // OS census: record what device/OS this student logs in from (once per
    // device per day). Runs after the teacher redirect so only students count.
    queueDeviceInfoEvent();

    // Location runs independently of login and uses the normal analytics queue.
    void csMaybeCaptureGeo();

    // 2026-08-28a: ship the login event IMMEDIATELY (beacon, non-blocking) so a
    // startup kill leaves its login breadcrumb on the server instead of a total
    // blackout. The 2s debounce below remains the reliable in-session path.
    flushAnalyticsOnLogin();

    // Drain whatever is queued (backlog + any restart diagnostic queued at
    // the top of finishLogin) so it rides the first flush.
    if (analyticsQueue.some(e => e?.type === 'session')) {
        // The previous page may have exhausted the browser's keepalive budget.
        // Seek a receipt on a normal POST even if the login beacon was accepted.
        void flushAnalytics({ foreground: true });
    } else if (analyticsQueue.length > 0) scheduleAnalyticsFlush();

    // Auto-resolve the student's class content
    if (authActiveUser) {
        selectedStudent = authActiveUser.fullName || authActiveUser.name;
        if (authActiveUser.book && authActiveUser.unit && authActiveUser.page) {
            window.PhonicsPictureBookStudy?.retryAdvance();
            // Priority: Directly use content assigned from DB
            // STICKY ADVANCE first (2026-09-08): a previously-decided advance
            // is applied, not re-litigated — then the normal check runs.
            if (typeof reapplyPendingPageAdvance === 'function') reapplyPendingPageAdvance();
            if (authActiveUser.book !== 'Phonics1') checkAndAdvancePageIfAllOnCooldown();
            loadContent();
        } else if (authActiveUser.classTime) {
            // Fallback: Resolve via classTime mapping
            resolveContentFromClassTime(authActiveUser.classTime, authActiveUser.name);
        }
    }

    // Show the start screen but skip directly to the greeting step
    document.getElementById('startScreen').classList.remove('hidden');

    // Hide all wizard steps
    ['step-day', 'step-time', 'step-student', 'step-book', 'step-unit'].forEach(id => {
        document.getElementById(id).classList.add('hidden');
    });

    // Show greeting directly
    document.getElementById('step-greeting').classList.remove('hidden');
    document.getElementById('greeting-text').innerText = `Hello, ${authActiveUser.name}!`;
    document.getElementById('greeting-avatar').innerText = authActiveUser.avatar || '👤';
    markStudentStartup('lesson-ready');
    const speechUser = authActiveUser;
    window.SpeechStatus?.beginSession?.();
    // Give the greeting, recovery prompts and lesson media the first turn.
    // Entering Study or Game can still begin preparation immediately.
    const warmSpeech = () => {
        if (authActiveUser === speechUser) window.SpeechStatus?.start?.();
    };
    requestAnimationFrame(() => requestAnimationFrame(() => {
        if (window.requestIdleCallback) window.requestIdleCallback(warmSpeech, { timeout: 1500 });
        else setTimeout(warmSpeech, 600);
    }));
    if (window.ClientDiagnostics && !isTestMode) ClientDiagnostics.attach(authActiveUser, APP_VERSION);

    // Handle target banner
    const targetBanner = document.getElementById('greeting-target-banner');
    const targetText = getActiveTargetText();
    if (targetText) {
        targetBanner.innerText = targetText;
        targetBanner.classList.remove('hidden');
    } else {
        targetBanner.classList.add('hidden');
    }
    // Refresh the notes button immediately; recovery prompts get the first turn.
    const loginUser = authActiveUser;
    if (window.PreviewNotes) PreviewNotes.onLogin({ defer: true });
    const continueNotes = () => {
        if (authActiveUser === loginUser && window.PreviewNotes) PreviewNotes.continueLogin();
    };
    const gameLookup = window.GameRecovery ? GameRecovery.onLogin(() => {}, true) : Promise.resolve();
    const afterStudy = resumed => {
        if (authActiveUser !== loginUser) return;
        if (resumed) { continueNotes(); return; }
        gameLookup.then(() => {
            if (authActiveUser !== loginUser) return;
            if (window.GameRecovery) GameRecovery.showOfferOr(continueNotes);
            else continueNotes();
        });
    };
    if (window.StudyRecovery) StudyRecovery.onLogin(afterStudy);
    else afterStudy(false);
}

/**
 * Maps a classTime string like "Sat 14:50" to the correct CLASS_CONFIG entry
 * and calls loadContent() so the games have the right vocab/sentences.
 */
function resolveContentFromClassTime(classTime, studentName) {
    const dayMap = {
        'Mon': '周一', 'Tue': '周二', 'Wed': '周三',
        'Thu': '周四', 'Fri': '周五', 'Sat': '周六', 'Sun': '周日'
    };

    // classTime format: "Sat 14:50" or "Mon/Thu 19:50"
    const parts = classTime.split(' ');
    if (parts.length < 2) return;

    const timeStr = parts[1]; // e.g. "14:50"
    const dayKeys = parts[0].split('/'); // e.g. ["Mon", "Thu"] or ["Sat"]

    // Try each day abbreviation until we find a matching config entry
    for (const dayAbbr of dayKeys) {
        const dayZh = dayMap[dayAbbr];
        if (!dayZh || !CLASS_CONFIG[dayZh]) continue;

        const daySlots = CLASS_CONFIG[dayZh];
        // Find the slot whose start time matches (e.g. "1450" matches "14:50")
        for (const slotKey of Object.keys(daySlots)) {
            const slotStart = slotKey.substring(0, 4); // e.g. "1450"
            const csvTime = timeStr.replace(':', '');   // e.g. "1450"
            if (slotStart === csvTime) {
                // Found the matching slot — set the wizard state variables
                selectedDay = dayZh;
                selectedTime = slotKey;
                selectedStudent = studentName;
                loadContent();
                return;
            }
        }
    }
    console.warn('Could not auto-resolve classTime:', classTime);
}

function goBackToProfiles() {
    window.LessonLoader?.cancel();
    if (typeof cancelStudyCue === 'function') cancelStudyCue();
    if (window.studentBoot?.lessonRequest) {
        studentBoot.lessonRequest = null;
        studentBoot.clearDeadline?.();
        document.getElementById('studentBootStatus').hidden = true;
    }
    if (window.StudyRecovery) StudyRecovery.detach();
    if (window.GameRecovery) GameRecovery.detach();
    if (window.PreviewNotes) PreviewNotes.close();
    // Hide start screen and go back to profile selection
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('step-greeting').classList.add('hidden');
    if (window.PracticeTelemetry) PracticeTelemetry.detach('logout');
    if (window.ClientDiagnostics) ClientDiagnostics.stop(false);
    window.studentLoginTimings = null;
    loginClock = null;
    authActiveUser = null;
    window.SpeechStatus?.beginSession?.();
    resetSaveRecovery();
    resetInMemorySessionState();
    _offlineFallback = false;
    clearInterval(_offlineRetryTimer);
    _offlineRetryTimer = null;
    setSessionToken(null); // (c) clear session token on logout
    const savedUsers = savedProfileChoices();
    if (savedUsers.length > 0) {
        showProfileSelection(savedUsers);
    } else {
        showLoginScreen(true);
    }
}

/**
 * Picks the target a student should see, mirroring teacher_dashboard.js
 * getStudentTargetInfo: active first, then most-recent past, then nearest
 * upcoming. This guarantees the student's meter never silently disappears
 * (e.g. Lucas's window had ended on his device, so the old active-only check
 * returned null while the dashboard still showed 14/70).
 * Returns { target, completed, status } or null.
 */
function selectStudentTarget(student) {
    if (!student || !student.targets || student.targets.length === 0) return null;
    const now = new Date();

    // 1. Active target (now within range)
    for (const t of student.targets) {
        const start = new Date(t.startTime);
        const end = new Date(t.endTime);
        if (now >= start && now <= end) {
            return {
                target: t,
                completed: countCompletedSessionsForTarget(student, t.startTime, t.endTime) + (t.manualOffset || 0),
                status: 'active'
            };
        }
    }

    // 2. Most recent past target
    const past = student.targets
        .filter(t => new Date(t.endTime) < now)
        .sort((a, b) => new Date(b.endTime) - new Date(a.endTime));
    if (past.length > 0) {
        const t = past[0];
        return {
            target: t,
            completed: countCompletedSessionsForTarget(student, t.startTime, t.endTime) + (t.manualOffset || 0),
            status: 'past'
        };
    }

    // 3. Nearest upcoming target
    const upcoming = student.targets
        .filter(t => new Date(t.startTime) > now)
        .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    if (upcoming.length > 0) {
        return { target: upcoming[0], completed: 0, status: 'upcoming' };
    }

    return null;
}

/**
 * Returns a formatted string for the greeting-screen meter, or null.
 * Now mirrors the teacher dashboard: shows active, most-recent-past, or
 * nearest-upcoming target so the student's meter always matches what the
 * teacher sees.
 */
function getActiveTargetText(studentOverride) {
    const student = studentOverride || authActiveUser;
    // The on-device history also contains this tab's unsent sessions. Keep
    // that history intact for recovery, but display only confirmed credit.
    const pending = new Set(!studentOverride && typeof analyticsQueue !== 'undefined'
        ? analyticsQueue.filter(e => e?.type === 'session' && e.eventId).map(e => e.eventId) : []);
    const sel = selectStudentTarget(pending.size && student ? { ...student,
        analytics:(student.analytics || []).filter(e => !pending.has(e?.eventId)) } : student);
    if (!sel) return null;

    const { target, completed, status } = sel;

    // Format dates for display (e.g., 2026/05/14)
    const startStr = new Date(target.startTime).toLocaleString('en-GB', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
    const endStr = new Date(target.endTime).toLocaleString('en-GB', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });

    const prefix = status === 'active' ? '打卡记录'
                 : status === 'past'   ? '上阶段'
                 : '未开始';

    return `${startStr} - ${endStr} ${prefix}: ${completed}/${target.targetSessions}` +
        (pending.size ? '（有记录待确认）' : '');
}

/**
 * Counts completed sessions in a time range for a student. MUST match the
 * teacher dashboard's countTargetSessions (teacher_dashboard.js) exactly.
 * Both sides now EXCLUDE short game-mode losses (see isUncountedShortLoss):
 * from 27 Jul 2026 on, a loss under 2 minutes never counts toward the weekly
 * target, matching the in-game "用时不到2分钟且挑战失败，本次练习不计入每周目标"
 * warning.
 */
function countCompletedSessionsForTarget(student, startTimeStr, endTimeStr) {
    if (!student.analytics || !Array.isArray(student.analytics)) return 0;
    const start = new Date(startTimeStr).getTime();
    const end = new Date(endTimeStr).getTime();

    return student.analytics.filter(e => {
        if (e.type !== 'session') return false;
        if (isUncountedShortLoss(e)) return false;
        const ts = new Date(e.timestamp).getTime();
        return ts >= start && ts <= end;
    }).length;
}

// A game-mode loss shorter than 2 minutes does not count toward targets
// (anti-cheat: stops students losing on purpose to farm sessions).
// NOT retroactive: sessions played before TWO_MIN_RULE_START were recorded
// under the old "1分钟" warning, so for those we only honor the `ignored`
// flag the game wrote at play time (the student WAS told it wouldn't count).
// From the start date on, we also judge by duration + result so stale cached
// clients (still flagging only <60s) can't sneak 1-2 minute losses through.
// Shared with teacher_dashboard.js / admin_dashboard.js (which load this
// file first) so all meters always agree.
const TARGET_MIN_LOSS_SEC = 120;
const TWO_MIN_RULE_START = new Date('2026-07-27T00:00:00+08:00').getTime();
function isUncountedShortLoss(e) {
    if (e.type !== 'session' || !e.data) return false;
    if (e.sessionType === 'study') return false; // study sessions always count
    // Classroom Survivors: only survival (fighting) time counts for the 2-min
    // rule. Question/minigame time is excluded so students can't idle on a
    // question overlay to rack up "session time".
    if (e.sessionType === 'vampireSurvivors' || e.sessionType === 'vampire') {
        if (e.data.won) return false; // wins always count (boss requires 10 min)
        if (new Date(e.timestamp).getTime() < TWO_MIN_RULE_START) return false;
        const sec = e.data.survivalTimeSec || 0;
        return sec < TARGET_MIN_LOSS_SEC;
    }
    if (e.data.ignored === true) return true;    // flagged by the game itself (uno/gomoku)
    if (new Date(e.timestamp).getTime() < TWO_MIN_RULE_START) return false;
    let sec = null, loss = false;
    if (e.sessionType === 'gomoku') {
        sec = e.data.totalTimeSec;
        loss = e.data.result !== 'win';
    } else if (e.sessionType === 'uno') {
        sec = e.data.totalTimeSec;
        loss = e.data.winner !== 0;
    }
    return loss && typeof sec === 'number' && sec < TARGET_MIN_LOSS_SEC;
}

/**
 * Checks if the user's content is entirely on SR cooldown and advances their assigned page if so.
 */
function checkAndAdvancePageIfAllOnCooldown() {
    if (!authActiveUser || !authActiveUser.srState) return false;
    
    if (!authActiveUser.book || !authActiveUser.unit || !authActiveUser.page) return false;
    if (authActiveUser.book === 'Phonics1' && window.StudyRecovery?.hasPendingFor(authActiveUser)
        && !(typeof STUDY_STATE !== 'undefined' && STUDY_STATE.srFinalized)) return false;

    let book = authActiveUser.book;
    let unit = authActiveUser.unit.toString();
    let page = authActiveUser.page.toString();
    const from = { book, unit, page };

    let advanced = false;
    const currentSession = getCurrentSession();

    while (true) {
        if (book === 'Phonics1' && unit === '1' && page === '4') break;
        const sortedPages = getSortedPagesForBook(book);
        const activePageIndex = sortedPages.findIndex(
            p => p.book === book && p.unit === unit && p.page === page
        );
        
        if (activePageIndex === -1) break;

        const candidatePages = sortedPages.slice(0, activePageIndex + 1);
        
        const vocabPool = buildItemPool(candidatePages, 'vocab').flatPool;
        const sentencesPool = buildItemPool(candidatePages, 'sentences').flatPool;
        // One sentence cooldown category: scrambles, Missing Word, Find & Fix
        // and individual Sentence Match pairs (stored in their own SR bucket).
        // The authored typed boards keep their existing SR keys (including srPage).
        const sentenceKeys = new Set([
            ...sentencesPool.map(e => e.key),
            ...(window.NonSpellingContent?.typedSentenceKeys?.(candidatePages) || [])
        ]);
        const pairsPool = book === 'Act3' ? [] : buildItemPool(candidatePages, 'sentencePairs').flatPool;

        let vocabAllCooldown = false;
        if (vocabPool.length > 0) {
            const vocabSR = authActiveUser.srState.vocab || {};
            vocabAllCooldown = vocabPool.every(e => {
                const priority = getSRPriority(e.key, vocabSR, currentSession, null, null);
                return priority.group === 4;
            });
        }
        
        const sentencesSR = authActiveUser.srState.sentences || {};
        const pairsSR = authActiveUser.srState.sentencePairs || {};
        const hasSentenceContent = sentenceKeys.size > 0 || pairsPool.length > 0;
        const sentencesAllCooldown = hasSentenceContent
            && [...sentenceKeys].every(key => getSRPriority(key, sentencesSR, currentSession, null, null).group === 4)
            && pairsPool.every(e => getSRPriority(e.key, pairsSR, currentSession, null, null).group === 4);
        
        const phonicsShort = book === 'Phonics1' && vocabPool.filter(entry => getSRPriority(entry.key, authActiveUser.srState.vocab || {}, currentSession).group !== 4).length < 4;
        if (phonicsShort || (vocabPool.length > 0 && vocabAllCooldown) ||
            sentencesAllCooldown) {
            
            if (activePageIndex + 1 < sortedPages.length) {
                const nextPage = sortedPages[activePageIndex + 1];
                // A legacy page-45 session can be resumed, but it is no longer
                // an assignment destination for students on page 44.
                if (nextPage.book === 'Think0' && nextPage.unit === '4' && nextPage.page === '45'
                    && !(AVAILABLE_CONTENT.Think0?.['4'] || []).some(value => String(value) === '45')) break;
                if (nextPage.book === 'PU3' && nextPage.unit === '3' && nextPage.page === '40'
                    && !(AVAILABLE_CONTENT.PU3?.['3'] || []).some(value => String(value) === '40')) break;
                if (nextPage.book === 'PU2' && nextPage.unit === '6' && nextPage.page === '78'
                    && !(AVAILABLE_CONTENT.PU2?.['6'] || []).some(value => String(value) === '78')) break;
                if (nextPage.book === 'PU1' && nextPage.unit === '8' && nextPage.page === '99'
                    && !(AVAILABLE_CONTENT.PU1?.['8'] || []).some(value => String(value) === '99')) break;
                book = nextPage.book;
                unit = nextPage.unit;
                page = nextPage.page;
                advanced = true;
            } else {
                break; // No more pages in this series
            }
        } else {
            break; // Content is available, stay on this page
        }
    }
    
    if (advanced) {
        authActiveUser.book = book;
        authActiveUser.unit = unit;
        authActiveUser.page = page;
        saveActiveUserToCache();

        // STICKY ADVANCE (2026-09-08, "Doris page-43 trap"): the in-memory
        // advance used to evaporate when the fire-and-forget updateStudent
        // below failed — then the next finalizeSession re-ran the check at an
        // incremented sessionCount, saw a trickle of newly-due items, and
        // re-decided "stay". Persist the pending page alongside the SR state
        // so it survives app-kill AND re-applies on next login until the
        // server confirms it.
        const advanceKey = 'csPendingPageAdvance_' + authActiveUser.id;
        const receipt = JSON.stringify({ book, unit, page, studentId: authActiveUser.id, from });
        try {
            localStorage.setItem(advanceKey, receipt);
        } catch { /* non-fatal */ }

        // Fire-and-forget update to backend
        apiFetch(`${API_BASE}/updateStudent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                studentId: authActiveUser.id,
                fields: { book, unit, page }
            })
        }).then(res => {
            if (res && res.ok) {
                try {
                    if (localStorage.getItem(advanceKey) === receipt) localStorage.removeItem(advanceKey);
                } catch { /* non-fatal */ }
            } else {
                console.warn('auto page-advance not confirmed — will retry on next login');
            }
        }).catch(e => console.warn("Failed to auto-update student page (will retry on next login)", e));

        return true;
    }

    return false;
}

/**
 * Re-applies a pending page-advance that never reached the server (2026-09-08,
 * "Doris page-43 trap"). Called at login after the user record loads, BEFORE
 * the login-time checkAndAdvancePageIfAllOnCooldown, so a previously-decided
 * advance isn't re-litigated against a newer sessionCount — it is applied and
 * re-sent until confirmed.
 */
function reapplyPendingPageAdvance() {
    try {
        if (!authActiveUser) return false;
        const legacyKey = 'csPendingPageAdvance';
        const scoped = legacyKey + '_' + authActiveUser.id;
        const advanceKey = localStorage.getItem(scoped) ? scoped : legacyKey;
        const raw = localStorage.getItem(advanceKey);
        if (!raw) return false;
        const pending = JSON.parse(raw);
        // A pre-upgrade receipt for a sibling must survive this login.
        if (pending?.studentId && pending.studentId !== authActiveUser.id) return false;
        window.PreviewNotes?.remapPlacement(pending);
        if (!pending || !pending.book) return false;
        const samePage = (a, b) => a.book === b.book && String(a.unit) === String(b.unit) && String(a.page) === String(b.page);
        const pages = getSortedPagesForBook(authActiveUser.book);
        const currentIndex = pages.findIndex(page => samePage(page, authActiveUser));
        const targetIndex = pages.findIndex(page => samePage(page, pending));
        const sameAssignment = !pending.from || samePage(pending.from, authActiveUser);
        if (!sameAssignment || currentIndex < 0 || targetIndex <= currentIndex) {
            localStorage.removeItem(advanceKey);
            return false;
        }
        authActiveUser.book = pending.book;
        authActiveUser.unit = pending.unit;
        authActiveUser.page = pending.page;
        saveActiveUserToCache();
        apiFetch(`${API_BASE}/updateStudent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                studentId: authActiveUser.id,
                fields: { book: pending.book, unit: pending.unit, page: pending.page }
            })
        }).then(res => {
            if (res && res.ok) {
                try {
                    if (localStorage.getItem(advanceKey) === raw) localStorage.removeItem(advanceKey);
                } catch { /* non-fatal */ }
            }
        }).catch(() => {}); // stays pending; retried next login
        return true;
    } catch { return false; }
}

