'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {fixture} = require('./scripts/banban-browser-fixture.cjs');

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
        window.solve = () => { roundCSlots().forEach((tile,i)=>tile.innerText=currentTTSWord[i]); checkRoundC(); };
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
