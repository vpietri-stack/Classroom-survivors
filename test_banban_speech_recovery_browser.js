'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {fixture,profile} = require('./scripts/banban-browser-fixture.cjs');

test('showing the speech status keeps the Home actions under the same fingertip', async t => {
    const {page,url,errors} = await fixture(t);
    await page.setViewportSize({width:360, height:740});
    await page.addInitScript(user => {
        localStorage.setItem('savedUsers', JSON.stringify([user]));
        const query = navigator.permissions?.query?.bind(navigator.permissions);
        if (query) navigator.permissions.query = info => info.name === 'microphone'
            ? Promise.resolve({state:'denied'}) : query(info);
    }, profile('pear'));
    await page.goto(url);
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    const status = page.locator('#home-speech-status');
    await status.waitFor();
    const shift = await status.evaluate(card => {
        const buttons = ['home-study-start','home-game-start','preview-notes-button'].map(id => document.getElementById(id));
        const top = () => buttons.map(b => b.getBoundingClientRect().top);
        card.hidden = true;
        const before = top();
        card.hidden = false;
        return top().map((v,i) => Math.abs(v - before[i]));
    });
    assert.ok(shift.every(px => px <= 1), 'Home moved ' + shift.join(', ') + ' pixels');
    await page.setViewportSize({width:740, height:360});
    await page.locator('#preview-notes-button').focus();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'preview-notes-button');
    await page.keyboard.press('Enter');
    await page.locator('#preview-notes-overlay').waitFor();
    assert.deepEqual(errors, []);
});

async function setup(t, permission) {
    const {page,errors,url} = await fixture(t);
    await page.addInitScript(initial => {
        window.micQueries = 0;
        window.micStarts = 0;
        window.permission = initial;
        window.workers = [];
        Object.defineProperty(navigator, 'permissions', {value:{
            query: async info => {
                if (info.name !== 'microphone') return {state:'denied'};
                micQueries++;
                if (permission === 'hang') return new Promise(() => {});
                if (permission === 'unknown') throw new Error('no such permission query');
                return {state:permission};
            }
        }});
        // Playwright WebKit on Windows has no Web Audio. Supply only the
        // capability flag. A denied request must never construct a context.
        if (initial !== 'unsupported' && !window.AudioContext && !window.webkitAudioContext)
            window.AudioContext = class { constructor() { throw new Error('Unexpected capture'); } };
        Object.defineProperty(navigator, 'mediaDevices', {value:initial === 'unsupported' ? undefined : {
            getUserMedia: async () => { micStarts++; throw new DOMException('blocked', 'NotAllowedError'); }
        }});
        const NativeWorker = window.Worker;
        window.Worker = class {
            constructor(url, options) {
                if (!String(url).includes('speech_adaptive_worker')) return new NativeWorker(url,options);
                this.requests = []; workers.push(this);
            }
            postMessage(request) {
                this.requests.push(request);
                if (request.action === 'load') queueMicrotask(() => this.onmessage({data:{id:request.id,ready:true}}));
            }
            terminate() {}
        };
    },permission);
    await page.goto(url);
    await page.evaluate(() => {
        isTestMode = true;
        window.playTTS = window.synthError = window.playHappySound = window.osc = () => {};
        authActiveUser = {id:'pear',name:'pear',role:'student',analytics:[]};
        selectedClassContent = {book:'PU2',unit:'6',page:'71'};
        finishLogin();
    });
    return {page,errors};
}

test('known denial avoids both models, re-enable is explicit and new accounts recheck', async t => {
    const {page,errors} = await setup(t, 'denied');
    await page.waitForFunction(() => SpeechStatus.microphone === 'denied');
    await page.evaluate(() => { SpeechStatus.start(); SpeechStatus.start(); });
    assert.deepEqual(await page.evaluate(() => [micQueries,workers.length,micStarts,SpeechUI.canOfferPractice()]),[1,0,0,false]);
    await page.locator('#home-speech-status summary').click();
    await page.getByRole('button',{name:'重新开启朗读'}).click();
    await page.waitForFunction(() => SpeechUI.canOfferPractice());
    assert.deepEqual(await page.evaluate(() => [workers[0].requests.find(r => r.action === 'load').deferGrader,micStarts]),[true,0]);
    await page.evaluate(() => {
        SpeechStatus.microphoneResult('denied');
        permission = 'granted';
        authActiveUser = {id:'plum',name:'plum',role:'student',analytics:[]};
        finishLogin();
    });
    await page.waitForFunction(() => SpeechStatus.microphone === 'granted');
    assert.deepEqual(await page.evaluate(() => [SpeechUI.canOfferPractice(),micQueries,micStarts]),[true,2,0]);
    assert.deepEqual(errors,[]);
});

test('unknown permission stays usable, denial leaves Continue and skips subsequent Study and Game prompts', async t => {
    const {page,errors} = await setup(t,'unknown');
    await page.waitForFunction(() => SpeechUI.canOfferPractice());
    assert.deepEqual(await page.evaluate(() => [SpeechStatus.microphone,micStarts]),['unknown',0]);
    await page.evaluate(() => {
        document.getElementById('startScreen').classList.add('hidden');
        document.getElementById('studyModeOverlay').classList.remove('hidden');
        STUDY_STATE.active=true; STUDY_STATE.isTransitioning=false;
        STUDY_STATE.words=['hot','last week','pretty']; STUDY_STATE.sentences=['This is a pen.'];
        srStudyResults=[];
        window.solve = () => { roundCSlots().forEach((tile,i)=>{if(tile.dataset.fixed !== "true") Array.from(document.querySelectorAll("#scramble-bank button")).find(btn=>btn.dataset.char===currentTTSWord[i]).click();}); checkRoundC(); };
        startRoundC(); solve();
    });
    await page.locator('#scramble-bank .speech-rec-btn').click();
    await page.locator('#scramble-bank .speech-practice-continue').waitFor();
    assert.deepEqual(await page.evaluate(() => [SpeechStatus.microphone,micStarts,SpeechUI.canOfferPractice()]),['denied',1,false]);
    await page.locator('#scramble-bank .speech-practice-continue').click();
    await page.waitForFunction(() => STUDY_STATE.currentWordIndex === 1);
    await page.evaluate(() => solve());
    await page.waitForFunction(() => STUDY_STATE.currentWordIndex === 2);
    assert.equal(await page.evaluate(() => srStudyResults.length),2);
    await page.evaluate(() => {
        StudyRuntime.suspend(); SPELLING_WORDS=['ball']; startSpellingGame('ball');
        const game=document.getElementById('spellingGame'), letters=JSON.parse(game.dataset.letters), used=new Set();
        game.dataset.placement=JSON.stringify([...'ball'].map(c=>{
            const i=letters.findIndex((v,i)=>v===c&&!used.has(i)); used.add(i); return i;
        }));
        buildSpellingSlots(); checkSpelling();
    });
    assert.equal(await page.locator('#spelling-speech-gate').count(),0);
    assert.equal(await page.locator('#spelling-result-action').isVisible(),true);
    assert.equal(await page.evaluate(() => micStarts),1);
    assert.deepEqual(errors,[]);
});

test('a hanging permission query is bounded and never opens the microphone', async t => {
    const {page,errors} = await setup(t,'hang');
    await page.waitForFunction(() => SpeechUI.canOfferPractice());
    assert.deepEqual(await page.evaluate(() => [SpeechStatus.microphone,micQueries,micStarts]),['unknown',1,0]);
    assert.deepEqual(errors,[]);
});

test('unsupported recording hardware is separate from a permission denial', async t => {
    const {page,errors} = await setup(t,'unsupported');
    await page.waitForFunction(() => SpeechStatus.state === 'unsupported');
    assert.deepEqual(await page.evaluate(() => [SpeechStatus.microphone,micQueries,workers.length,micStarts,SpeechUI.canOfferPractice()]),
        ['unsupported',0,0,0,false]);
    assert.deepEqual(errors,[]);
});

test('a late dictionary or recording cannot play over the next prompt or after Exit', async t => {
    const {page, errors} = await setup(t, 'denied');
    await page.clock.install();
    await page.evaluate(() => {
        window.played = [];
        window.deliver = {};
        window.Audio = class {
            constructor(url) { this.url = url; }
            addEventListener(name, listener) { if (name === 'playing') this.started = listener; }
            play() {
                if (this.url.includes('dict.youdao.com')) return Promise.reject(new Error('offline'));
                played.push(this.url);
                queueMicrotask(() => this.started());
                return Promise.resolve();
            }
            pause() {}
        };
        AssetCache.getCached = async () => null;
        AssetCache.getBlobUrl = path => new Promise(resolve => { deliver[path] = resolve; });
        currentTTSWord = 'bridge';
        playTTS('PU1');
    });
    await page.waitForFunction(() => deliver['audio_mp3/bridge.mp3'] !== undefined);
    await page.evaluate(() => { currentTTSWord = 'river'; playTTS('PU1'); });
    await page.waitForFunction(() => deliver['audio_mp3/river.mp3'] !== undefined);
    await page.evaluate(() => {
        deliver['audio_mp3/river.mp3']('blob:river');
        deliver['audio_mp3/bridge.mp3']('blob:bridge');
    });
    assert.deepEqual(await page.evaluate(() => played), ['blob:river']);
    await page.evaluate(() => { currentTTSWord = 'tour'; playTTS('PU1'); });
    await page.waitForFunction(() => !!deliver['audio_mp3/tour.mp3']);
    await page.evaluate(() => {
        STUDY_STATE.active = true;
        STUDY_STATE.nonSpellingExercises = NonSpellingFlow.prepareStudy('PU2','6','71');
        finishRoundD();
        deliver['audio_mp3/tour.mp3']('blob:tour');
    });
    assert.deepEqual(await page.evaluate(() => played), ['blob:river']);
    await page.evaluate(() => { currentTTSWord = 'park'; playTTS('PU1'); });
    await page.waitForFunction(() => deliver['audio_mp3/park.mp3'] !== undefined);
    await page.clock.fastForward(10100);
    await page.evaluate(() => {
        deliver['audio_mp3/park.mp3']('blob:park');
        currentTTSWord = 'road';
        playTTS('PU1');
    });
    await page.waitForFunction(() => deliver['audio_mp3/road.mp3'] !== undefined);
    await page.evaluate(() => { exitStudyMode(); deliver['audio_mp3/road.mp3']('blob:road'); });
    const events = await page.evaluate(() => played);
    assert.equal(events.length, 2);
    assert.match(events[1], /gettts\?.*text=park/);
    assert.deepEqual(errors, []);
});

// Some older WebViews return no Promise from play(). A late 'playing' can
// still arrive after timeout, when a different source owns this same word.
test('only one source owns a word even when playback starts after timeout', async t => {
    const {page,errors} = await setup(t,'denied');
    await page.clock.install();
    await page.evaluate(() => {
        window.steps = [];
        window.held = 0;
        SpeechStatus.holdForMedia = () => {
            held++;
            return () => { held--; };
        };
        window.Audio = class {
            constructor(url) { this.url=url; this.paused=true; steps.push(this); }
            addEventListener(name,fn) { if (name==='playing') this.started=fn; }
            play() { this.paused=false; } // legacy return
            pause() { this.paused=true; }
        };
        AssetCache.getCached = async () => null;
        AssetCache.getBlobUrl = async () => 'blob:current';
        currentTTSWord='river';
        playTTS('PU1');
    });
    await page.waitForFunction(()=>steps.length===1);
    await page.clock.fastForward(1100);
    await page.waitForFunction(()=>steps.length===2);
    const result = await page.evaluate(()=>{
        steps[1].started();
        steps[0].paused=false;
        steps[0].started();
        const playing = steps.filter(x=>!x.paused).map(x=>x.url);
        stopPromptAudio();
        return {playing,held,allPaused:steps.every(x=>x.paused)};
    });
    assert.deepEqual(result,{playing:['blob:current'],held:0,allPaused:true});
    assert.deepEqual(errors,[]);
});

test('a missing cache reply cannot mute the next prompt or hold speech after exit', async t=>{
    const {page,errors}=await setup(t,'denied');
    await page.clock.install();
    await page.evaluate(()=>{
        window.starts=[];
        window.held=0;
        SpeechStatus.holdForMedia=()=>{ held++; return ()=>{ held--; }; };
        AssetCache.getCached=()=>new Promise(r=>{window.cached=r;});
        window.Audio=class {
            constructor(url) { this.url=url; }
            addEventListener() {}
            play(){ starts.push(this.url); return new Promise(()=>{}); }
            pause(){}
        };
        currentTTSWord='word';
        playTTS('PU1');
    });
    await page.waitForFunction(()=>!!window.cached);
    await page.clock.fastForward(3100);
    const started=await page.evaluate(()=>[starts.length,held]);
    assert.deepEqual(started,[1,1]);
    await page.evaluate(()=>{stopPromptAudio();cached('blob:late');});
    await page.clock.fastForward(12000);
    assert.deepEqual(await page.evaluate(()=>[starts.length,held]),[1,0]);
    assert.deepEqual(errors,[]);
});

test('a late Act 3 lookup cannot restart an already attempted recording',async t=>{
    const {page,errors}=await setup(t,'denied');
    await page.clock.install();
    await page.evaluate(()=>{
        window.starts=[];
        getAct3SentenceAudioPath=()=> 'local/act3.mp3';
        AssetCache.getBlobUrl=()=>new Promise(r=>{ window.delayedRecording=r; });
        AssetCache.getCached=()=>new Promise(r=>{ window.delayedFallback=r; });
        window.Audio = class {
            constructor(url){this.url=url;}
            addEventListener(name,fn){if(name==='playing')this.started=fn;}
            play(){
                starts.push(this.url);
                if(this.url.includes('local/act3.mp3'))throw new Error('unavailable');
                this.started();
                return Promise.resolve();
            }
            pause(){}
        };
        currentTTSWord='The rain stopped.';
        playTTS('Act3');
    });
    await page.waitForFunction(()=>!!window.delayedRecording);
    await page.clock.fastForward(2600);
    assert.equal(await page.evaluate(()=>typeof window.delayedFallback),'function');
    await page.evaluate(()=>delayedRecording('blob:act3'));
    await page.evaluate(()=>delayedFallback('blob:second'));
    assert.deepEqual(await page.evaluate(()=>starts),['local/act3.mp3','blob:second']);
    assert.deepEqual(errors,[]);
});

test('Gomoku word questions drop scheduled and pending prompts on answer, exit and suspension', async t => {
    const {page, errors, url} = await fixture(t);
    await page.addInitScript(user => {
        localStorage.setItem('savedUsers', JSON.stringify([user]));
        window.AudioContext = class { constructor() { throw new Error('No audio context'); } };
    }, profile('pear'));
    await page.goto(url);
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    for (const q of ['#home-game-start', '[onclick="showGomokuModeSelection()"]',
        '[onclick="showGomokuDifficultySelection()"]', '[onclick="startGameWithDifficulty(\'hard\')"]'])
        await page.locator(q).tap();
    await page.clock.install();
    await page.evaluate(() => {
        window.plays = [];
        window.loads = [];
        window.Audio = class {
            constructor(url) { this.url = url; }
            addEventListener(name, fn) { if (name === 'playing') this.started = fn; }
            play() { plays.push(this.url); queueMicrotask(() => this.started()); return Promise.resolve(); }
            pause() {}
        };
        AssetCache.getCached = () => new Promise(resolve => loads.push(resolve));
        window.ask = () => startMiniGame('wordrec', 'gomoku');
        window.solve = () => [...document.querySelectorAll('#rec-options button')].find(
            btn => btn.dataset.vocabItem === currentTTSWord).click();
        ask();
        solve();
    });
    await page.locator('#rec-result-action button').waitFor();
    await page.clock.fastForward(650);
    const afterFastAnswer = await page.evaluate(() => loads.length);
    for (const end of ['answer', 'suspend', 'exit']) {
        await page.evaluate(() => ask());
        await page.clock.fastForward(650);
        await page.evaluate(end => {
            const reply = loads.pop();
            if (end === 'answer') solve();
            if (end === 'suspend') GameRuntime.suspend();
            if (end === 'exit') exitGomokuGame();
            reply('blob:' + end);
        }, end);
    }
    assert.deepEqual({afterFastAnswer, plays: await page.evaluate(() => plays)}, {afterFastAnswer:0, plays:[]});
    assert.deepEqual(errors, []);
});

test('without Web Audio, Study still plays the HTML prompt and accepts the answer', async t => {
    const {page, errors, url} = await fixture(t);
    await page.addInitScript(user => {
        localStorage.setItem('savedUsers', JSON.stringify([user]));
        window.AudioContext = window.webkitAudioContext = undefined;
    }, profile('pear'));
    await page.goto(url);
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.evaluate(() => {
        window.plays = [];
        AssetCache.getCached = async () => 'blob:html';
        window.Audio = class {
            constructor(url) { this.url = url; }
            addEventListener(name, fn) { if (name === 'playing') this.started = fn; }
            play() { plays.push(this.url); queueMicrotask(() => this.started()); return Promise.resolve(); }
            pause() {}
        };
    });
    await page.locator('#home-study-start').tap();
    await page.waitForFunction(() => plays.length);
    assert.deepEqual(await page.evaluate(() => plays), ['blob:html']);
    const target = await page.evaluate(() => getVocabSurfaceWord(currentTTSWord));
    const buttons = page.locator('#roundA-container button');
    const before = await buttons.count();
    await page.locator('#roundA-container').getByText(target, {exact:true}).tap();
    await page.waitForFunction(n => document.querySelectorAll('#roundA-container button').length < n, before);
    assert.deepEqual(errors, []);
});

test('pausing Article Study cancels a pending PU3 U3 p38 fallback even on the same word', async t => {
    const {page, errors} = await setup(t, 'denied');
    await page.evaluate(() => LessonLoader.article('pu3-u3-p38'));
    await page.evaluate(() => {
        const lesson = Story_pu3_u3_p38_storyStudy;
        currentTTSWord = lesson.words[0][0];
        window.plays = 0;
        HTMLMediaElement.prototype.play = function () {
            plays++;
            return Promise.reject(new Error('unsupported source'));
        };
        AssetCache.getBlobUrl = () => new Promise(resolve => { window.finishLookup = resolve; });
        lesson.playWord();
        lesson.pause();
        finishLookup('blob:delayed');
    });
    assert.equal(await page.evaluate(() => plays), 1);
    assert.deepEqual(errors, []);
});

test('same-word replay owns its recording and cancels device speech on the next question', async t => {
    const {page, errors} = await setup(t, 'denied');
    await page.evaluate(() => {
        window.replies = [];
        window.media = [];
        window.voice = [];
        AssetCache.getCached = () => new Promise(resolve => replies.push(resolve));
        window.Audio = class {
            constructor(url) { this.url = url; }
            addEventListener(name, fn) { if (name === 'playing') this.started = fn; }
            play() { this.started(); media.push(this.url); return Promise.resolve(); }
            pause() { media.push('pause:' + this.url); }
        };
        currentTTSWord = 'river';
        playTTS('PU1');
        playTTS('PU1');
        replies[1]('blob:replay');
        replies[0]('blob:old');
    });
    assert.deepEqual(await page.evaluate(() => media), ['blob:replay']);
    await page.evaluate(() => {
        window.Audio = class { constructor() { throw new Error('missing media decoder'); } };
        Object.defineProperty(window, 'speechSynthesis', {configurable:true, value:{
            speak:u => voice.push(u.text), cancel:() => voice.push('cancel'), getVoices:() => []
        }});
        window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
        AssetCache.getCached = async () => null;
        AssetCache.getBlobUrl = async () => null;
        currentTTSWord = 'IT';
        playTTS('PU3');
    });
    await page.waitForFunction(() => voice.length > 0);
    await page.evaluate(() => { GameRuntime.newQuestion(); GameRuntime.suspend(); });
    assert.deepEqual(await page.evaluate(() => ({media, voice})), {
        media:['blob:replay','pause:blob:replay'], voice:['eye tea','cancel']
    });
    assert.deepEqual(errors, []);
});


test('background recognizer streams preserve verified parts and retry only missing bytes', async t => {
    const {page, url, errors} = await fixture(t);
    await page.goto(url);
    const result = await page.evaluate(async () => {
        const {downloadVerifiedAsset, sha256} = await import('./speech_adaptive_assets.js');
        const data = Uint8Array.from({length:35}, (_, i) => i + 1);
        const offsets = [0, 8, 16, 24, 32];
        const file = {name:'fixture', bytes:data.length, sha256:await sha256(data),
            chunks:await Promise.all(offsets.map(i => sha256(data.slice(i, i + 8))))};
        const calls = [], verified = [], parts = new Map();
        const options = {
            chunkBytes:8, groupSegments:8, priority:'low', concurrency:1,
            routes:[new URL('fixture', location.href).href],
            cache:{match:key => parts.get(key)?.clone(), put:(key, value) => parts.set(key, value)},
            onSegment:(length, reused) => verified.push([length, reused]),
            fetcher:async (url, {headers}) => {
                calls.push(headers.Range);
                const [start, end] = headers.Range.slice(6).split('-').map(Number);
                const bytes = data.slice(start, end + 1);
                if (start === 0) bytes[18] ^= 1;
                return new Response(bytes, {status:206});
            }
        };
        const first = await downloadVerifiedAsset(file, options);
        const warm = await downloadVerifiedAsset(file, options);
        return {calls, verified, same:await sha256(first) === file.sha256 && await sha256(warm) === file.sha256};
    });
    assert.deepEqual(result.calls, ['bytes=0-31','bytes=16-23','bytes=24-31','bytes=32-34']);
    assert.deepEqual(result.verified, [false,true].flatMap(hit => [8,8,8,8,3].map(size => [size, hit])));
    assert.ok(result.same);
    assert.deepEqual(errors, []);
});
