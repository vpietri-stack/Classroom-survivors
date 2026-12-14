// The standalone preview has no roster, API requests or rollout actions.
const panel = document.getElementById('compatPanel');
const preview = document.getElementById('compatPreview');
const toggle = document.getElementById('compatToggle');
function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
}
const row = parent => add(parent, 'div', '', 'cp-row');
function button(parent, label, action, cls) {
    const b = add(parent, 'button', label, cls);
    b.type = 'button';
    b.onclick = action;
    return b;
}
function cards(parent, items) {
    const grid = add(parent, 'div', '', 'cp-grid');
    for (const [title, value] of items) {
        const box = add(grid, 'div', '', 'cp-box');
        add(box, 'small', title);
        add(box, 'strong', value);
    }
}
const time = iso => new Date(iso).toLocaleString('en-GB', { timeZone:'Asia/Shanghai', month:'short',day:'numeric',hour:'2-digit',minute:'2-digit' });
const ms = n => n == null ? 'Unknown' : n + ' ms';
const yes = b => b == null ? 'Unknown' : b ? 'Yes' : 'No';
const describe = s => [s.t1 ? 'T1' : '', s.system, s.osMajor, '·', s.browser, s.browserMajor].filter(Boolean).join(' ');
function findings(s) {
    const notes = [];
    if (s.saveFailures) notes.push(s.saveFailures + ' failed save requests');
    if (s.missingAcks) notes.push(s.missingAcks + ' incomplete save confirmations');
    if (s.networkErrors) notes.push(s.networkErrors + ' API errors');
    if (s.resourceErrors) notes.push(s.resourceErrors + ' resource errors');
    if (s.scriptErrors) notes.push(s.scriptErrors + ' script errors');
    if (s.speechErrors) notes.push(s.speechErrors + ' speech errors');
    if (s.contextLosses) notes.push('graphics context lost');
    if (s.graphics === 'unavailable') notes.push('WebGL unavailable');
    if (s.micPermission === 'denied') notes.push('microphone blocked');
    if (s.conflictingPlatform) notes.push('mixed platform signals');
    if (s.discarded) notes.push('tab previously discarded');
    return notes;
}
function device(parent, s, local) {
    const issues = findings(s);
    if (issues.length) add(parent, 'p', issues.join(' · '), 'cp-warn');
    cards(parent, [
        ['Platform estimate', describe(s)], ['Browser window', s.width ? s.width + ' × ' + s.height + ' · ' + s.layout : 'Unknown'],
        ['Graphics context', s.graphics], ['Launch mode', s.install], ['Microphone permission', s.micPermission],
        ['Estimated browser space left', s.freeMB == null ? 'Unknown' : s.freeMB + ' MB'],
        ['Check time on main thread', ms(s.probeMs)], ['Page opened by', s.reload]
    ]);
    add(parent, 'p', Object.entries({ Touch:s.touch, Microphone:s.microphone, WebAssembly:s.wasm,
        Worker:s.worker, Cache:s.cache, IndexedDB:s.indexedDB, 'Local storage':s.localStorage,
        'Service worker':s.serviceWorker }).map(([name, value]) => name + ' ' + yes(value).toLowerCase()).join(' · '));
    if (local) return;
    cards(parent, [
        ['Observation time', (s.observedSeconds ?? '—') + ' s'], ['Sign-in to lesson ready', ms(s.startupMs)],
        ['Confirmed save batches', s.saves ? (s.saves - (s.missingAcks || 0)) + ' of ' + s.saves : 'None observed'],
        ['Slowest of ' + (s.requests || 0) + ' API calls', ms(s.slowestRequestMs)],
        ['Long tasks (50 ms+)', !s.longTaskSupport ? 'Unknown' : s.longTasks ? s.longTasks + ' · max ' + ms(s.worstTaskMs) : 'None observed'],
        ['Recording started', s.micUsed ? 'Yes' : 'Not observed'], ['Speech ready', yes(s.speechReady)],
        ['Slowest of ' + (s.speechChecks || 0) + ' speech checks', ms(s.speechMs)],
        ['Speech loading time', ms(s.speechLoadMs)], ['Speech download / reuse', s.speechNetworkKB == null ? 'Unknown' :
            s.speechNetworkKB + ' / ' + (s.speechCachedKB ?? '—') + ' KB']
    ]);
}
function showPreview() {
    const bar = row(preview);
    add(bar, 'h2', 'This browser');
    const box = add(preview, 'div');
    box.setAttribute('aria-live', 'polite');
    const run = button(bar, 'Check this browser', async () => {
        run.disabled = true;
        box.textContent = 'Checking browser support…';
        try {
            const { inspect } = await import('./compatibility_probe.js?v=1');
            const sample = await inspect();
            box.replaceChildren();
            device(box, sample, true);
            add(box, 'p', 'This checks available features. A game, home-screen installation and actual speech recognition still need separate trials.');
        } catch (_) { box.textContent = 'This browser could not finish the local check.'; }
        finally { run.disabled = false; }
    }, 'cp-primary');
}

function reports(data, names) {
    const rows = new Map(), received = new Set(), followed = new Set();
    for (const r of data.reports) {
        received.add(r.studentId);
        if (r.stage === 2) followed.add(r.studentId);
        const key = r.studentId + '/' + r.browserId;
        if (!rows.has(key)) rows.set(key, []);
        rows.get(key).push(r);
    }
    const groups = [...rows.values()];
    const flagged = group => group.some(r => findings(r.sample).length);
    cards(panel, [['Students reporting', received.size + (data.phase === 'pilot' ? ' / 5' : '')],
        ['Browser profiles', rows.size], ['Students with practice data', followed.size],
        ['Profiles to review', groups.filter(flagged).length]]);
    if (data.phase === 'pilot') {
        for (const [label, ids] of [
            ['No report yet', data.pilot.filter(id => !received.has(id))],
            ['Waiting for practice', data.pilot.filter(id => received.has(id) && !followed.has(id))]
        ]) if (ids.length) add(panel, 'p', label + ' — ' + ids.map(id => names.get(id) || 'Unknown student').join(', '), 'cp-warn');
    }
    if (groups.length) {
        add(panel, 'h3', 'Browser profiles');
        add(panel, 'p', 'Open a row to see individual checks. Times are in Beijing. A student may use several browsers.');
    }
    groups.sort((a,b) => Number(flagged(b)) - Number(flagged(a)));
    for (const group of groups) {
        group.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt) || b.stage - a.stage);
        const latest = group[0], title = names.get(latest.studentId) || 'Unknown student';
        const details = add(panel, 'details'), header = add(details, 'summary');
        add(header, 'b', title);
        add(header, 'span', describe(latest.sample));
        const hasPractice = group.some(r => r.stage === 2);
        add(header, 'span', flagged(group) ? 'Review signals' : hasPractice ? 'Practice observed' : 'Device only',
            flagged(group) ? 'cp-warn' : hasPractice ? 'cp-good' : '');
        const pick = add(details, 'select');
        pick.setAttribute('aria-label', 'Report for ' + title);
        for (const r of group) pick.add(new Option(time(r.updatedAt) + (r.stage === 2 ? ' · Practice' : ' · Device') +
            (findings(r.sample).length ? ' · Review' : '')));
        const body = add(details, 'div');
        pick.onchange = () => { body.replaceChildren(); device(body, group[pick.selectedIndex].sample); };
        pick.selectedIndex = Math.max(0, group.findIndex(r => findings(r.sample).length));
        pick.onchange();
    }
    add(panel, 'p', 'A missing report can mean no visit or a blocked upload. A missing save confirmation needs investigation. WebGL support alone cannot predict game speed.');
    return data.pilot.length === 5 && data.pilot.every(id => followed.has(id) && !data.excluded.includes(id));
}

function control(data) {
    const roster = allStudents.filter(s => !s.role || s.role === 'student');
    const names = new Map(roster.map(s => [s.id, [s.fullName || s.login, s.book, s.classTime].filter(Boolean).join(' · ')]));
    const choices = [...names].filter(([id]) => !data.excluded.includes(id)).sort((a,b) => a[1].localeCompare(b[1]));
    function picker(parent, prompt) {
        const pick = add(parent, 'select');
        pick.setAttribute('aria-label', prompt);
        pick.add(new Option(prompt, ''));
        for (const [id, label] of choices) pick.add(new Option(label, id));
        return pick;
    }
    function change(action, fields, message) {
        if (confirm(message)) load({ action, revision:data.revision, ...fields });
    }
    const bar = row(panel);
    add(bar, 'h2', 'Device compatibility');
    button(bar, 'Refresh', () => load());
    if (data.active) button(bar, 'Stop collection', () => change('stop', {}, 'Stop accepting reports for this rollout?'), 'cp-stop');
    const phase = data.phase === 'all' ? 'All eligible students' : 'Five-student pilot';
    add(panel, 'p', data.phase === 'off' ? 'Collection is off.' : phase + (data.stopped ? ' · Stopped' :
        (data.active ? ' · Ends ' : ' · Ended ') + time(data.endsAt) + ' Beijing time'));
    add(panel, 'p', 'Up to two summaries per browser profile each day. Reports expire after 14 days. No audio, answers, screenshots or detailed incident recording are required.');
    const complete = reports(data, names);
    if (data.phase === 'pilot' && !data.stopped) {
        add(panel, 'h3', 'Before expanding');
        add(panel, 'p', 'Check all five practice reports. Investigate failed saves, unexpected delays and errors. Confirm lessons still run normally and family permissions cover the wider group.');
        const check = add(panel, 'label'), consent = add(check, 'input');
        consent.type = 'checkbox';
        consent.disabled = !complete;
        check.append(' I reviewed the five follow-ups and cleared the wider rollout.');
        const expand = button(row(panel), 'Enable for everyone for 14 days', () =>
            change('expand', { reviewed:true }, 'Collect summaries for all students except excluded accounts for 14 days?'), 'cp-primary');
        expand.disabled = true;
        consent.onchange = () => { expand.disabled = !complete || !consent.checked; };
    }
    if (!data.active) {
        add(panel, 'h3', 'Start a seven-day pilot');
        const selects = add(panel, 'div', '', 'cp-grid');
        const picks = Array.from({length:5}, (_,i) => picker(selects, 'Student ' + (i + 1)));
        const start = button(panel, 'Start with these five', () => {
            const ids = picks.map(p => p.value);
            change('pilot', {ids}, 'Start a new seven-day pilot? This replaces the current report view.\n\n' +
                ids.map(id => names.get(id)).join('\n'));
        }, 'cp-primary');
        start.disabled = true;
        selects.onchange = () => { start.disabled = picks.some(p => !p.value) || new Set(picks.map(p => p.value)).size !== 5; };
    }
    if (data.phase !== 'off') {
        add(panel, 'h3', 'Family opt-outs');
        add(panel, 'p', 'Excluded accounts stay excluded in later rollouts. Excluding a pilot student blocks expansion of that pilot.');
        const bar = row(panel), pick = picker(bar, 'Choose student');
        const remove = button(bar, 'Exclude from collection', () =>
            change('exclude', { id:pick.value }, 'Exclude ' + names.get(pick.value) + ' from this and future collections?'));
        remove.disabled = true;
        pick.onchange = () => { remove.disabled = !pick.value; };
        if (data.excluded.length) add(panel, 'p', data.excluded.map(id => names.get(id) || 'Unknown student').join(', '));
    }
}
let busy = false;
async function load(body) {
    if (busy || !isAdmin) return;
    busy = true;
    panel.textContent = body ? 'Saving…' : 'Loading compatibility reports…';
    try {
        const endpoint = API_BASE + '/clientDiagnostics?view=compatibility';
        if (body) {
            const response = await apiFetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
            if (!response.ok || !(await response.json()).saved) throw Error('Could not confirm the change. Refresh before trying again.');
        }
        const response = await apiFetch(endpoint, {cache:'no-store'});
        const data = await response.json();
        if (!response.ok || data.schema !== 1 || !Array.isArray(data.reports))
            throw Error('Compatibility controls are unavailable on this API. The browser preview works independently.');
        panel.replaceChildren();
        control(data);
    } catch (e) {
        panel.replaceChildren();
        add(panel, 'p', e.message || 'Unable to load reports.', 'cp-warn');
        button(row(panel), 'Refresh', () => load());
    } finally {
        const link = add(panel, 'a', 'Open local browser check');
        link.href = 'compatibility.html';
        link.target = '_blank';
        link.rel = 'noopener';
        link.className = 'cp-good';
        busy = false;
    }
}
if (preview) {
    showPreview();
    add(panel, 'h2', 'Example pilot · fictional data');
    add(panel, 'p', 'This example shows two practice reports, one device check and two students still to come.');
    const mock = { width:820, height:1180, layout:'portrait', touch:true, install:'browser', graphics:'WebGL 2',
        microphone:true, micPermission:'prompt', cache:true, indexedDB:true, localStorage:true, worker:true, wasm:true,
        serviceWorker:true, reload:'navigate', freeMB:850, probeMs:9, observedSeconds:116, requests:6, saves:2, startupMs:1250 };
    const students = ['Student A','Student B','Student C','Student D','Student E'];
    const example = (i,stage,fields) => ({ studentId:students[i], browserId:'sample', stage,
        updatedAt:new Date(Date.now() - (i + 1) * 600000).toISOString(), sample:{ ...mock, ...fields } });
    reports({ phase:'pilot', pilot:students, excluded:[], reports:[
        example(0,2,{ system:'Android',browser:'WeChat',micPermission:'granted',micUsed:true,speechChecks:2,speechMs:950,speechReady:true }),
        example(1,2,{ system:'Windows',browser:'Edge',touch:false,layout:'landscape',width:1320,height:780,missingAcks:1 }),
        example(2,1,{ system:'iPadOS',browser:'Safari',graphics:'deferred',observedSeconds:4,saves:0 })
    ] }, new Map(students.map(s => [s,s])));
} else if (toggle) {
    toggle.onclick = () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute('aria-expanded', String(!panel.hidden));
        if (!panel.hidden) load();
    };
}
