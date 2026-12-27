// Functional progress notices must also work with optional diagnostics off.
// A saved checkpoint is a way back into practice. Only a receipt confirms credit.
(function (w) {
    'use strict';
    const gameBanners = { gomoku:'gomoku-target-banner', uno:'uno-target-banner', vampireSurvivors:'vs-target-banner' };
    const results = new Map();
    const views = new Map();
    const warnings = new Map();
    const danger = '这台设备暂时无法保存进度。请先不要关闭页面，联网后重试。';
    const local = '已保存在这台设备上，尚未确认同步。';

    function hide(key) {
        const node = views.get(key);
        if (node) {
            const screen = node.closest('.overlay');
            node.remove();
            views.delete(key);
            if (screen && !screen.querySelector('[data-practice-save]')) screen.classList.remove('has-practice-save');
        }
    }
    function show(key, anchor, state, message, retry, prepend = false) {
        if (!anchor) return;
        let node = views.get(key);
        if (!node || !node.isConnected || node.parentElement !== (prepend ? anchor : anchor.parentElement)) {
            hide(key);
            node = document.createElement('div');
            node.dataset.practiceSave = key;
            node.lang = 'zh-CN';
            const label = document.createElement('span');
            label.setAttribute('role','status');
            label.setAttribute('aria-atomic','true');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = '重试保存';
            node.append(label, button);
            if (prepend) anchor.prepend(node);
            else anchor.after(node);
            views.set(key, node);
            node.closest('.overlay')?.classList.add('has-practice-save');
        }
        const label = node.firstElementChild, button = node.lastElementChild;
        if (node.dataset.state !== state) node.dataset.state = state;
        if (label.textContent !== message) label.textContent = message;
        button.hidden = !retry;
        if (!retry) { button.onclick = null; return; }
        const owner = authActiveUser;
        button.onclick = async () => {
            if (owner !== authActiveUser || !node.isConnected || button.disabled) return;
            button.disabled = true;
            button.textContent = '正在保存…';
            try { await retry(); }
            catch (_) { /* keep the current warning and the same retry */ }
            finally { button.disabled = false; button.textContent = '重试保存'; }
        };
    }

    function end(kind) {
        hide(kind);
        hide(kind + '-home');
        warnings.delete(kind);
    }

    // Healthy checkpoints never add controls or move the current question.
    // After a failed write, one live region follows that run until recovery.
    function checkpoint(kind, snapshot, stored, retry) {
        if (!snapshot || snapshot.owner !== authActiveUser?.id) return;
        if (stored) {
            if (warnings.get(kind) === snapshot.runId) {
                for (const key of [kind,kind+'-home']) {
                    const node = views.get(key);
                    if (!node) continue;
                    node.dataset.state = 'local';
                    node.firstElementChild.textContent = '进度已保存在这台设备上。';
                    node.lastElementChild.hidden = true;
                    node.lastElementChild.onclick = null;
                }
                warnings.delete(kind);
            }
            return;
        }
        const run = snapshot.runId;
        const location = kind === 'study' ? 'study-instruction' : snapshot.game === 'uno' ? 'unoScreen' : 'gomokuScreen';
        const tryAgain = () => {
            if (warnings.get(kind) === run) return retry(run);
        };
        warnings.set(kind,run);
        show(kind,document.getElementById(location),'volatile',danger,tryAgain,kind==='game');
        show(kind+'-home',document.getElementById('home-speech-status'),'volatile',
            (kind==='study'?'学习进度':'游戏进度')+'尚未在设备上保存。先不要关闭页面。',tryAgain);
    }

    function localCopy(id) {
        try {
            if (!id || !authActiveUser?.id) return false;
            const found = loadPersistedAnalyticsQueue().some(e => e?.type === 'session' &&
                e.eventId === id && (!e.ownerId || e.ownerId === authActiveUser.id));
            if (!found) return false;
            if (!srPendingState || srPendingSeq <= confirmedSrSeq) return true;
            // A small session backup alone cannot recover the review answers.
            const raw = localStorage.getItem(scopedKey(PERSISTED_SR_KEY));
            if (!raw) return false;
            const saved = JSON.parse(raw);
            if (srPendingIsDelta && srPendingDelta) {
                return saved?.__srDelta === true && saved.seq === srPendingSeq &&
                    JSON.stringify(saved.delta) === JSON.stringify(srPendingDelta);
            }
            return storedPendingSrSeq(scopedKey(PERSISTED_SR_KEY), scopedKey(PERSISTED_SR_SEQ_KEY)) === srPendingSeq &&
                raw === JSON.stringify(srPendingState);
        } catch (_) { return false; }
    }

    async function retrySession(id) {
        const owner = authActiveUser;
        const event = analyticsQueue.find(e => e?.type === 'session' && e.eventId === id && e.ownerId === owner?.id);
        if (!owner || !event || sessionSaveConfirmed(id)) return;
        if (!localCopy(id)) {
            updateRecoverySessions(event);
            if (srPendingState && srPendingSeq > confirmedSrSeq) persistPendingSR();
        }
        if (_offlineFallback) await retryOfflineLogin();
        if (authActiveUser !== owner) return;
        if (!_offlineFallback) await flushAnalytics({foreground:true});
        if (authActiveUser === owner) refresh();
    }

    function refresh(event) {
        if (!authActiveUser?.id || isTestMode) return;
        if (event && Object.prototype.hasOwnProperty.call(gameBanners,event.sessionType)) results.set(event.sessionType,event.eventId);
        const pending = analyticsQueue.filter(e => e?.type === 'session' && e.ownerId === authActiveUser.id && e.eventId);
        const latest = pending[pending.length-1];
        if (latest) {
            const saved = localCopy(latest.eventId);
            show('home',document.getElementById('home-speech-status'),saved?'local':'volatile',
                saved?'最近一次练习'+local:'练习记录尚未保存。请先不要关闭页面。',()=>retrySession(latest.eventId));
        } else hide('home');
        for (const [type,id] of results) {
            const confirmed = sessionSaveConfirmed(id);
            const stored = !confirmed && localCopy(id);
            show(type,document.getElementById(gameBanners[type]),confirmed?'confirmed':stored?'local':'volatile',
                confirmed?'本次游戏记录已保存':stored?local:danger,confirmed?null:()=>retrySession(id));
        }
    }

    function reset() {
        for (const key of views.keys()) hide(key);
        results.clear(); warnings.clear();
    }
    // A missing DOM surface must never interrupt the save or its receipt.
    function present(fn) {
        return (...args) => {
            try { fn(...args); }
            catch (_) { console.warn('Practice status unavailable'); }
        };
    }
    w.PracticeSaveStatus = { checkpoint:present(checkpoint), end:present(end),
        localCopy, refresh:present(refresh), retrySession, reset:present(reset) };
})(window);
