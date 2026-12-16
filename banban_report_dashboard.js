(() => {
    'use strict';
    let request = 0, before = null;
    const get = () => document.getElementById('banbanReportInbox');
    const reasonLabels = {
        'account-not-found': 'account not found', 'password-rejected': 'password rejected',
        'session-invalid': 'missing or invalid sign-in session', 'session-expired': 'sign-in session expired',
        'access-rejected': 'API access rejected', 'server-error': 'server error', 'invalid-batch': 'invalid save batch',
        persisted: 'server write completed', 'store-conflict': 'database write conflict',
        'store-throttled': 'database rate-limited', 'store-error': 'server-side save failed'
    };
    function showSaveEvidence(e) {
        if (e.step === 'save-send') return [
            e.queued === undefined ? '' : `${e.queued} waiting locally`,
            e.sessions === undefined ? '' : `${e.sessions} sessions / ${e.exercises} exercises sent`,
            e.bytes === undefined ? '' : `${e.bytes} bytes (${e.keepalive ? 'keepalive' : 'foreground'})`
        ];
        if (e.step === 'save-result') return [
            e.queued === undefined ? '' : `${e.queued} still queued`,
            e.persisted === undefined ? '' : e.persisted ? 'local queue persisted' : 'could not write local storage',
            e.added === undefined ? '' : `${e.added} saved / ${e.duplicate} already saved`
        ];
        return [];
    }
    function showPractice(root, p) {
        if (!p) return;
        const at = ms => Number.isFinite(ms) ? '+' + (ms / 1000).toFixed(1) + 's' : '';
        const line = (...parts) => {
            const text = parts.filter(Boolean).join(' · ');
            if (text) root.appendChild(make('p', text));
        };
        const screens = { 'step-greeting':'Home', studyModeOverlay:'Study', 'study-complete':'Study results',
            gameSelectionOverlay:'Game picker', loginOverlay:'Sign in', profileSelectionOverlay:'Saved profiles',
            studentBootStatus:'Loading', 'preview-notes-overlay':'Preview notes' };
        for (const [label, item] of [['When opened',p.current], ['Last completed exercise',p.lastCompleted], ['Left practice',p.lastExit]]) {
            if (!item) continue;
            const screen = screens[item.screen] || item.screen;
            line(label, at(item.atMs ?? p.atMs), screen, item.activity !== screen?.toLowerCase() && item.activity,
                item.round && 'Round ' + item.round, item.exercise, item.position && '#' + item.position,
                item.book, item.unit !== undefined && 'U' + item.unit, item.page !== undefined && 'p. ' + item.page, item.id);
        }
        line(p.entry && [p.entry.mode, 'entry', p.entry.result, at(p.entry.atMs)].join(' '),
            p.foreground === undefined ? '' : p.foreground ? 'Foreground' : 'Background',
            p.lastHiddenMs !== undefined && 'Hidden ' + at(p.lastHiddenMs), p.lastReturnMs !== undefined && 'Returned ' + at(p.lastReturnMs));
        const model = (label, state, pct) => state && label + ' ' + state +
            (Number.isFinite(pct) && ['loading','preparing'].includes(state) ? ' ' + pct + '%' : '');
        line(p.microphone && 'Microphone ' + p.microphone, p.recorder && 'Recorder ' + p.recorder,
            model('Recognizer',p.recognizer,p.recognizerPct), model('Grader',p.grader,p.graderPct));
        line(p.completion && 'Latest ' + (p.completionActivity || 'session') + ' completion ' + p.completion + ' on device',
            p.queuedSessions !== undefined && p.queuedSessions + ' sessions waiting locally');
    }
    function setStatus(message) { get().querySelector('[data-report-status]').textContent = message; }
    function make(tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
    }
    async function json(path) {
        const res = await apiFetch(API_BASE + '/bugReports' + path, { cache: 'no-store' });
        if (res.status === 403) throw new Error('Admin access is required to read reports.');
        if (res.status === 404) throw new Error('No such report, or this inbox is not enabled.');
        if (!res.ok) throw new Error('Could not reach the report inbox. Try Refresh.');
        return res.json();
    }
    async function list(older = false) {
        const ticket = ++request, root = get(), index = root.querySelector('[data-report-list]');
        root.querySelector('[data-report-older]').hidden = true;
        if (!older) index.replaceChildren();
        root.querySelector('[data-report-detail]').replaceChildren();
        setStatus('Loading reports…');
        try {
            const page = await json(older && before ? '?before=' + encodeURIComponent(before) : '');
            if (request !== ticket) return;
            before = page.before;
            for (const r of page.reports) {
                const row = make('li', '');
                const button = make('button', r.id + ' · ' + r.category + ' · ' + new Date(r.receivedAt).toLocaleString() +
                    (r.followUpMode ? ' · follow-up available' : '') +
                    (r.hasDiagnostics ? ' · technical details' : ' · no technical details'));
                button.type = 'button';
                button.className = 'dash-action-btn';
                button.addEventListener('click', () => detail(r.id));
                row.appendChild(button);
                index.appendChild(row);
            }
            setStatus(index.children.length ? index.children.length + ' reports shown' : 'No reports in the last 14 days.');
        } catch (e) { if (request === ticket) setStatus(e.message); }
        finally { if (request === ticket) root.querySelector('[data-report-older]').hidden = !before; }
    }
    async function detail(id) {
        const ticket = ++request, content = get().querySelector('[data-report-detail]');
        content.replaceChildren();
        setStatus('Loading ' + id + '…');
        try {
            const r = await json('/' + encodeURIComponent(id));
            if (request !== ticket) return;
            content.append(make('h3', r.id), make('p', r.description || 'No description supplied.'));
            if (r.followUp) {
                const f = r.followUp;
                const account = f.mode === 'account';
                const classes = account ? (f.classTimes || []).join(' / ') : f.classTime;
                content.appendChild(make('p', ['Follow up: ' + (f.name || 'Student name unavailable'), classes,
                    account ? 'BanBan account verified' : 'Name supplied by reporter (not verified)'].filter(Boolean).join(' · ')));
            } else {
                content.appendChild(make('p', 'Anonymous report. No follow-up details shared.'));
            }
            if (r.diagnostics) {
                const d = r.diagnostics;
                content.appendChild(make('p', [d.version, d.browser, d.os, d.serviceWorkerControlled ? 'Service worker controls page (cache source unknown)' : 'No service worker control'].join(' · ')));
                if (d.startupRetried) content.appendChild(make('p', 'Page opened after one startup retry.'));
                showPractice(content, d.practice);
                const timeline = make('ol', '');
                for (const e of [...d.events].sort((a, b) => a.atMs - b.atMs)) {
                    const match = r.serverMatches.find(m => m.requestId === e.requestId && m.step === e.step && m.status === e.status);
                    const explanation = e.outcome === 'no-response' ? 'no response seen (cause unknown)' :
                        e.outcome === 'pending' ? 'still waiting when report opened' : e.outcome || '';
                    const values = ['+' + (e.atMs / 1000).toFixed(2) + 's', e.step, e.asset, e.errorType, e.line ? 'line ' + e.line : '',
                        explanation, e.durationMs === undefined ? '' : e.durationMs + 'ms',
                        e.status ? 'HTTP ' + e.status : '', e.assetVersion ? 'asset version ' + e.assetVersion : '',
                        e.step === 'asset-probe' ? 'one uncached retry: ' + (e.result || 'unknown') : e.result || '',
                        e.step === 'startup-stalled' && e.stage ? 'last startup step: ' + e.stage : '',
                        e.step === 'startup-stalled' && e.pendingAssetCount !== undefined ? e.pendingAssetCount + ' required files not yet confirmed loaded' : '',
                        e.step === 'startup-stalled' && e.pendingAssets?.length ? e.pendingAssets.join(', ') : '',
                        e.batch ? 'batch ' + e.batch : '', ...showSaveEvidence(e),
                        match ? 'verified server response ' + match.requestId : '',
                        match?.reason ? reasonLabels[match.reason] || '' : ''];
                    timeline.appendChild(make('li', values.filter(Boolean).join(' · ')));
                }
                content.appendChild(timeline);
            } else { content.appendChild(make('p', 'Technical details were not shared.')); }
            setStatus('Showing ' + id);
        } catch (e) { if (request === ticket) setStatus(e.message); }
    }
    window.BanBanReportInbox = {
        enable() { document.getElementById('banbanReportsBtn').hidden = false; },
        open() { get().hidden = false; get().querySelector('[data-report-close]').focus(); list(); },
        reload() { before = null; list(); },
        older() { if (before) list(true); },
        close() {
            request++; before = null;
            get().hidden = true;
            get().querySelector('[data-report-list]').replaceChildren();
            get().querySelector('[data-report-detail]').replaceChildren();
            document.getElementById('banbanReportsBtn').focus();
        }
    };
})();
