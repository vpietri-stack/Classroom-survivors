// Loaded only after server eligibility or an explicit local preview. No raw UA leaves this module.
const day = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
function safe(fn, fallback) {
    try { return fn(); } catch (_) { return fallback; }
}
function platform() {
    const ua = navigator.userAgent || '';
    const hint = navigator.userAgentData?.platform;
    const android = /Android/i.test(ua) || hint === 'Android';
    const harmony = /HarmonyOS|OpenHarmony|ArkWeb/i.test(ua) || /Harmony/i.test(hint || '');
    const ipad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const windows = /Windows NT/i.test(ua);
    const system = harmony ? 'HarmonyOS' : android ? 'Android' : ipad ? 'iPadOS' :
        /iPhone|iPod/i.test(ua) ? 'iOS' : windows ? 'Windows' : /Macintosh/i.test(ua) ? 'macOS' : 'Other';
    const families = [
        ['WeChat', /MicroMessenger\/(\d+)/i], ['Huawei', /(?:HuaweiBrowser|ArkWeb)\/(\d+)/i],
        ['Xiaomi', /MiuiBrowser\/(\d+)/i], ['QQ', /(?:MQQBrowser|QQBrowser)\/(\d+)/i],
        ['Baidu', /baiduboxapp\/(\d+)/i], ['Quark', /Quark\/(\d+)/i],
        ['UC', /UCBrowser\/(\d+)/i], ['OPPO', /(?:HeyTapBrowser|OppoBrowser)\/(\d+)/i],
        ['Vivo', /VivoBrowser\/(\d+)/i], ['Edge', /Edg(?:A|iOS|e)?\/(\d+)/i],
        ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/i], ['WebView', /;\s*wv\)/i],
        ['Chromium', /(?:Chrome|CriOS)\/(\d+)/i], ['Safari', /Version\/(\d+).*Safari/i]
    ];
    const [browser, pattern] = families.find(([, re]) => re.test(ua)) || ['Other', /$^/];
    const version = harmony ? /(?:OpenHarmony|HarmonyOS)[\s/]+(\d+)/i : android ? /Android[\s/]+(\d+)/i :
        /i(Pad)?OS/.test(system) ? /OS (\d+)_/i : /$^/;
    return { system, browser, osMajor: Number(ua.match(version)?.[1]) || undefined,
        browserMajor: Number(ua.match(pattern)?.[1]) || undefined,
        t1: android && /\bT1\b/i.test(ua), conflictingPlatform: (windows && (android || harmony)) || (android && ipad) };
}
function graphics() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    for (const kind of ['webgl2', 'webgl']) {
        const gl = safe(() => canvas.getContext(kind, { powerPreference: 'low-power', antialias: false }));
        if (!gl) continue;
        safe(() => gl.getExtension('WEBGL_lose_context')?.loseContext());
        return kind === 'webgl2' ? 'WebGL 2' : 'WebGL 1';
    }
    return 'unavailable';
}
async function bounded(fn) {
    let timer;
    try {
        return await Promise.race([Promise.resolve().then(fn),
            new Promise(resolve => { timer = setTimeout(resolve, 900); })]);
    } catch (_) { return undefined; } finally { clearTimeout(timer); }
}
export async function inspect(canDraw = () => true) {
    const started = performance.now();
    const reload = safe(() => performance.getEntriesByType('navigation')[0]?.type);
    const result = { ...platform(), width: innerWidth, height: innerHeight,
        layout: innerWidth > innerHeight ? 'landscape' : 'portrait', touch: navigator.maxTouchPoints > 0,
        install: navigator.standalone || safe(() => matchMedia('(display-mode: standalone)').matches) ?
            'standalone' : 'browser',
        graphics: canDraw() ? safe(graphics, 'deferred') : 'deferred',
        wasm: typeof WebAssembly !== 'undefined', worker: typeof Worker !== 'undefined',
        cache: safe(() => !!window.caches, false), indexedDB: safe(() => !!window.indexedDB, false),
        localStorage: safe(() => { localStorage.getItem('csCompat'); return true; }, false),
        serviceWorker: 'serviceWorker' in navigator, microphone: !!navigator.mediaDevices?.getUserMedia,
        reload: ['reload','navigate','back_forward'].includes(reload) ? reload : 'other',
        discarded: document.wasDiscarded, longTaskSupport: !!window.PerformanceObserver?.supportedEntryTypes?.includes('longtask') };
    result.probeMs = Math.round(performance.now() - started);
    const [storage, permission] = await Promise.all([
        bounded(() => navigator.storage?.estimate()),
        bounded(() => navigator.permissions?.query({ name: 'microphone' }))
    ]);
    if (Number.isFinite(storage?.quota - storage?.usage))
        result.freeMB = Math.max(0, Math.round((storage.quota - storage.usage) / 1048576));
    result.micPermission = ['prompt','denied','granted'].includes(permission?.state) ? permission.state : 'unknown';
    return result;
}

function storage(plan) {
    const key = 'csCompat_v1_' + plan.owner;
    const old = safe(() => JSON.parse(localStorage.getItem(key)));
    const id = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    const state = { trial: plan.trial, day: day(), browserId: old?.trial === plan.trial ? old.browserId : id(), stage: 0 };
    function read() {
        const saved = safe(() => JSON.parse(localStorage.getItem(key)));
        if (saved?.trial === state.trial && saved.day === state.day && saved.browserId === state.browserId)
            state.stage = Math.max(state.stage, saved.stage);
        return state.stage;
    }
    function write(stage) {
        state.stage = Math.max(read(), stage);
        safe(() => localStorage.setItem(key, JSON.stringify(state)));
    }
    write(0);
    return { state, read, write };
}

export function observe(plan, active, send, finished) {
    const { state, read, write } = storage(plan);
    if (read() >= 2) { finished(); return null; }
    let ended = false, sending = false, due = false, device, observer, retry, follow, attempts = 0;
    const started = performance.now(), cleanups = [];
    const stats = { requests: 0, networkErrors: 0, saveFailures: 0, saves: 0, missingAcks: 0,
        resourceErrors: 0, scriptErrors: 0, contextLosses: 0, speechChecks: 0, speechErrors: 0, micUsed: false };
    function listen(target, name, fn) {
        target.addEventListener(name, fn, true);
        cleanups.push(() => target.removeEventListener(name, fn, true));
    }
    function stop() {
        if (ended) return;
        ended = true;
        clearTimeout(retry); clearTimeout(follow);
        observer?.disconnect();
        cleanups.forEach(fn => fn());
        finished();
    }
    function live() {
        if (ended || !active() || Date.now() >= Date.parse(plan.endsAt) || state.day !== day()) { stop(); return false; }
        return true;
    }
    function followUp() {
        if (!live() || !stats.practiceSeen) return;
        due = true;
        upload();
    }
    function practice() {
        stats.practiceSeen = true;
        if (!follow) follow = setTimeout(followUp, 90000);
    }
    async function upload() {
        if (!device || sending || !live() || navigator.onLine === false) return;
        const stage = read() + 1;
        if (stage > 2) return stop();
        if (stage === 2 && !due) return;
        if (attempts >= 3) return stop();
        sending = true;
        attempts++;
        let accepted = false;
        try {
            const mark = name => safe(() => performance.getEntriesByName('student-' + name).slice(-1)[0]?.startTime);
            const duration = mark('lesson-ready') - mark('sign-in-start');
            const sample = { ...device, ...stats, observedSeconds: Math.round((performance.now() - started) / 1000),
                startupMs: duration >= 0 ? Math.round(duration) : undefined,
                speechReady: safe(() => window.AdaptiveSpeech?.isReady()) };
            const result = await send({ trial: plan.trial, browserId: state.browserId, day: state.day, stage, sample });
            if (!live() || result?.accepted === false) return stop();
            if (result?.accepted === true) { write(stage); accepted = true; attempts = 0; }
        } catch (_) { /* A later attempt can retry without delaying the lesson. */ }
        finally { sending = false; }
        if (ended || read() >= 2) return stop();
        clearTimeout(retry);
        if (!accepted) retry = setTimeout(upload, attempts * 15000);
        else if (due) upload();
    }
    const expiry = setTimeout(stop, Math.min(15 * 60000, Math.max(0, Date.parse(plan.endsAt) - Date.now())));
    cleanups.push(() => clearTimeout(expiry));
    listen(window, 'error', e => { if (e.target === window) stats.scriptErrors++; else stats.resourceErrors++; });
    listen(window, 'unhandledrejection', () => stats.scriptErrors++);
    listen(document, 'webglcontextlost', () => stats.contextLosses++);
    listen(window, 'beforeinstallprompt', () => { stats.install = 'prompt available'; });
    listen(window, 'online', upload);
    listen(document, 'visibilitychange', () => { if (document.hidden) followUp(); else upload(); });
    listen(window, 'pagehide', followUp);
    safe(() => {
        if (!window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) return;
        observer = new PerformanceObserver(list => {
            for (const task of list.getEntries()) {
                stats.longTasks++;
                stats.worstTaskMs = Math.max(stats.worstTaskMs || 0, Math.round(task.duration));
            }
        });
        observer.observe({ entryTypes: ['longtask'] });
        stats.longTasks = 0;
    });
    async function collect(deadline) {
        if (!live()) return;
        try {
            device = await inspect(() => !document.hidden && !deadline?.didTimeout &&
                !!document.getElementById('step-greeting')?.getClientRects().length);
            if (live()) upload();
        } catch (_) { stop(); }
    }
    const delay = setTimeout(() => {
        if (window.requestIdleCallback) {
            const task = requestIdleCallback(collect, { timeout: 4000 });
            cleanups.push(() => window.cancelIdleCallback?.(task));
        } else collect();
    }, 2500);
    cleanups.push(() => clearTimeout(delay));
    return { stop, practice,
        mic() { stats.micUsed = true; practice(); },
        network(status, ms, save) {
            stats.requests++;
            stats.slowestRequestMs = Math.max(stats.slowestRequestMs || 0, Math.round(ms));
            if (!status || status >= 400) { stats.networkErrors++; if (save) stats.saveFailures++; }
        },
        ack(complete) { stats.saves++; if (!complete) stats.missingAcks++; },
        speech(action, failed, elapsed, total, downloaded, cached) {
            if (failed) { stats.speechErrors++; return; }
            if (action === 'load') {
                stats.speechLoadMs = Math.round(elapsed);
                stats.speechNetworkKB = Math.round(downloaded / 1024);
                stats.speechCachedKB = Math.round(cached / 1024);
            } else if (action === 'assess') {
                stats.speechChecks++;
                stats.speechMs = Math.max(stats.speechMs || 0, Math.round(total));
                practice();
            }
        }
    };
}
