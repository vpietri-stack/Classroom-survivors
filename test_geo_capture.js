// Login geolocation permission policy and privacy-safe queue entries.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, 'sr_engine.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(__dirname, 'teaching_content.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(__dirname, 'frontend_auth.js'), 'utf8');

// Backing store for the localStorage stub. It lives ON the VM context (not in
// a Node-side `let`) because the driver's `store = {}` resets execute INSIDE
// the VM — a global rebinding there only clears the store the stub reads if
// the stub reads it back through the contextified sandbox object.
const localStorageStub = {
  getItem: (k) => (k in context.store ? context.store[k] : null),
  setItem: (k, v) => { context.store[k] = String(v); },
  removeItem: (k) => { delete context.store[k]; }
};

// geoCalls / geoBehavior live ON the context for the same reason as `store`:
// the stub (Node side) increments/reads them, and the driver (VM side) reads
// geoCalls and rebinds geoBehavior — the shared home is the sandbox object.
const navigatorStub = {
  userAgent: 'test', platform: 'test', maxTouchPoints: 0,
  // sendBeacon stub (from test_session_flush_deadline.js): the beacon flush
  // path records its POST here instead of silently skipping.
  sendBeacon: () => true,
  get permissions() {
    if (context.geoPermission === 'unknown') return undefined;
    return { query: async () => ({ state: context.geoPermission }) };
  },
  get geolocation() {
    if (context.geoBehavior === 'absent') return undefined;
    return {
      getCurrentPosition(ok, err) {
        context.geoCalls++;
        if (context.geoBehavior === 'success') ok({ coords: { latitude: 25.045678, longitude: 102.712345 } });
        else if (context.geoBehavior === 'pending') context.finishGeo = ok;
        else if (context.geoBehavior === 'denyOnPrompt') {
          context.geoPermission = 'denied';
          context.geoError = err({ code: 1 });
        } else context.geoError = err({ code: 3 });
      }
    };
  }
};

const context = {
  store: {}, // localStorage backing store (see localStorageStub above)
  geoCalls: 0,
  geoBehavior: 'success',
  geoPermission: 'prompt',
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {} }), body: { appendChild() {} } },
  navigator: navigatorStub,
  localStorage: localStorageStub,
  window: { addEventListener: () => {}, location: { href: '' } },
  location: { href: '' },
  console, fetch: () => Promise.resolve({ ok: true, json: async () => ({}) }),
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval, Math, JSON, Date, Promise, Array, Object, String, Number, isNaN, parseInt, parseFloat, RegExp, Error, Set, Map,
  // Stubs copied from test_session_flush_deadline.js (the working reference for
  // this VM-blob pattern) that the brief's list lacked: frontend_auth.js reads
  // API_BASE_URL at module top (line 2), apiFetch awaits getAppKey, and the
  // beacon flush path constructs a Blob + URLSearchParams query string.
  API_BASE_URL: 'http://test.local/api',
  getAppKey: () => Promise.resolve('test-key'),
  Blob: class { constructor(parts) { this._text = Array.isArray(parts) ? parts.join('') : String(parts); } },
  URLSearchParams,
  __pass: 0, __fail: 0,
  report(name, cond) { if (cond) { context.__pass++; console.log('  PASS', name); } else { context.__fail++; console.log('  FAIL', name); } }
};
vm.createContext(context);

const driver = `
var isTestMode = false;
${src}

(async function runTests() {
  function reset(permission, outcome = 'success') {
    store = {};
    geoCalls = 0;
    geoPermission = permission;
    geoBehavior = outcome;
    geoError = undefined;
    analyticsQueue.length = 0;
    authActiveUser = { id: 'stu1', fullName: 'Synthetic learner' };
  }
  const deniedEvents = () => analyticsQueue.filter(event => event.diagnostic === 'locationPermission');
  const fixes = () => analyticsQueue.filter(event => event.type === 'geo');

  report('rounds coordinates to two decimals before sending', csGeoRound(25.045678) === 25.05 && csGeoRound(-25.045678) === -25.05);
  reset('prompt');
  authActiveUser = null;
  await csMaybeCaptureGeo();
  report('no active user: no request', geoCalls === 0);
  authActiveUser = { id: 'stu1' };
  isTestMode = true;
  await csMaybeCaptureGeo();
  report('test mode: no request', geoCalls === 0);
  isTestMode = false;

  reset('prompt', 'timeout');
  await csMaybeCaptureGeo();
  await csMaybeCaptureGeo();
  authActiveUser = { id: 'stu2' };
  await csMaybeCaptureGeo();
  report('one automatic prompt per origin across logins and accounts', geoCalls === 1);

  reset('prompt', 'denyOnPrompt');
  await csMaybeCaptureGeo();
  await geoError;
  await csMaybeCaptureGeo();
  const denied = deniedEvents()[0];
  report('denial during the first request is stored and never prompts again', geoCalls === 1 &&
    deniedEvents().length === 1 && denied.type === 'device' && denied.locationPermission === 'denied' &&
    denied.ownerId === 'stu1' && !('lat' in denied) && !('lng' in denied));

  reset('denied');
  await csMaybeCaptureGeo();
  await csMaybeCaptureGeo();
  report('browser-reported denial is recorded once without calling geolocation', geoCalls === 0 && deniedEvents().length === 1);
  geoPermission = 'granted';
  await csMaybeCaptureGeo();
  await csMaybeCaptureGeo();
  report('a grant made in browser settings restores collection on every login', geoCalls === 2 && fixes().length === 2);
  report('location fixes are rounded and attributed to the active student', fixes().every(event =>
    event.lat === 25.05 && event.lng === 102.71 && event.ownerId === 'stu1' && event.eventId && event.timestamp));
  geoPermission = 'prompt';
  await csMaybeCaptureGeo();
  report('an expired grant does not trigger a new login prompt', geoCalls === 2);

  reset('unknown', 'timeout');
  await csMaybeCaptureGeo();
  await csMaybeCaptureGeo();
  report('a browser with no permission query gets at most one request', geoCalls === 1);

  reset('prompt');
  localStorage.setItem('csGeoDone_stu1', JSON.stringify({ status: 'fail' }));
  await csMaybeCaptureGeo();
  report('legacy location status suppresses a repeated prompt', geoCalls === 0);

  reset('granted', 'pending');
  await csMaybeCaptureGeo();
  authActiveUser = { id: 'stu2' };
  finishGeo({ coords: { latitude: 25.045678, longitude: 102.712345 } });
  report('a late location fix is dropped on account switch', fixes().length === 0);

  reset('granted', 'absent');
  await csMaybeCaptureGeo();
  report('missing geolocation API does not affect login', geoCalls === 0);
  clearTimeout(analyticsFlushTimer);
})();
`;

vm.runInContext(driver, context).then(() => {
  console.log(`\n${context.__pass} passed, ${context.__fail} failed`);
  if (context.__fail > 0) process.exitCode = 1;
}).catch(error => { console.error(error); process.exitCode = 1; });
