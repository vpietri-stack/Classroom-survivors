// Regression tests for the 2026-08-25 "Doris forced-refresh" fix primitives:
//
//   1. flushAnalyticsWithDeadline(maxMs) — the completion-time flush that the
//      study/uno/gomoku/VS end screens AWAIT before rendering. It must:
//        a. resolve TRUE (queue drained) once the server accepts the events;
//        b. NEVER hang longer than the deadline when the network stalls —
//           an iPad whose page process is about to be recycled cannot wait
//           forever, and the UI must show the completion screen.
//   2. saveActiveUserToCache() — hardened cached-profile writer. It must:
//        a. never throw (an unguarded QuotaExceededError here used to abort
//           queueSessionEvent mid-completion);
//        b. on a quota failure, retry once with the analytics mirror trimmed
//           to the most recent 500 events, then restore the in-memory array.
//
// Background: doris_zhangyanyi (iPad 11, WeChat + Safari) lost every
// completed study session after 2026-08-21 because the completion record was
// shipped fire-and-forget; the page process restarted within ~1s of the
// completion overlay and the in-flight flush (and the just-written
// localStorage mirror) died with it.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = __dirname;
const src = fs.readFileSync(path.join(root, 'sr_engine.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(root, 'teaching_content.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(root, 'frontend_auth.js'), 'utf8');

// --- controllable localStorage stub ------------------------------------------
let store = {};
let quotaLimit = Infinity;   // max JSON bytes allowed per key
let setItemCalls = [];       // { key, size } history for assertions
const localStorageStub = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    const s = String(v);
    setItemCalls.push({ key: k, size: s.length });
    if (s.length > quotaLimit) {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    }
    store[k] = s;
  },
  removeItem: (k) => { delete store[k]; }
};

// --- controllable network stub ------------------------------------------------
// frontend_auth.js defines its own apiFetch() that calls the GLOBAL fetch, so
// the interception point is fetch itself.
let fetchBehavior = 'ok'; // 'ok' | 'hang' | 'silent200' (200 without event acks)
let posts = [];
function fetchStub(url, options = {}) {
  posts.push({ url: String(url), body: options.body });
  if (fetchBehavior === 'hang') return new Promise(() => {}); // never resolves
  // Echo the server's 2026-09-03a ack contract: list every shipped eventId as
  // added (the real saveAnalytics response now carries addedEventIds /
  // duplicateEventIds). 'silent200' simulates Doris's iPad: ok-looking 200
  // that accounts for NOTHING.
  let ack = {};
  if (fetchBehavior !== 'silent200') {
    try {
      const b = JSON.parse(options.body || '{}');
      ack = {
        addedEventIds: (b.events || []).filter(e => e && e.eventId).map(e => e.eventId),
        duplicateEventIds: [],
        // Echo the 2026-09-10 SR confirmation contract: applied + echo seq.
        srApplied: !!b.srState,
        srSeq: (b.srSeq !== undefined && b.srSeq !== null) ? b.srSeq : undefined
      };
    } catch { /* body-less request */ }
  }
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, ...ack }) });
}

const sandbox = {
  console,
  API_BASE_URL: 'http://test.local/api',
  document: {
    addEventListener: () => {},
    _banner: null,
    getElementById: function (id) {
      if (id === 'appUpdateBanner') return this._banner;
      return null;
    },
    createElement: function () {
      const el = { style: {}, innerHTML: '', onclick: null };
      el.setAttribute = () => {};
      return el;
    },
    body: { appendChild: function (el) { sandbox.document._banner = el; } }
  },
  window: { addEventListener: () => {} },
  localStorage: localStorageStub,
  setTimeout, clearTimeout, setInterval, clearInterval,
  // Minimal Blob stub: the beacon path does `new Blob([payload])` then passes
  // it to navigator.sendBeacon. We capture the text synchronously so the
  // sendBeacon stub can record the POST body.
  Blob: class { constructor(parts) { this._text = Array.isArray(parts) ? parts.join('') : String(parts); } },
  URLSearchParams,          // used by the beacon path to build the query string
  navigator: {
    // sendBeacon stub: records the POST exactly like the unload flush uses it.
    // Without this, the beacon path (the real browser fast-path) is skipped and
    // only the fire-and-forget fetch fallback runs (unawaited, so posts never
    // land) — which would make the immediate-login-flush assertions flaky.
    sendBeacon: (url, blob) => {
      posts.push({ url: String(url), body: (blob && blob._text) ? blob._text : String(blob) });
      return true;
    }
  },          // real browsers provide sendBeacon
  fetch: fetchStub,
  getAppKey: () => Promise.resolve('test-key'),
  // teach-content globals that frontend_auth expects to find at module scope
  isTestMode: false,
  authActiveUser: null,
};
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('PASS:', name); }
  else { fail++; console.log('FAIL:', name); }
}

function makeUser() {
  return {
    id: 'student_doris_test', login: 'doris_test', name: 'Doris',
    role: 'student', srState: { vocab: {}, sentences: {}, sentencePairs: {} },
    sessionCount: 3, analytics: []
  };
}

(async () => {
  // A cached auth script can predate srIncrementSeq while a refreshed
  // persistence helper is already live. No new global exists in that tab.
  const legacy = {
    authActiveUser:{id:'cached'}, localStorage:localStorageStub, srPendingSeq:77,
    srPendingState:{vocab:{bridge:{lastResult:'failure'}}},
    srPendingIsDelta:true, srIncrementSession:true, confirmedSrSeq:0
  };
  legacy.srPendingDelta = legacy.srPendingState;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'teaching_content.js'), 'utf8'), legacy);
  legacy.persistPendingSR();
  const copy = JSON.parse(store.csPendingSRState_cached || 'null');
  ok('a cached login script still persists the changed word and original sequence',
    copy?.delta.vocab.bridge.lastResult === 'failure' && copy.seq === 77 && copy.incrementSeq === 77 &&
    store.csPendingSRSeq_cached === '77' && store.csPendingSRIncrement_cached === '1');
  store = {}; setItemCalls = [];

  // ---- 1a. deadline flush delivers the session event and reports success ----
  fetchBehavior = 'ok';
  sandbox.authActiveUser = makeUser();
  sandbox.analyticsQueue = [];
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  // Simulate the completion path: finalize-style SR pending + session event.
  // (2026-09-10: the pending update needs its srSeq tag, as finalizeSession
  // stamps it — a bare pending entry without seq is treated as legacy and
  // suppressed by the newer-wins gate.)
  vm.runInContext(`
    srPendingState = { vocab: { cat: { interval: 2 } } };
    srPendingSeq = Date.now();
    srIncrementSession = true;
    queueSessionEvent('study', { durationMs: 300000, durationFormatted: '5m 0s' });
  `, sandbox);
  ok('completion event queued before flush', sandbox.analyticsQueue.length === 1);
  const t0 = Date.now();
  const drained = await sandbox.flushAnalyticsWithDeadline(4000);
  const elapsed = Date.now() - t0;
  ok('deadline flush resolves true when server accepts', drained === true);
  ok('deadline flush drains the queue', sandbox.analyticsQueue.length === 0);
  ok('deadline flush is fast on a good network (<1.5s)', elapsed < 1500);
  ok('flush POSTed saveAnalytics', posts.some(p => p.url.includes('/saveAnalytics')));
  const body = JSON.parse(posts.filter(p => p.url.includes('/saveAnalytics')).pop().body);
  ok('session event carried srState + incrementSession', !!body.srState && body.incrementSession === true);
  ok('queue mirror cleared after server ack', !('csAnalyticsQueue_student_doris_test' in store));

  // ---- 1b. deadline flush NEVER hangs past the deadline on a dead network ----
  fetchBehavior = 'hang';
  posts = [];
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext(`queueSessionEvent('study', { durationMs: 1000 });`, sandbox);
  const t1 = Date.now();
  const drained2 = await sandbox.flushAnalyticsWithDeadline(600); // short deadline for test speed
  const waited = Date.now() - t1;
  ok('deadline flush returns false when network stalls', drained2 === false);
  ok('deadline flush respects the deadline (<=1.5s for a 600ms cap)', waited <= 1500);
  ok('stalled events remain in the queue for next-login drain', sandbox.analyticsQueue.length === 1);
  ok('stalled events stay persisted in localStorage', typeof store['csAnalyticsQueue_student_doris_test'] === 'string');
  fetchBehavior = 'ok';

  // ---- 1c. immediate login flush (2026-08-28a, startup-kill blind-spot) ----
  // Before this fix, the login device event only rode the 2s debounced flush,
  // so an iOS WebKit kill inside the first 2s + no surviving later login left a
  // TOTAL server blackout (proven on 2026-08-27: zero Doris events all day).
  // flushAnalyticsOnLogin() must ship the queued login event RIGHT NOW (beacon),
  // non-blocking, without waiting for the debounce.
  posts = [];
  store = {};
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  // Simulate the login path: the device event is queued (day-key + isTestMode
  // guards are already satisfied in the harness).
  vm.runInContext(`queueDeviceInfoEvent();`, sandbox);
  ok('login device event queued before immediate flush', sandbox.analyticsQueue.length === 1);
  const loginT0 = Date.now();
  await sandbox.flushAnalyticsOnLogin();    // must resolve WITHOUT the 2s debounce
  const loginElapsed = Date.now() - loginT0;
  ok('immediate login flush fires a POST without the 2s debounce', loginElapsed < 1000);
  ok('immediate login flush POSTs to /saveAnalytics', posts.some(p => p.url.includes('/saveAnalytics')));
  const loginBody = JSON.parse(posts.filter(p => p.url.includes('/saveAnalytics')).pop().body);
  ok('immediate login flush carries the device event', loginBody.events.some(e => e.type === 'device'));
  // Beacon semantics: the queue is NOT cleared here (it stays persisted for the
  // reliable 2s debounce / next-launch drain; server eventId de-dups duplicates).
  ok('immediate login flush does NOT clear the queue (beacon, not the clearing flush)',
     sandbox.analyticsQueue.length === 1);

  // ---- 1c-2. ACK DISCIPLINE (2026-09-03a, "Doris silent-200") ----
  // For 6 days (2026-08-28 → 09-03) Doris's iPad received ok-looking 200s from
  // saveAnalytics while NOTHING persisted server-side — the old client trusted
  // response.ok and drained its persisted queue on a lie. New contract: the
  // persisted queue only clears when the response lists EVERY shipped eventId
  // as added or duplicate. Silent-200s keep the queue (the sendBeacon path
  // re-ships it on the next launch; the server de-dups by eventId).
  // Case A: honest 200 with a full ack -> queue drains (the normal path).
  fetchBehavior = 'ok';
  posts = []; store = {};
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false;', sandbox);
  vm.runInContext(`queueSessionEvent('study', { durationMs: 2000 });`, sandbox);
  const drainedAck = await sandbox.flushAnalytics();
  ok('full-ack 200 drains the queue', drainedAck !== false && sandbox.analyticsQueue.length === 0);
  ok('full-ack 200 clears the localStorage queue mirror', !('csAnalyticsQueue_student_doris_test' in store));

  // Case B: Doris's silent-200 — 200 ok, response accounts for NOTHING.
  fetchBehavior = 'silent200';
  posts = []; store = {};
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0;', sandbox);
  vm.runInContext(`
    srPendingState = { vocab: { cat: { interval: 2 } } };
    srPendingSeq = Date.now();
    srIncrementSession = true;
    queueSessionEvent('study', { durationMs: 3000 });
  `, sandbox);
  const qBefore = sandbox.analyticsQueue.length;
  await sandbox.flushAnalytics();
  ok('silent-200 (no acks) does NOT drain the queue', sandbox.analyticsQueue.length === qBefore);
  ok('silent-200 keeps events persisted for the next-launch beacon re-send',
     typeof store['csAnalyticsQueue_student_doris_test'] === 'string');
  ok('silent-200 restores pending SR state so it rides the re-send',
     sandbox.srPendingState !== null && sandbox.srIncrementSession === true);

  // Case C: partial ack — server acked only one of two shipped events.
  posts = []; store = {};
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false;', sandbox);
  vm.runInContext(`queueExerciseEvent('spelling', 'study'); queueSessionEvent('study', {});`, sandbox);
  const twoIds = sandbox.analyticsQueue.map(e => e.eventId);
  sandbox.fetch = function (url, options = {}) { // one-off partial-ack server
    posts.push({ url: String(url), body: options.body });
    return Promise.resolve({
      ok: true, status: 200,
      json: () => Promise.resolve({ success: true, addedEventIds: [twoIds[0]], duplicateEventIds: [] })
    });
  };
  await sandbox.flushAnalytics();
  ok('partial-ack 200 does NOT drain the queue (all-or-nothing)',
     sandbox.analyticsQueue.length === 2);
  sandbox.fetch = fetchStub; // restore the echoing stub

  // ---- 1d. last-breath diagnostic beacon (2026-08-31a, Doris forced-refresh round 3) ----
  // The key gap: flushAnalyticsViaBeacon early-returns when analyticsQueue is empty,
  // so a tab that dies AFTER the 2s debounce has already drained the queue
  // (or BEFORE any post-login event is queued) leaves NO server trace. Doris's
  // iPad+WeChat failure on 2026-08-31 is exactly this state. csLastBreathBeacon
  // fires INDEPENDENTLY of the analytics queue and ships one small device event
  // carrying the in-flight breadcrumb, queue length, and triggering signal —
  // enough to decode the next failure from a single event.
  posts = [];
  store = {};
  // Pre-condition: NO active user, NO queue — exactly the state when the
  // WeChat WKWebView kills the tab between login-beacon and first exercise event.
  sandbox.authActiveUser = null;
  vm.runInContext('authActiveUser = null; analyticsQueue = []; _lastBreathFired = false; _lastBreathBound = false;', sandbox);
  // But we DO have a saved user in localStorage (the WeChat case: a previous
  // login left the profile cached, but the active session just got killed).
  store['savedUsers'] = JSON.stringify([{ id: 'student_doris_wechat', login: 'doris_zhangyanyi' }]);
  // A kill-surviving breadcrumb from the dying tab is present.
  store['csPageHeartbeat'] = JSON.stringify({
    ps: 'ps_dying', ts: Date.now() - 5000, loadTs: Date.now() - 60000, v: '2026-08-31a',
    state: { mode: 'study', round: 'E', ex: 'sentenceScramble', dev: 'iPad|tp5|wx' }
  });
  sandbox.csLastBreathBeacon('pagehide');
  ok('lastBreath fires with NO authActiveUser and empty queue', posts.some(p => p.url.includes('/saveAnalytics')));
  const lbBody = JSON.parse(posts.filter(p => p.url.includes('/saveAnalytics')).pop().body);
  ok('lastBreath is exactly one event', lbBody.events.length === 1);
  ok('lastBreath event is type=device', lbBody.events[0].type === 'device');
  ok('lastBreath event carries diagnostic:lastBreath', lbBody.events[0].diagnostic === 'lastBreath');
  ok('lastBreath event carries the cause (pagehide)', lbBody.events[0].lastBreath.cause === 'pagehide');
  ok('lastBreath event carries the dying-tab breadcrumb',
     lbBody.events[0].lastBreath.breadcrumb.state.ex === 'sentenceScramble'
     && lbBody.events[0].lastBreath.breadcrumb.state.dev === 'iPad|tp5|wx');
  ok('lastBreath event records queueLenAtDeath=0 (empty queue case)',
     lbBody.events[0].lastBreath.queueLenAtDeath === 0);
  ok('lastBreath event carries the running app version',
     lbBody.events[0].appVersion === (src.match(/const\s+APP_VERSION\s*=\s*'([^']+)'/) || [])[1]);
  ok('lastBreath attributed to the saved user (no active session)',
     lbBody.studentId === 'student_doris_wechat');
  // Dedup: a second call must be a no-op (single-fire flag).
  posts = [];
  sandbox._lastBreathFired = false; // reset to test the dedup property itself
  vm.runInContext('_lastBreathFired = false;', sandbox);
  sandbox.csLastBreathBeacon('pagehide');
  sandbox.csLastBreathBeacon('beforeunload');
  sandbox.csLastBreathBeacon('visibilitychange:hidden');
  const dedupCount = posts.filter(p => p.url.includes('/saveAnalytics')).length;
  ok('lastBreath is single-fire across all causes (pagehide/beforeunload/visibilitychange)', dedupCount === 1);
  // No studentId -> silent no-op (anonymous death).
  store = {};
  posts = [];
  vm.runInContext('_lastBreathFired = false;', sandbox);
  sandbox.csLastBreathBeacon('pagehide');
  ok('lastBreath no-ops when there is no studentId to attribute to', posts.length === 0);
  // Reset for downstream tests.
  vm.runInContext('_lastBreathFired = false; _lastBreathBound = false;', sandbox);

  // ---- 2a. saveActiveUserToCache never throws, even when storage is full ----
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  // Simulate a big analytics mirror (600 events) + a quota smaller than the
  // full serialization but bigger than the trimmed one.
  sandbox.authActiveUser.analytics = Array.from({ length: 600 }, (_, i) => ({
    type: 'exercise', exerciseType: 'spelling', mode: 'study', attempts: 1,
    durationMs: 5000, timestamp: new Date().toISOString(), eventId: 'ex_' + i,
    itemDetails: 'word: ' + 'x'.repeat(40)
  }));
  vm.runInContext('authActiveUser = __user;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  const fullSize = JSON.stringify([sandbox.authActiveUser]).length;
  quotaLimit = fullSize - 5000; // just below full size
  setItemCalls = [];
  let threw = false;
  try { sandbox.saveActiveUserToCache(); } catch { threw = true; }
  ok('saveActiveUserToCache never throws on quota error', !threw);
  const savedUserCalls = setItemCalls.filter(c => c.key === 'savedUsers');
  ok('quota failure triggers exactly one trimmed retry', savedUserCalls.length === 2);
  ok('trimmed retry is smaller than the full mirror', savedUserCalls[1].size < savedUserCalls[0].size);
  const cached = JSON.parse(store['savedUsers']);
  ok('trimmed mirror keeps the most recent 500 events', cached[0].analytics.length === 500
     && cached[0].analytics[499].eventId === 'ex_599');
  ok('in-memory analytics restored after the trim-retry', sandbox.authActiveUser.analytics.length === 600);
  quotaLimit = Infinity;

  // ---- 2b. storage totally unavailable -> still silent, app keeps working ----
  store = {};
  quotaLimit = -1; // every setItem throws
  threw = false;
  try { sandbox.saveActiveUserToCache(); } catch { threw = true; }
  ok('saveActiveUserToCache silent when storage is unusable', !threw);
  quotaLimit = Infinity;

  // ---- 3. restart telemetry (2026-08-26a, mid-session WebKit kill) ----
  const buildDiag = sandbox.csBuildRestartDiagnostic;
  const now = Date.now();

  // Hard kill: fresh breadcrumb, nothing delivered after it -> diagnostic.
  let d = buildDiag({ ps: 'ps_1', ts: now - 90000, loadTs: now - 400000, v: '2026-08-26a', state: { mode: 'study', round: 'D' } }, now, () => false);
  ok('hard kill -> diagnostic produced', !!d && d.diagnostic === 'restart');
  ok('diagnostic carries time-since-page-load (5-7 min range)', d.secSincePageLoad >= 309 && d.secSincePageLoad <= 311);
  ok('diagnostic carries last page state', d.pageState.mode === 'study' && d.pageState.round === 'D');
  ok('diagnostic carries the build stamp', d.appVersion === '2026-08-26a');

  // Graceful close already delivered the tail -> NO diagnostic.
  d = buildDiag({ ps: 'ps_1', ts: now - 90000 }, now, () => true);
  ok('delivered tail suppresses the diagnostic', d === null);

  // Stale breadcrumb (>1h, student simply stopped) -> NO diagnostic.
  d = buildDiag({ ps: 'ps_1', ts: now - 3700000 }, now, () => false);
  ok('stale breadcrumb (>1h) suppressed', d === null);

  // Missing/malformed breadcrumb -> NO diagnostic.
  d = buildDiag(null, now, () => false);
  ok('missing breadcrumb suppressed', d === null);
  d = buildDiag({ ts: now - 1000 }, now, () => false); // no ps
  ok('breadcrumb without page-session id suppressed', d === null);

  // ---- 3b. heartbeat + queue stamping integration ----
  // Mirrors the REAL kill flow: page session #1 runs and dies without a
  // pagehide marker; page session #2 starts (csNewPageSession) and detects.
  // The 2026-08-26c ordering fix makes detection run BEFORE the new
  // heartbeat write — simulated here by detecting right after the new
  // page-session id is minted.
  store = {};
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext(`
    csNewPageSession();
    csPageHeartbeat({ mode: 'study', round: 'D' });
    queueExerciseEvent('sentenceScramble', 'study');
  `, sandbox);
  const hb = JSON.parse(store['csPageHeartbeat']);
  ok('heartbeat written with page-session + state', !!hb.ps && hb.state.round === 'D' && hb.state.ex === 'sentenceScramble');
  ok('queued exercise event carries the page-session stamp', sandbox.analyticsQueue[0].ps === hb.ps);
  // Simulate the kill: no csCleanUnload marker; next page load begins.
  vm.runInContext(`
    authActiveUser.analytics = []; // server never saw the tail
    analyticsQueue = [];
    csNewPageSession();            // NEW page load (kill survivor)
    csRestartDetectionDone = false;
    csDetectRestartAndQueueDiagnostic();
  `, sandbox);
  const restartEvents = sandbox.analyticsQueue.filter(e => e.diagnostic === 'restart');
  ok('next load queues exactly one restart diagnostic after a kill', restartEvents.length === 1);
  ok('restart diagnostic is dashboard-invisible type device', restartEvents[0].type === 'device');
  ok('diagnostic references the KILLED page session, not the new one',
     restartEvents[0].pageSessionId === hb.ps);
  // Self-breadcrumb regression (2026-08-26c): if detection ever reads THIS
  // page's own breadcrumb (same ps), it must NOT report a kill — that was
  // the 2026-08-26 field artifact (two bogus diagnostics with 0-second ages).
  vm.runInContext(`
    analyticsQueue = [];
    csPageHeartbeat({ mode: 'study' }); // this page's own breadcrumb
    csRestartDetectionDone = false;
    csDetectRestartAndQueueDiagnostic();
  `, sandbox);
  ok('self-breadcrumb (same ps) never reports a kill',
     sandbox.analyticsQueue.filter(e => e.diagnostic === 'restart').length === 0);
  // Graceful close path: pagehide marker set -> no diagnostic.
  vm.runInContext(`
    analyticsQueue = [];
    localStorage.setItem('csCleanUnload', '1');
    csRestartDetectionDone = false;
    csDetectRestartAndQueueDiagnostic();
  `, sandbox);
  ok('graceful unload (pagehide marker) yields no diagnostic',
     sandbox.analyticsQueue.filter(e => e.diagnostic === 'restart').length === 0);

  // ---- 3c. device signature (2026-08-26b, iPhone-vs-iPad experiment) ----
  // The login heartbeat stamps platform|touchpoints|browser into the
  // breadcrumb; a later kill must carry it in the diagnostic's pageState.dev
  // so iPad vs iPhone vs WeChat data separates without joining events.
  store = {};
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext(`
    csNewPageSession();
    csPageHeartbeat({ dev: 'iPhone|tp5|wx' });
    csPageHeartbeat({ mode: 'study', round: 'D' }); // later merges must keep dev
    queueExerciseEvent('spelling', 'study');
  `, sandbox);
  const hb2 = JSON.parse(store['csPageHeartbeat']);
  ok('device signature survives later heartbeat merges', hb2.state.dev === 'iPhone|tp5|wx' && hb2.state.round === 'D');
  vm.runInContext(`
    authActiveUser.analytics = [];
    analyticsQueue = [];
    csNewPageSession(); // simulate the NEXT page load after the kill
    csRestartDetectionDone = false;
    csDetectRestartAndQueueDiagnostic();
  `, sandbox);
  const diag2 = sandbox.analyticsQueue.find(e => e.diagnostic === 'restart');
  ok('restart diagnostic carries the device signature', !!diag2 && diag2.pageState.dev === 'iPhone|tp5|wx');

  // ---- 4. sticky page-advance (2026-09-08, "Doris page-43 trap") ----
  // The in-memory advance evaporated when updateStudent failed; the next
  // finalizeSession re-ran the check at an incremented sessionCount, saw a
  // trickle of newly-due items, and re-decided "stay". Now the pending page
  // persists in localStorage and re-applies at login until confirmed.
  store = {};
  posts = [];
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  sandbox.getSortedPagesForBook = () => [
    { book: 'PU1', unit: '3', page: '43' },
    { book: 'PU1', unit: '4', page: '48' }
  ];
  // Directly exercise the persist/confirm contract: simulate an advance that
  // the server never confirms (fetch hang), then a fresh login.
  vm.runInContext(`
    authActiveUser.book = 'PU1'; authActiveUser.unit = '3'; authActiveUser.page = '43';
    localStorage.setItem('csPendingPageAdvance', JSON.stringify({ book: 'PU1', unit: '4', page: '48' }));
  `, sandbox);
  ok('pending page-advance persists across page loads', store['csPendingPageAdvance'] !== undefined);
  // Fresh login: reapply must restore the advanced page BEFORE the normal check.
  vm.runInContext(`
    authActiveUser.book = 'PU1'; authActiveUser.unit = '3'; authActiveUser.page = '43';
    reapplyPendingPageAdvance();
  `, sandbox);
  ok('reapply restores the pending page (not re-litigated)',
     sandbox.authActiveUser.unit === '4' && sandbox.authActiveUser.page === '48');
  // reapply fires updateStudent fire-and-forget (async apiFetch chain resolves
  // after getAppKey); flush microtasks before asserting the POST landed.
  await new Promise(r => setTimeout(r, 50));
  ok('reapply re-sends updateStudent until confirmed',
     posts.some(p => p.url.includes('/updateStudent') && String(p.body).includes('"page":"48"')));

  // ---- 5. drain report (2026-09-08, "session-1 ghost") ----
  // At login, before this login's own events, a queueDrain snapshot describes
  // the backlog (queue length, oldest timestamp, pending SR/increment) so the
  // next login after any silent completion-flush failure is self-describing.
  store = {};
  posts = [];
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  // Backlog from a killed session: 1 session event + 2 exercises + pending SR.
  vm.runInContext(`
    queueSessionEvent('study', { durationMs: 425000, durationFormatted: '7m 5s' });
    queueExerciseEvent('wordScramble', 'study');
    queueExerciseEvent('spelling', 'study');
    srPendingState = { vocab: {} }; srIncrementSession = true;
    localStorage.setItem('csPendingSRState_student_doris_test', JSON.stringify({ vocab: {} }));
    localStorage.setItem('csPendingSRIncrement_student_doris_test', '1');
  `, sandbox);
  const backlogLen = sandbox.analyticsQueue.length;
  vm.runInContext('queueDrainReportEvent();', sandbox);
  const drain = sandbox.analyticsQueue.find(e => e.diagnostic === 'queueDrain');
  ok('drain report queued at login', !!drain);
  ok('drain report counts the backlog (session + exercises)',
     !!drain && drain.queueLen === backlogLen && drain.nSession === 1 && drain.nExercise === 2);
  ok('drain report carries the oldest queued timestamp',
     !!drain && typeof drain.oldestQueuedTs === 'string');
  ok('drain report flags pending SR state + session increment',
     !!drain && drain.pendingSR === true && drain.pendingIncr === true);
  ok('drain report is dashboard-invisible (type device)', !!drain && drain.type === 'device');
  // Clean device: no backlog, no pending SR -> silent (no noise in the diag doc).
  vm.runInContext('analyticsQueue = []; srPendingState = null; srIncrementSession = false;', sandbox);
  try { delete store['csPendingSRState_student_doris_test']; delete store['csPendingSRIncrement_student_doris_test']; } catch { /* noop */ }
  const lenBefore = sandbox.analyticsQueue.length;
  vm.runInContext('queueDrainReportEvent();', sandbox);
  ok('drain report stays silent on a clean device',
     sandbox.analyticsQueue.length === lenBefore);

  // ---- 6. srSeq-tagged SR: suppress obsolete resends, confirm-then-clear ----
  // (2026-09-10, Doris stuck-flag fix). finalizeSession stamps a monotonic
  // srSeq; flush sends SR only when newer than server-confirmed; an accounted
  // flush clears the persisted flag and advances the watermark.
  store = {};
  posts = [];
  fetchBehavior = 'ok'; // Case C overrode sandbox.fetch; the flag may be stale
  sandbox.fetch = fetchStub;
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));

  // (a) finalize stamps a monotonic srSeq and persists it.
  vm.runInContext(`finalizeSession([{ type: 'vocab', key: 'cat', firstAttempt: true }]);`, sandbox);
  const seq1 = vm.runInContext('srPendingSeq', sandbox);
  ok('finalize stamps a nonzero srSeq', typeof seq1 === 'number' && seq1 > 0);
  ok('srSeq persists across page loads', store['csPendingSRSeq_student_doris_test'] === String(seq1));

  // (b) flush attaches sr triple (state + seq + increment).
  // finalizeSession queues no events itself — only the SR pending triple —
  // so queue the session event as the send batch, then reset posts so the
  // assertion reads THIS flush's body.
  vm.runInContext(`queueSessionEvent('study', { durationMs: 1000 });`, sandbox);
  posts = [];
  await sandbox.flushAnalytics();
  const sent1 = JSON.parse(posts.filter(p => p.url.includes('/saveAnalytics')).pop().body);
  ok('flush sends srState + srSeq + incrementSession', !!sent1.srState && sent1.srSeq === seq1 && sent1.incrementSession === true);

  // (c) accounted + srApplied:true advances the watermark and clears the flag.
  ok('accounted flush clears persisted SR keys', !('csPendingSRState_student_doris_test' in store) && !('csPendingSRSeq_student_doris_test' in store));
  const conf1 = vm.runInContext('confirmedSrSeq', sandbox);
  ok('confirmed watermark advances to the applied seq', conf1 === seq1);

  // (d) obsolete pending update is suppressed locally (no resend, events still go).
  // Simulate: a NEWER update got confirmed elsewhere; an old one is pending.
  vm.runInContext(`srPendingState = { vocab: { stale: 1 } }; srPendingSeq = ${seq1}; srIncrementSession = true; confirmedSrSeq = ${seq1} + 50;`, sandbox);
  posts = [];
  vm.runInContext(`queueExerciseEvent('spelling', 'study');`, sandbox);
  await sandbox.flushAnalytics();
  const sent2 = JSON.parse(posts.filter(p => p.url.includes('/saveAnalytics')).pop().body);
  ok('obsolete SR is suppressed (state+seq+increment omitted), events still ship',
     !('srState' in sent2) && !('srSeq' in sent2) && !('incrementSession' in sent2)
     && Array.isArray(sent2.events) && sent2.events.length > 0);

  // (e) legacy server (no srSeq in response) keeps clear-on-accounted behavior.
  store = {};
  posts = [];
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext(`finalizeSession([{ type: 'vocab', key: 'dog', firstAttempt: true }]);`, sandbox);
  vm.runInContext(`queueSessionEvent('study', { durationMs: 1000 });`, sandbox);
  const realFetch = sandbox.fetch;
  sandbox.fetch = function (url, options = {}) { // legacy: acks only, no srSeq/srApplied
    posts.push({ url: String(url), body: options.body });
    let ack = {};
    try {
      const b = JSON.parse(options.body || '{}');
      ack = { addedEventIds: (b.events || []).filter(x => x && x.eventId).map(x => x.eventId), duplicateEventIds: [] };
    } catch { /* body-less */ }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, ...ack }) });
  };
  await sandbox.flushAnalytics();
  ok('legacy response still clears the flag on full ack', !('csPendingSRState_student_doris_test' in store));
  sandbox.fetch = realFetch;

  // (f) lost response reuses the SAME seq (no new finalize): server sees a
  // replay of the same seq, applies once, client converges on the confirm.
  // NOTE: this models the PRE-confirm resend — the response never arrived,
  // so the watermark never advanced. (If the confirm HAD arrived, the
  // resend would carry no SR at all and the server would see no srSeq —
  // covered by (d).) Restore pending state WITHOUT a new finalize, exactly
  // as the network-error catch block does.
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext(`finalizeSession([{ type: 'vocab', key: 'bird', firstAttempt: true }]);`, sandbox);
  const seqF = vm.runInContext('srPendingSeq', sandbox);
  const stateF = vm.runInContext('JSON.stringify(srPendingState)', sandbox);
  vm.runInContext(`queueSessionEvent('study', { durationMs: 1000 });`, sandbox);
  posts = [];
  // Response lost -> pending triple restored for resend, watermark untouched:
  vm.runInContext(`srPendingState = JSON.parse(${JSON.stringify(stateF)}); srPendingSeq = ${seqF}; srIncrementSession = true;`, sandbox);
  vm.runInContext(`queueExerciseEvent('spelling', 'study');`, sandbox);
  await sandbox.flushAnalytics();
  const sentF = JSON.parse(posts.filter(p => p.url.includes('/saveAnalytics')).pop().body);
  ok('resend after lost response reuses the same srSeq (server dedups by seq)',
     sentF.srSeq === seqF && !!sentF.srState);

  // ---- 7. blocker-era hardening (2026-09-16, Val PC uBlock log) ----
  store = {};
  posts = [];
  fetchBehavior = 'ok';
  sandbox.fetch = fetchStub;
  sandbox.document._banner = null;
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));

  // (7a) queue cap: 600 rapid exercises never exceed 500 queued.
  vm.runInContext('for (let i = 0; i < 600; i++) queueExerciseEvent("spelling", "study");', sandbox);
  ok('queue capped at 500 under hostile network', sandbox.analyticsQueue.length <= 500);

  // (7b) chunk: a deep queue ships at most 200 events per flush.
  posts = [];
  await sandbox.flushAnalytics();
  var bigBody = JSON.parse(posts.filter(function(pp){ return pp.url.includes('/saveAnalytics'); }).pop().body);
  ok('flush sends at most one 200-event batch', Array.isArray(bigBody.events) && bigBody.events.length <= 200);

  // (7c) cross-account: foreign-owned events are dropped, never sent.
  store = {};
  posts = [];
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext('queueExerciseEvent("spelling", "study");', sandbox);
  vm.runInContext('analyticsQueue.push({ type: "exercise", exerciseType: "x", eventId: "ex_foreign", ownerId: "student_someone_else", timestamp: new Date().toISOString() });', sandbox);
  await sandbox.flushAnalytics();
  var sentBodies = posts.filter(function(pp){ return pp.url.includes('/saveAnalytics'); }).map(function(pp){ return JSON.parse(pp.body); });
  var leaked = sentBodies.some(function(b){ return (b.events || []).some(function(e){ return e.ownerId === 'student_someone_else'; }); });
  ok('foreign-owned events never leave the device', !leaked);
  ok('foreign-owned events purged from the queue', !sandbox.analyticsQueue.some(function(e){ return e && e.ownerId === 'student_someone_else'; }));

  // (7d) save-blocked banner: 5 straight network throws raise the banner.
  vm.runInContext('analyticsQueue = [];', sandbox);
  sandbox.fetch = function () { return Promise.reject(new TypeError('Failed to fetch')); };
  for (let i = 0; i < 5; i++) {
    vm.runInContext('queueExerciseEvent("spelling", "study");', sandbox);
    try { await sandbox.flushAnalytics(); } catch (e) { /* rethrow-proof */ }
  }
  var bannerOn = vm.runInContext('(function(){ try { var b = document.getElementById("appUpdateBanner"); return !!(b && b.style && b.style.display === "block"); } catch (e) { return false; } })()', sandbox);
  ok('save-blocked banner raised after 5 network failures', bannerOn === true);
  sandbox.fetch = fetchStub;

  // ---- 8. session-first ordering (2026-09-16, Val 2-session log) ----
  // The session record is queued LAST but matters MOST. A failed completion
  // flush used to re-queue the whole batch to the FRONT, burying the session
  // behind exercises (~60 delivered, 0 confirmed). Sessions now sort front.
  store = {};
  posts = [];
  fetchBehavior = 'ok';
  sandbox.fetch = fetchStub;
  sandbox.document._banner = null;
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  vm.runInContext('finalizeSession([{ type: "vocab", key: "cat", firstAttempt: true }]);', sandbox);
  // Queue exercises FIRST, session LAST (the real completion order):
  vm.runInContext('queueExerciseEvent("spelling", "study"); queueExerciseEvent("spelling", "study"); queueSessionEvent("study", { durationMs: 1000 });', sandbox);
  var orderBefore = sandbox.analyticsQueue.map(function(e){ return e.type; }).join(',');
  await sandbox.flushAnalytics();
  ok('session sorts to the front before batching', orderBefore.split(',')[0] === 'exercise' && sandbox.analyticsQueue.length === 0);
  var firstBody = JSON.parse(posts.filter(function(pp){ return pp.url.includes('/saveAnalytics'); }).pop().body);
  ok('session event rides in the first batch', (firstBody.events || []).some(function(e){ return e.type === 'session'; }));

  // ---- 9. delta sync (2026-09-16, poisoned account) ----
  // finalizeSession ships a DELTA wire payload (touched entries only), not
  // the full state. A 65KB full-state packet exceeds the keepalive cap.
  store = {};
  posts = [];
  fetchBehavior = 'ok';
  sandbox.fetch = fetchStub;
  sandbox.document._banner = null;
  sandbox.authActiveUser = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = []; srPendingState = null; srIncrementSession = false; srPendingSeq = 0; confirmedSrSeq = 0; srPendingDelta = null; srPendingIsDelta = false;', Object.assign(sandbox, { __user: sandbox.authActiveUser }));
  // Seed a FAT stored state (200 untouched entries) + one session touch:
  vm.runInContext(`authActiveUser.srState = { vocab: {}, sentences: {}, sentencePairs: {} };
    for (let i = 0; i < 200; i++) authActiveUser.srState.vocab['old_' + i] = { interval: 128, dueAfterSession: 9999, lastSession: 50, lastResult: 'success' };`, sandbox);
  vm.runInContext('finalizeSession([{ type: "vocab", key: "cat", firstAttempt: true }]);', sandbox);
  var fullBytes = JSON.stringify(vm.runInContext('srPendingState', sandbox)).length;
  var deltaBytes = JSON.stringify(vm.runInContext('srPendingDelta', sandbox)).length;
  ok('delta is a small fraction of the full state', deltaBytes < fullBytes / 10);
  vm.runInContext('queueSessionEvent("study", { durationMs: 1000 });', sandbox);
  posts = [];
  await sandbox.flushAnalytics();
  var dBody = JSON.parse(posts.filter(function(pp){ return pp.url.includes('/saveAnalytics'); }).pop().body);
  ok('wire payload carries the delta flag', dBody.srDelta === true);
  ok('wire srState is the delta (single touched entry)', Object.keys(dBody.srState.vocab || {}).length === 1 && !!dBody.srState.vocab['cat']);
  // (after an accounted flush the in-memory triple is consumed — assert the
  // SENT delta was complete by checking the request body keys instead)
  ok('delta covers every touched key (cat present)', !!dBody.srState.vocab['cat']);

  // ---- 10. A failed retry keeps one copy; only a verified ACK says saved. ----
  store = {};
  posts = [];
  const reportRows = [];
  sandbox.window.BanBanFeedback = {
    newBatch: () => '1'.repeat(20),
    evidence: (name, data) => reportRows.push({ name, ...data }),
    begin: () => null, finish: () => {}, mark: () => {}, issue: () => {}
  };
  sandbox.fetch = async () => { throw new TypeError('no network'); };
  sandbox.__user = makeUser();
  vm.runInContext('authActiveUser = __user; analyticsQueue = [];', sandbox);
  const retryId = vm.runInContext('queueExerciseEvent("spelling", "study"); queueSessionEvent("study", {});', sandbox);
  const originalIds = sandbox.analyticsQueue.map(e => e.eventId).sort().join(',');
  for (let i = 0; i < 5; ++i) await sandbox.flushAnalytics();
  ok('five failures keep exactly the original two unique events', sandbox.analyticsQueue.map(e => e.eventId).sort().join(',') === originalIds);
  ok('pending study is not treated as saved', !sandbox.sessionSaveConfirmed(retryId));
  ok('report shows the two durable pending events', reportRows.some(e => e.name === 'save-result' && e.result === 'retry-pending' && e.queued === 2 && e.persisted));
  sandbox.fetch = fetchStub;
  fetchBehavior = 'ok';
  await sandbox.flushAnalytics();
  ok('verified retry marks the actual Study completion saved', sandbox.sessionSaveConfirmed(retryId) && sandbox.analyticsQueue.length === 0);
  ok('browser records counts without reporting exercise content', reportRows.some(e => e.result === 'confirmed' && e.added === 2) && !JSON.stringify(reportRows).includes('spelling'));

  // ---- 11. Large backlogs use normal foreground upload. ----
  sandbox.fetch = (url, options) => { sandbox.usedKeepalive = options.keepalive; return fetchStub(url, options); };
  vm.runInContext('analyticsQueue = [{ type: "exercise", eventId: "big_fixture", itemDetails: "x".repeat(80 * 1024) }];', sandbox);
  await sandbox.flushAnalytics();
  ok('an over-budget payload uses foreground fetch and drains', sandbox.usedKeepalive === false && sandbox.analyticsQueue.length === 0);

  // ---- 12. Resolving the app key after an account switch must not ship old work. ----
  const oldKeyLoader = sandbox.getAppKey;
  let unblockKey;
  sandbox.getAppKey = () => new Promise(resolve => { unblockKey = resolve; });
  let crossAccountPosts = 0;
  sandbox.fetch = () => { crossAccountPosts++; throw new Error('must not be called'); };
  vm.runInContext('analyticsQueue = [{ type: "exercise", eventId: "owner_a_only", ownerId: authActiveUser.id }];', sandbox);
  const oldFlush = sandbox.flushAnalytics();
  vm.runInContext('authActiveUser = {id:"owner_b"}; analyticsQueue = [];', sandbox);
  unblockKey('test');
  await oldFlush;
  ok('a key lookup completing after account switch never posts the old batch', crossAccountPosts === 0 && sandbox.analyticsQueue.length === 0);
  sandbox.getAppKey = oldKeyLoader;

  // ---- 13. No HTTP response on a tiny keepalive POST. The server may have
  // committed before the connection died. Retry the original IDs/sequence
  // with ordinary fetch and accept a duplicate receipt as confirmation.
  store = {};
  sandbox.authActiveUser = makeUser();
  sandbox.resetInMemorySessionState();
  sandbox.resetSaveRecovery();
  const attempts = [], committed = new Set();
  sandbox.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    attempts.push({ body, keepalive:options.keepalive });
    const duplicates = body.events.filter(e => committed.has(e.eventId)).map(e => e.eventId);
    body.events.forEach(e => committed.add(e.eventId));
    if (options.keepalive) throw new TypeError('no response');
    return { ok:true, json:async () => ({ duplicateEventIds:duplicates, srSeq:body.srSeq }) };
  };
  const gameId = vm.runInContext(`
    srPendingState = {vocab:{test:{interval:1}}}; srPendingSeq=1005; srIncrementSession=true;
    persistPendingSR();
    queueExerciseEvent("match", "game"); queueSessionEvent("game", {durationMs:350000});
  `, sandbox);
  const gameSaved = await sandbox.flushAnalyticsWithDeadline(2000);
  ok('no-response switches a small completion from keepalive to ordinary fetch',
      attempts.length === 2 && attempts[0].keepalive && !attempts[1].keepalive);
  ok('lost receipt recovers the same game and SR without creating new IDs',
      gameSaved && sandbox.sessionSaveConfirmed(gameId) && committed.size === 2 &&
      attempts.every(a => a.body.srSeq === 1005 && a.body.incrementSession && a.body.events[0].eventId === gameId));

  // ---- 14. A slow exercise save is still running at completion. Its ACK
  // must not clear pending SR or substitute for the later session's receipt.
  let releaseExercise;
  const held = new Promise(resolve => { releaseExercise = resolve; });
  const overlap = [];
  sandbox.fetch = async (url, options) => {
    const sent = JSON.parse(options.body);
    overlap.push(sent);
    if (overlap.length === 1) await held;
    return {ok:true, json:async () => ({addedEventIds:sent.events.map(e => e.eventId), srSeq:sent.srSeq})};
  };
  sandbox.queueExerciseEvent('match','study');
  const earlier = sandbox.flushAnalytics();
  const lateId = vm.runInContext(`
    srPendingState={vocab:{test:{interval:2}}}; srPendingSeq=1006; persistPendingSR();
    queueSessionEvent("study", {durationMs:350000});
  `, sandbox);
  const later = sandbox.flushAnalyticsWithDeadline(2000);
  releaseExercise();
  await earlier;
  ok('only one batch can consume pending progress at once',
     overlap.length === 1 && !!store.csPendingSRState_student_doris_test && !sandbox.sessionSaveConfirmed(lateId));
  ok('completion waits for its own receipt after a smaller batch drains',
     await later && overlap.length === 2 && overlap[1].srSeq === 1006 && sandbox.sessionSaveConfirmed(lateId));

  // ---- 15. Session-first sorting should not evict the unconfirmed session
  // when another exercise or diagnostic is appended to a full queue.
  const keepId = sandbox.queueSessionEvent('study',{});
  vm.runInContext(`for(let i=0;i<502;i++) analyticsQueue.push({type:'exercise',eventId:'q'+i});
    persistAnalyticsQueue();`, sandbox);
  ok('a capped queue retains unconfirmed credit ahead of old exercises',
     sandbox.analyticsQueue.length === 500 && sandbox.analyticsQueue[0].eventId === keepId &&
     JSON.parse(store.csAnalyticsQueue_student_doris_test)[0].eventId === keepId);

  // ---- 16. If the full queue exceeds local quota, preserve the small
  // session under the right owner without replacing the older exercise.
  sandbox.resetInMemorySessionState();
  sandbox.resetSaveRecovery();
  store = {};
  sandbox.authActiveUser = makeUser();
  sandbox.queueExerciseEvent('spelling','study','x'.repeat(4000));
  const oldQueue = store.csAnalyticsQueue_student_doris_test;
  quotaLimit = 1000;
  const quotaId = sandbox.queueSessionEvent('study',{durationMs:300000});
  ok('a failed queue write preserves the prior copy and backs up just the completion',
     store.csAnalyticsQueue_student_doris_test === oldQueue &&
     JSON.parse(store.csRecoverySessions_student_doris_test).length === 1 &&
     JSON.parse(store.csRecoverySessions_student_doris_test)[0].eventId === quotaId);
  sandbox.resetInMemorySessionState();
  sandbox.authActiveUser = {id:'different'};
  sandbox.reloadAnalyticsQueueForActiveUser();
  ok('a sibling cannot see the fallback completion',sandbox.analyticsQueue.length===0);
  sandbox.authActiveUser = makeUser();
  sandbox.reloadAnalyticsQueueForActiveUser();
  quotaLimit = Infinity;
  sandbox.persistAnalyticsQueue();
  sandbox.reloadAnalyticsQueueForActiveUser();
  ok('recovered primary and backup queues merge each ID once',
     sandbox.analyticsQueue.length===2 && sandbox.analyticsQueue.filter(e=>e.eventId===quotaId).length===1);
  sandbox.fetch=fetchStub;
  fetchBehavior='silent200';
  await sandbox.flushAnalytics();
  ok('an empty HTTP 200 retains the fallback session',!!store.csRecoverySessions_student_doris_test);
  fetchBehavior='ok';
  await sandbox.flushAnalytics();
  ok('a verified response retires the fallback and normal entry together',
     sandbox.sessionSaveConfirmed(quotaId) && !store.csRecoverySessions_student_doris_test && !store.csAnalyticsQueue_student_doris_test);
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH:', e); process.exit(1); });
