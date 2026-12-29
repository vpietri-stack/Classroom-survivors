// Functional Study progress, separate from diagnostics. Gameplay never awaits a save.
(function (w) {
    'use strict';
    const core = w.StudyResumeCore;
    let owner = '', active = false, restoring = false, offer = null, snapshot = null, version = 0;
    let action = null, supersedes = null, busy = false, blocked = false, generation = 0, timer = null;
    let afterOffer = null, lookup = null;
    let known = [], lastSaved = 0, dialog = null, menuContent = null, observed = false, choice = 0, handshake = false, brandNew = false, finalAt = 0, finalState = '';
    const writer = uid(), scope = location.pathname.replace(/index\.html$/i, '').replace(/\/+$/, '').replace(/[^a-z0-9]/gi, '_');
    function uid() { return Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,10); }
    function enabled() { return !!core && typeof STUDY_RESUME_ENABLED !== 'undefined' && STUDY_RESUME_ENABLED
        && !(typeof isTestMode !== 'undefined' && isTestMode); }
    function user() { return typeof authActiveUser === 'undefined' ? null : authActiveUser; }
    function own() { return enabled() && user() && user().id === owner && !['teacher','admin','BM'].includes(user().role); }
    function key() { return 'csStudyResume_v1_' + scope + '_' + owner; }
    function read() { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch (_) { return null; } }
    function write(value) { try { localStorage.setItem(key(), JSON.stringify(value)); return true; } catch (_) { return false; } }
    function remember(id) { if (core.id(id)) known = Array.from(new Set(known.concat(id))).slice(-40); }
    function menu() {
        const button = document.getElementById('study-resume-button');
        if (button) button.classList.toggle('hidden', !own() || !offer);
    }
    function restoreMenuContent() {
        const u = user();
        if (u && u.book && u.unit !== undefined && u.page !== undefined)
            selectedClassContent = { ...(menuContent || {}), book: u.book, unit: u.unit, page: u.page };
        else if (menuContent) selectedClassContent = JSON.parse(JSON.stringify(menuContent));
    }
    async function request(body) {
        if (!own()) throw Error('Account changed');
        const ctrl = new AbortController(), deadline = setTimeout(() => ctrl.abort(), 4000);
        try {
            const r = await apiFetch(API_BASE_URL + '/studyResume', { method: body ? 'POST' : 'GET', cache: 'no-store',
                signal: ctrl.signal, keepalive: !!body, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
            const data = await r.json().catch(() => ({}));
            return { status: r.status, ok: r.ok, data };
        } finally { clearTimeout(deadline); }
    }
    function schedule(ms) { clearTimeout(timer); if (own() && action && !blocked) timer = setTimeout(() => { timer = null; flush(); }, ms == null ? 5000 : ms); }
    async function flush() {
        if (!own() || busy || blocked || !action || !snapshot) return;
        const ticket=generation, initialRun=snapshot.runId;
        busy=true;lastSaved=Date.now();
        try {
            if(handshake && ['begin','claim'].includes(action)) {
                const r=await request();
                if(ticket!==generation||!own()||snapshot.runId!==initialRun)return;
                if(!r.ok||!r.data.enabled)throw Error('Backup unavailable');
                version=r.data.version||0;
                if(action==='complete')supersedes=r.data.runId||supersedes;
                if(action!=='complete') {
                    if(brandNew&&r.data.completed){remember(r.data.completed.runId);snapshot.knownCompletions=known.slice();}
                    if(!core.pending(snapshot,r.data.completed)||r.data.closedRunId===snapshot.runId) {
                        w.PracticeSaveStatus?.end('study');
                        active=false;offer=null;action=null;StudyRuntime.suspend();
                        document.getElementById('startScreen').classList.remove('hidden');restoreMenuContent();menu();return;
                    }
                    action=r.data.runId===snapshot.runId?'claim':'begin';supersedes=r.data.runId||null;
                }
                handshake=false;
            }
            if(!action||!snapshot)return;
            const sentAction=action,sent=JSON.parse(JSON.stringify(snapshot));
            const body={action:sentAction,runId:sent.runId,baseVersion:version,supersedesRunId:supersedes,
                ...(sentAction==='complete'?{}:{snapshot:sent})};
            const r=await request(body);
            if(ticket!==generation||!own())return;
            if(r.status===409) {
                if(snapshot.runId!==sent.runId)return;
                blocked=true;
                if(active&&typeof showStudyNotice==='function')showStudyNotice('这次学习已在其他页面更新。本页进度仍保留在这台设备上。');
                return;
            }
            if(r.status===410) {
                if(snapshot.runId!==sent.runId)return;
                if(active&&w.StudyRuntime)StudyRuntime.suspend();active=false;offer=null;action=null;
                document.getElementById('startScreen').classList.remove('hidden');restoreMenuContent();
                w.PracticeSaveStatus?.end('study');
                write({status:'completed',runId:sent.runId,known});menu();return;
            }
            if(!r.ok||r.data.enabled===false)throw Error('Backup unavailable');
            version=r.data.version||version;
            if(snapshot.runId===sent.runId&&action===sentAction)action=snapshot.seq>sent.seq?'checkpoint':null;
            const saved=read();if(saved&&saved.runId===sent.runId){saved.version=version;saved.known=known.slice();if(saved.snapshot)saved.snapshot.knownCompletions=known.slice();write(saved);}
        }catch(_){if(ticket===generation)schedule(30000);}
        finally{busy=false;if(own()&&action&&!blocked&&!timer)schedule(active?undefined:0);}
    }
    function storeCheckpoint() {
        const stored = write({status:'active',runId:snapshot.runId,snapshot,version,known});
        w.PracticeSaveStatus?.checkpoint('study',snapshot,stored,retryCheckpoint);
    }
    function retryCheckpoint(run) {
        if (!own() || snapshot?.runId !== run || !active && !offer) return;
        // A paused page can outlive a later save by the same account.
        // Retry is not permission to replace that tab's work or a completion.
        const saved = read();
        if (saved?.runId === run && (saved.status === 'completed' || saved.snapshot?.seq > snapshot.seq)) return;
        if (saved?.runId && saved.runId !== run && saved.runId !== supersedes &&
            (!saved.snapshot?.createdAt || saved.snapshot.createdAt >= snapshot.createdAt)) return;
        if (active) capture();
        else storeCheckpoint();
        if (action && !blocked) schedule(0);
    }
    function capture() {
        if (!own() || !active || restoring || !w.StudyRuntime || !STUDY_STATE.active || STUDY_STATE.srFinalized) return;
        try {
            const next = { ...StudyRuntime.capture(), schema: 1, owner, runId: snapshot.runId, writerId: writer,
                seq: snapshot.seq + 1, createdAt: snapshot.createdAt, updatedAt: Date.now(), knownCompletions: known.slice() };
            if (!core.validate(next, owner)) return;
            const previousPosition = snapshot.state && snapshot.state.round + ':' + snapshot.state.currentWordIndex + ':' + snapshot.state.currentNonSpellingIndex;
            const position = next.state.round + ':' + next.state.currentWordIndex + ':' + next.state.currentNonSpellingIndex;
            snapshot = next; offer = next;
            storeCheckpoint();
            if (!action) action = 'checkpoint';
            // Frequent input saves are local; remote writes are coalesced, at most once/5s.
            if (!busy && !timer) schedule(position !== previousPosition ? 200 : Math.max(200, 5000 - (Date.now() - lastSaved)));
            menu();
        } catch (_) { /* optional persistence must not interrupt an exercise */ }
    }
    function begin() {
        if (!own()) return;
        w.PracticeSaveStatus?.end('study');
        choice++;closePrompt();handshake=true;brandNew=true;
        supersedes = offer && offer.runId || null;
        const runId = w.PracticeTelemetry && PracticeTelemetry.current() || 'study_' + uid();
        snapshot = { runId, createdAt: Date.now(), seq: 0 };
        active = true; blocked = false; restoring = false; action = 'begin';
        capture(); schedule(0);
    }
    function pause() { if (active) capture(); active = false; menu(); schedule(0); }
    function decorate(event) {
        if (!own() || !snapshot || !active || event.mode !== 'study' && event.sessionType !== 'study') return;
        if (event.type === 'session') {
            event.eventId = 'se_study_' + snapshot.runId;
            event.data = { ...event.data, studyRunId: snapshot.runId, studyContent: event.data.studyContent || snapshot.content };
        } else if (event.type === 'exercise' && !/^speech_/.test(event.exerciseType)) {
            const s = STUDY_STATE;
            const identity = JSON.stringify([s.round,s.currentWordIndex,s.currentSentenceIndex,s.currentNonSpellingIndex,s.subRound,event.exerciseType,event.itemDetails]);
            let hash = 2166136261; for (let i=0;i<identity.length;i++) hash = Math.imul(hash ^ identity.charCodeAt(i),16777619);
            event.eventId = 'ex_study_' + snapshot.runId + '_' + (hash >>> 0).toString(36);
        }
    }
    function complete(event) {
        if (!own() || !snapshot || event.sessionType !== 'study' || !active) return;
        w.PracticeSaveStatus?.end('study');
        remember(snapshot.runId); active = false; offer = null; action = 'complete';
        write({ status:'completed', runId:snapshot.runId, known:known.slice(), version });
        closePrompt(); restoreMenuContent(); menu(); schedule(0);
    }
    function closePrompt() {
        w.LessonLoader?.cancelResume('study');
        if (dialog) dialog.remove();
        dialog = null;
    }
    function finishOffer(resumed) {
        const next = afterOffer; afterOffer = null;
        if (next && own()) next(resumed);
    }
    function prompt(normal) {
        if (!own() || !offer || active) return;
        afterOffer = normal || null;
        closePrompt(); if (w.PreviewNotes) PreviewNotes.close();
        dialog = document.createElement('section'); dialog.id = 'study-resume-dialog'; dialog.className = 'study-resume-dialog';
        dialog.setAttribute('role','dialog'); dialog.setAttribute('aria-modal','true'); dialog.setAttribute('aria-labelledby','study-resume-question');
        const card=document.createElement('div'), heading=document.createElement('h2'), text=document.createElement('p'), buttons=document.createElement('div');
        card.className='study-resume-card'; heading.id='study-resume-question'; heading.textContent='继续上次学习？';
        text.textContent='看起来你上次的学习还没有完成，要继续吗？';
        const yes=document.createElement('button'),no=document.createElement('button');yes.type=no.type='button';
        yes.id='study-resume-yes';no.id='study-resume-no';yes.textContent='是，继续学习';no.textContent='否，返回主菜单';
        yes.className='game-btn bg-green-600';no.className='game-btn bg-gray-500';
        yes.onclick=()=>resume();no.onclick=()=>{w.BanBanFeedback?.practice?.entry('study', 'cancelled');choice++;closePrompt();menu();document.getElementById('study-resume-button')?.focus();finishOffer(false);};
        buttons.append(yes,no);card.append(heading,text,buttons);dialog.append(card);document.body.append(dialog);yes.focus();
        dialog.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();no.click();}if(e.key==='Tab'){e.preventDefault();(document.activeElement===yes?no:yes).focus();}};
    }
    async function resume() {
        if (!own() || !offer || active) return false;
        const ticket=generation, attempt=++choice, button=document.getElementById('study-resume-yes'); if(button){button.disabled=true;button.textContent='正在恢复学习…';}
        w.BanBanFeedback?.practice?.entry('study', 'requested');
        let chosen=offer, remoteKnown=false, remoteRun=null;
        try {
            const r=await request();
            if(ticket!==generation||attempt!==choice||!own())return false;
            if(r.ok&&r.data.enabled){
                version=r.data.version||0;remoteKnown=true;remoteRun=r.data.runId||r.data.snapshot&&r.data.snapshot.runId||null;
                if(!core.pending(chosen,r.data.completed)||r.data.closedRunId===chosen.runId) { w.BanBanFeedback?.practice?.entry('study', 'unavailable'); remember(r.data.completed&&r.data.completed.runId);offer=null;closePrompt();menu();finishOffer(false);return false; }
                const remote=r.data.snapshot;
                if(remote&&remote.runId===chosen.runId&&remote.seq>chosen.seq)chosen=remote;
                else if(remote&&remote.runId!==chosen.runId&&remote.createdAt>chosen.createdAt)chosen=remote;
            }
        }catch(_){/* local recovery remains available offline */}
        if(ticket!==generation||attempt!==choice||!own())return false;
        if (w.LessonLoader) {
            const books = [chosen.content?.book, chosen.state.previewNote?.book].filter(Boolean);
            try {
                await Promise.all([w.LessonLoader.ensure(user(), books, 'study'),
                    w.LessonLoader.article(chosen.state.previewNote?.id)]);
            } catch (_) {
                if (ticket === generation && attempt === choice && own()) {
                    if (button) { button.disabled = false; button.textContent = '继续上次学习'; }
                    if (typeof showStudyNotice === 'function') showStudyNotice('课程加载失败，请重新加载后再试。');
                }
                return false;
            }
            if (ticket !== generation || attempt !== choice || !own()) return false;
        }
        if(chosen.state.round==='D'){
            if(w.HWRecognition)HWRecognition.load();
            if(typeof hwEnsureFont==='function')await hwEnsureFont();
            if(ticket!==generation||attempt!==choice||!own())return false;
        }
        closePrompt(); snapshot=JSON.parse(JSON.stringify(chosen)); snapshot.writerId=writer; snapshot.seq++;
        known=Array.from(new Set(known.concat(snapshot.knownCompletions||[]))).slice(-40);
        active=true;restoring=true;blocked=false;brandNew=false;action=remoteKnown&&remoteRun!==snapshot.runId?'begin':'claim';supersedes=remoteRun;handshake=!remoteKnown;
        try { StudyRuntime.restore(snapshot); } catch (_) {
            w.BanBanFeedback?.practice?.entry('study', 'failed');
            StudyRuntime.suspend();active=false;offer=chosen;restoreMenuContent();document.getElementById('startScreen').classList.remove('hidden');
            if(typeof showStudyNotice==='function')showStudyNotice('这次的进度暂时无法恢复，可以返回主菜单再试。');menu();finishOffer(false);return false;
        } finally { restoring=false; }
        w.BanBanFeedback?.practice?.entry('study', 'restored');
        capture();schedule(0);menu();finishOffer(true);return true;
    }
    function finalSave() {
        if(!own()||!snapshot||!action||blocked||handshake)return;
        try {
            const state=snapshot.runId+JSON.stringify([snapshot.state,snapshot.ui,snapshot.handwriting,snapshot.speech,snapshot.srResults]);
            if(state===finalState&&Date.now()-finalAt<500)return;
            finalState=state;finalAt=Date.now();
            const token=typeof getSessionToken==='function'?getSessionToken():null;if(!token)return;
            const body={action,runId:snapshot.runId,baseVersion:version,supersedesRunId:supersedes,
                ...(action==='complete'?{}:{snapshot})};
            // A final newer revision can overtake an in-flight older save safely.
            // This is best effort; a process kill may run no exit handler at all.
            w.fetch(API_BASE_URL+'/studyResume',{method:'POST',cache:'no-store',keepalive:true,
                headers:{'Content-Type':'application/json','X-Auth-Token':token},body:JSON.stringify(body)}).catch(()=>{});
        }catch(_){}
    }
    function observe() {
        if(observed)return;observed=true;
        const defer=e=>{if(active && !e?.target?.closest?.('[data-practice-save]'))Promise.resolve().then(capture);};
        ['click','keydown','input','pointerup','pointercancel'].forEach(name=>document.addEventListener(name,defer,true));
        let inkTimer=null;
        document.addEventListener('pointermove',e=>{if(active&&e.target.matches('.hw-trace-canvas')&&(e.buttons||e.pressure)&&!inkTimer)inkTimer=setTimeout(()=>{inkTimer=null;capture();},80);},true);
        const area=document.getElementById('study-game-area');
        if(area)new MutationObserver(defer).observe(area,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','disabled','hidden']});
        setInterval(()=>{if(active&&document.visibilityState!=='hidden')capture();},5000);
        document.addEventListener('visibilitychange',()=>{capture();if(document.visibilityState==='hidden'){finalSave();flush();}});
        w.addEventListener('pagehide',()=>{capture();finalSave();flush();});w.addEventListener('online',()=>schedule(0));
    }
    async function loadOffer(normal) {
        const u=user();
        if(!enabled()||!u||['teacher','BM','admin'].includes(u.role)){normal();return;}
        if(owner===u.id&&active)return;
        generation++;choice++;closePrompt();afterOffer=null;owner=u.id;active=false;handshake=false;offer=null;action=null;blocked=false;clearTimeout(timer);timer=null;
        menuContent=JSON.parse(JSON.stringify(typeof selectedClassContent!=='undefined'&&selectedClassContent||{}));
        observe();
        const ticket=generation, local=read();known=local&&local.known||[];version=local&&local.version||0;
        remember(u.studyRecoveryCompletion&&u.studyRecoveryCompletion.runId);
        (u.analytics||[]).concat(typeof analyticsQueue!=='undefined'?analyticsQueue:[])
            .filter(e=>e.type==='session'&&e.sessionType==='study'&&(!e.ownerId||e.ownerId===owner)).slice(-40)
            .forEach(e=>remember(e.data&&e.data.studyRunId||e.eventId));
        const eligible = (saved) => saved && (saved.state.parks || !hasRetiredArticleVocab(saved.state.words || [], saved.content)) ? saved : null;
        let candidate=local&&local.status==='active'&&eligible(core.validate(local.snapshot,owner));
        if(candidate&&!core.pending(candidate,u.studyRecoveryCompletion))candidate=null;
        try {
            const r=await request();
            if(ticket!==generation||!own())return;
            if(r.ok&&r.data.enabled){
                version=r.data.version||0;
                const marker=r.data.completed;remember(marker&&marker.runId);
                if(candidate&&(!core.pending(candidate,marker)||r.data.closedRunId===candidate.runId))candidate=null;
                let remote=eligible(core.validate(r.data.snapshot,owner));
                if(remote&&local&&local.status==='completed'&&!core.pending(remote,{runId:local.runId}))remote=null;
                if(remote&&(!candidate||remote.createdAt>candidate.createdAt||remote.runId===candidate.runId&&remote.seq>candidate.seq))candidate=remote;
            }
        }catch(_){/* server downtime must not prevent login or local continuation */}
        if(ticket!==generation||!own()||active)return;
        offer=candidate;observe();menu();
        normal(false);
    }

    function onLogin(...args) {
        const p = loadOffer(...args); lookup = p;
        p.finally(() => { if (lookup === p) lookup = null; }); return p;
    }
    // Recovery is a choice at the point the child asks to START NEW, never at login.
    async function requestNew(start, anchor) {
        const student = user(), token = generation;
        if (lookup) { try { await lookup; } catch (_) {} }
        if (user() !== student || token !== generation) return false;
        if (!own() || !offer || active) return start();
        w.GameRecovery?.dismissChoice?.();
        closePrompt(); afterOffer = null;
        const origin = anchor || document.getElementById('home-study-start');
        if (!origin || !origin.isConnected) return false;
        const panel = document.createElement('section'); dialog = panel;
        panel.id = 'study-resume-dialog'; panel.className = 'quiet-recovery-inline';
        panel.setAttribute('role','region'); panel.setAttribute('aria-labelledby','study-resume-question');
        const question = document.createElement('p');
        question.id = 'study-resume-question';
        question.textContent = '\u4f60\u8fd8\u6709\u4e00\u6b21\u5b66\u4e60\u6ca1\u6709\u5b8c\u6210\u3002\u8981\u7ee7\u7eed\u4e0a\u6b21\u7684\u5b66\u4e60\uff0c\u8fd8\u662f\u5f00\u59cb\u65b0\u7684\u4e00\u6b21\uff1f';
        const button = (id,label,cls,run) => { const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.className=cls;b.onclick=run;return b; };
        const yes=button('study-resume-yes','\u7ee7\u7eed\u4e0a\u6b21\u5b66\u4e60','game-btn bg-green-600',()=>{w.PreviewNotes?.close();resume();});
        const fresh=button('study-resume-new','\u5f00\u59cb\u65b0\u7684\u5b66\u4e60','game-btn bg-blue-600',()=>{choice++;closePrompt();start();});
        const cancel=button('study-resume-no','\u53d6\u6d88','quiet-recovery-cancel',()=>{w.BanBanFeedback?.practice?.entry('study', 'cancelled');choice++;closePrompt();origin.focus?.();});
        panel.append(question,yes,fresh,cancel); origin.insertAdjacentElement('afterend',panel); yes.focus();
        panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel.click();}};
        return false;
    }
    function dismissChoice() { if (dialog) { choice++;closePrompt();afterOffer=null; } }
    function detach() {
        if(active)capture();active=false;generation++;choice++;closePrompt();clearTimeout(timer);timer=null;
        w.PracticeSaveStatus?.end('study');
        if(w.StudyRuntime&&typeof STUDY_STATE!=='undefined'&&STUDY_STATE.active)StudyRuntime.suspend();
        afterOffer=null;owner='';offer=null;snapshot=null;action=null;menu();
    }
    function hasPendingFor(student) {
        if (!student) return false;
        if (owner === student.id && (active || offer)) return true;
        try {
            const stored = JSON.parse(localStorage.getItem('csStudyResume_v1_' + scope + '_' + student.id) || 'null');
            return stored?.status === 'active' && !!(stored.snapshot?.state?.phonics || stored.snapshot?.state?.pictureBook);
        } catch (_) { return false; }
    }
    w.StudyRecovery={onLogin,requestNew,dismissChoice,begin,capture,pause,complete,decorate,resume,detach,restoreMenuContent,hasPendingFor,
        runId:()=>snapshot&&snapshot.runId||null,active:()=>active,flush,enabled};
})(window);
