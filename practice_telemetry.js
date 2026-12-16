/* Permanent, low-volume run lifecycle. Completion/target credit remains in the
 * existing session events. All calls fail open for gameplay and contain no ink,
 * audio, answers, form values or console objects. */
(function (w) {
    'use strict';
    var owner = '', emit = null, run = null, tab = '', timer = null, errorCount = 0;
    var boot = uid(), scope = location.pathname.replace(/[^a-z0-9]/gi, '_');
    function uid() { return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10); }
    function clean(s, max) { return String(s == null ? '' : s)
        .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[token]')
        .replace(/((?:password|authToken|authorization|x-auth-token|x-app-key|appKey|token)["']?\s*[:=]\s*["']?)[^\s,"'&}]+/gi, '$1[redacted]')
        .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, '$1').slice(0, max || 600); }
    function key() { return 'csPractice_' + scope + '_' + owner + '_' + tab; }
    function save() {
        clearTimeout(timer); timer = null;
        if (!owner || !tab) return;
        try { if (run) localStorage.setItem(key(), JSON.stringify(run)); else localStorage.removeItem(key()); } catch (_) {}
    }
    function event(phase, detail) {
        if (!owner || !emit) return;
        try { emit({ phase: phase, runId: run && run.id || null, mode: run && run.mode || null,
            game: run && run.game || null, startedAt: run && run.startedAt || null,
            lastActivityAt: run && run.lastActivityAt || null,
            checkpoint: Object.assign({}, run && run.checkpoint || {}), detail: detail || {} }); } catch (_) {}
    }
    function interrupt(reason, inferred) {
        if (reason === 'game_exit') w.BanBanFeedback?.practice?.leaving();
        if (!run) return;
        event('interrupted', { reason: reason, inferred: !!inferred, previousExit: run.exit || null });
        run = null; save();
    }
    function attach(user, callback) {
        try {
            if (!user || !user.id || (user.role && user.role !== 'student')) { detach('account_changed'); return; }
            if (owner === user.id && emit) { emit = callback; return; }
            detach('account_changed'); owner = user.id; emit = callback; errorCount = 0;
            var tabKey = 'csPracticeTab_' + scope;
            try { tab = sessionStorage.getItem(tabKey) || uid(); sessionStorage.setItem(tabKey, tab); } catch (_) { tab = uid(); }
            var old; try { old = JSON.parse(localStorage.getItem(key()) || 'null'); } catch (_) {}
            if (old && old.id && old.boot !== boot && Date.parse(old.startedAt) > Date.now() - 14 * 86400000) {
                run = old; interrupt('returned_to_unfinished_page', true);
            }
        } catch (_) {}
    }
    function detach(reason) { try { interrupt(reason || 'logout', false); save(); } catch (_) {} owner = ''; emit = null; run = null; }
    function start(mode, game) {
        try {
            if (!owner || !emit) return null;
            interrupt('another_run_started', false); errorCount = 0;
            w.BanBanFeedback?.practice?.entry(mode, 'fresh');
            run = { id: 'pr_' + uid(), boot: boot, mode: mode === 'study' ? 'study' : 'game', game: clean(game, 50),
                startedAt: new Date().toISOString(), lastActivityAt: new Date().toISOString(), checkpoint: {} };
            event('start'); save(); return run.id;
        } catch (_) { return null; }
    }
    function complete(game) {
        if (!run || (run.game && game && run.game !== game)) return null;
        var id = run.id; event('complete'); run = null; save(); return id;
    }
    function checkpoint(state) {
        if (!run || !state) return;
        try {
            ['round', 'ex', 'spGate', 'spRec', 'audioPhase'].forEach(function (k) { if (state[k] !== undefined) run.checkpoint[k] = clean(state[k], 50); });
            run.lastActivityAt = new Date().toISOString(); run.exit = null;
            if (!timer) timer = setTimeout(save, 3000);
        } catch (_) {}
    }
    function error(message) { if (!owner || errorCount++ >= 5) return; event('error', { message: clean(message) }); save(); }
    function resume(saved) {
        if (!owner || !emit || !saved || !saved.id) return;
        if (run && run.id !== saved.id) interrupt('another_run_resumed', false);
        run = { id:saved.id, boot:boot, mode:'study', game:'study', startedAt:saved.startedAt || new Date().toISOString(),
            lastActivityAt:new Date().toISOString(), checkpoint:saved.checkpoint || {} };
        errorCount = 0; event('resume'); save();
    }
    w.PracticeTelemetry = { attach: attach, detach: detach, start: start, complete: complete, resume: resume,
        snapshot: function () { return run ? JSON.parse(JSON.stringify(run)) : null; },
        interrupt: interrupt, checkpoint: checkpoint, current: function (game) { return run && (!game || run.game === game) ? run.id : null; } };
    w.addEventListener('error', function (e) { if (e.target === w) error(e.message + '\n' + (e.error && e.error.stack || '')); }, true);
    w.addEventListener('unhandledrejection', function (e) { var r = e.reason; error(r && typeof r.message === 'string' ? r.message : typeof r === 'string' ? r : 'Unhandled promise rejection'); });
    w.addEventListener('webglcontextlost', function () { error('Graphics context lost'); }, true);
    w.addEventListener('pagehide', function (e) { if (run) { run.exit = { at: new Date().toISOString(), persisted: !!e.persisted }; save(); } });
    w.addEventListener('pageshow', function () { if (run) { run.exit = null; save(); } });
})(window);

/* Optional bug report, captured only in this tab. No extra uploads, storage,
 * identifiers from the account, lesson strings, transcripts or input values.
 * Keep the allowlist in sync with shared/bugReportCore.js. */
(function (w) {
    'use strict';
    if (!w.BanBanFeedback) return;
    const activities = ['study', 'uno', 'gomoku', 'vampireSurvivors', 'towerDefense'];
    const games = { Uno:'uno', Gomoku:'gomoku', VS:'vampireSurvivors', TowerDefense:'towerDefense' };
    const rounds = { A:'wordRecognition', C:'wordScramble', D:'handwriting', E:'sentenceScramble', F:'sentenceMatch' };
    const mixed = { 'find-fix':'findAndFix', 'missing-word':'missingWord', 'sentence-match':'sentenceMatch', 'sentence-scramble':'sentenceScramble' };
    const exercises = [...Object.values(rounds), ...Object.values(mixed), 'spelling', 'handwritingAssisted', 'listenRepeat', 'missingLetters'];
    const gameQuestions = { spellingGame:'spelling', wordRecGame:'wordRecognition', grammarGame:'sentenceScramble', sentenceMatchGame:'sentenceMatch' };
    const screens = ['study-resume-dialog','game-resume-dialog','preview-notes-overlay','studyModeOverlay',
        ...Object.keys(gameQuestions), 'gameOverScreen','gomokuGameOverScreen','unoGameOverScreen','tdGameOverScreen',
        'gameSelectionOverlay','step-greeting','startScreen','profileSelectionOverlay','loginOverlay','studentBootStatus'];
    const modelStages = ['idle','loading','preparing','ready','error','unsupported'];
    const oneOf = (choices, value) => choices.includes(value) ? value : undefined;
    const number = value => Number.isInteger(value) && value > 0 && value <= 9999 ? value : undefined;
    const percent = value => Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) : undefined;
    const visible = node => node && !node.hidden && node.getClientRects?.().length > 0;
    const now = () => Math.max(0, Math.round(performance.now()));
    let lastCompleted, lastExit, entry, session, lastHiddenMs, lastReturnMs;
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') lastHiddenMs = now();
        else lastReturnMs = now();
    });
    function source(item) {
        if (!item || typeof item !== 'object') return {};
        // Spaced review may draw from earlier pages. Never substitute the
        // currently assigned page or a key containing text for a missing ID.
        const book = oneOf(['PU1','PU2','PU3','Think0','Think1','Think2','Phonics1','Act3'], item.book);
        const unit = /^\d{1,2}$/.test(item.unit) ? Number(item.unit) : undefined;
        const page = /^\d{1,3}$/.test(item.page) ? Number(item.page) : undefined;
        const id = typeof item.id === 'string' && /^[FM]\d{1,3}$/.test(item.id) ? item.id : undefined;
        return { book, unit, page, id };
    }
    function current(mode) {
        // Completion callbacks already know the mode. Avoid forcing layout
        // after an answer just to find which screen is being animated.
        const screen = mode === 'study' ? 'studyModeOverlay' : mode === 'game' ?
            Object.keys(gameQuestions).find(id => document.getElementById(id)?.classList.contains('hidden') === false) :
            screens.find(id => visible(document.getElementById(id)));
        if (screen === 'studyModeOverlay' && typeof STUDY_STATE !== 'undefined') {
            const s = STUDY_STATE;
            if (s.srFinalized) return { screen:'study-complete', activity:'study' };
            const item = s._mixedActive && s.nonSpellingExercises?.[s.currentNonSpellingIndex];
            const round = /^Round ([A-F][1-3]?)\b/.exec(document.getElementById('study-title')?.textContent)?.[1];
            const special = s.act3 && ({ A:'listenRepeat', C:'missingLetters', F:'wordRecognition' })[s.round];
            const exercise = mixed[item?.type] || special || rounds[s.round];
            const index = item ? s.currentNonSpellingIndex : s.round === 'E' ? s.currentSentenceIndex :
                s.round === 'A' && !s.act3 && !s.phonics ? s.words?.length - s.remainingWordsRoundA?.length :
                s.round !== 'F' ? s.currentWordIndex : undefined;
            return { screen, activity:w.Act3Game?.active() ? 'game' : 'study', round,
                exercise:oneOf(exercises, exercise), position:number(index + 1), ...source(item) };
        }
        const game = typeof activeGameMode !== 'undefined' && oneOf(activities, games[activeGameMode]);
        if (gameQuestions[screen] || (!screen && game)) {
            const item = screen === 'grammarGame' && w.NonSpellingFlow?.gameItem?.();
            return { screen:screen || 'game', activity:game || 'game',
                exercise:oneOf(exercises, mixed[item?.type] || gameQuestions[screen]),
                position:screen ? number(w.GameRuntime?.questionId?.()) : undefined, ...source(item) };
        }
        return { screen:screen || 'unknown' };
    }
    function completion(e) {
        if (e?.type === 'session' && e.ownerId === w.authActiveUser?.id && activities.includes(e.sessionType)) {
            session = { eventId:e.eventId, activity:e.sessionType };
        }
    }
    w.BanBanFeedback.practice = {
        reset(queue) {
            lastCompleted = lastExit = entry = session = lastHiddenMs = lastReturnMs = undefined;
            if (Array.isArray(queue)) queue.forEach(completion);
        },
        completion,
        entry(mode, result) { entry = { mode, result, atMs:now() }; },
        leaving() {
            try {
                const point = current();
                if (point.activity && point.screen !== 'study-complete') lastExit = { ...point, atMs:now() };
            } catch {}
        },
        exercise(type, mode, item) {
            if (!exercises.includes(type)) return;
            try {
                const point = current(mode);
                lastCompleted = { ...point, activity:point.activity || oneOf(['study','game'], mode),
                    exercise:type, ...(item && typeof item === 'object' && item.id ? source(item) : {}), atMs:now() };
            } catch {}
        },
        snapshot() {
            const status = w.SpeechStatus, models = w.AdaptiveSpeech?.preparation?.();
            const recorder = [...document.querySelectorAll('.speech-rec-btn')].find(visible)?.dataset.speechState;
            const queued = (w.analyticsQueue || []).filter(e => e?.type === 'session' && e.ownerId === w.authActiveUser?.id);
            const confirmed = session && w.sessionSaveConfirmed?.(session.eventId);
            const completionState = session && (confirmed ? 'confirmed' :
                queued.some(e => e.eventId === session.eventId) ? 'queued' : 'unconfirmed');
            return { atMs:now(), current:current(), lastCompleted, lastExit, entry,
                foreground:document.visibilityState === 'visible', lastHiddenMs, lastReturnMs,
                microphone:oneOf(['unknown','prompt','granted','denied','opened','unsupported'], status?.microphone),
                recorder:oneOf(['starting','recording','busy','idle'], recorder),
                recognizer:oneOf(modelStages, status?.state === 'unsupported' ? status.state : models?.recognizerState || status?.state),
                recognizerPct:percent(models?.recognizerPct ?? status?.pct),
                grader:oneOf(modelStages, models?.graderState), graderPct:percent(models?.graderPct),
                queuedSessions:queued.length, completion:completionState, completionActivity:session?.activity };
        }
    };
})(window);
