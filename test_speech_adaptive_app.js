// Real preview entry/rounds/recovery/UI with controlled microphone and worker.
// Recognition decisions are fixtures; native inference is verified separately.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright-core');
const root = __dirname;
let checks = 0;
function ok(value, message) { assert.ok(value, message); checks++; console.log('PASS ' + message); }
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname).replace(/^\/Classroom-survivors-preview/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, bytes) => { if (err) { res.writeHead(404); return res.end(); }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' })[path.extname(file)] || 'application/octet-stream'); res.end(bytes); });
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const errors = [], uploads = [];
    await context.route('**/*', route => {
      const r = route.request(), url = r.url();
      if (url.includes('/api/') && !url.includes('/api/src/')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: false, addedEventIds: [], duplicateEventIds: [] }), headers: { 'Access-Control-Allow-Origin': '*' } });
      if (r.method() !== 'GET') uploads.push(url);
      if (url.startsWith(base) && !url.includes('/models/') && !url.includes('/lib/wasm/')) return route.continue();
      return route.abort();
    });
    await context.addInitScript(() => {
      window.__workers = []; window.__hidden = false;
      Object.defineProperty(document, 'hidden', { get: () => window.__hidden });
      window.__visibility = value => { window.__hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
      const Native = window.Worker;
      window.Worker = class {
        constructor(url, options) {
          if (!String(url).includes('speech_adaptive_worker')) return new Native(url, options);
          this.alive = true; this.requests = []; __workers.push(this);
        }
        postMessage(r) {
          this.requests.push(r);
          if (r.action === 'assess' && !window.__hold) queueMicrotask(() => this.emit({ transcript: 'an imperfect blind transcript', status: 'checked', totalMs: 15,
            targetWords: r.target.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu).map((text, i) => ({ text, heardClear: window.__accept === 'all' || window.__accept !== 'none' && i === 0 })) }));
        }
        emit(data) { this.onmessage?.({ data: { id: this.requests.findLast(request => request.id !== undefined).id, ...data } }); }
        terminate() { this.alive = false; }
      };
    });
    const page = await context.newPage(); page.on('pageerror', e => { errors.push(e.message); console.log(e.stack); });
    await page.goto(base + '/Classroom-survivors-preview/index.html');
    await page.waitForFunction(() => window.StudyRuntime && window.AdaptiveSpeech);
    ok(await page.evaluate(() => __workers.length === 0), 'the sign-in screen leaves speech idle');
    ok(await page.locator('#home-speech-status').isHidden(), 'ladybug stays off sign-in');
    await page.evaluate(() => {
      authActiveUser = {
        id: 'speech-fixture', name: 'Speech fixture', role: 'student',
        analytics: [], targets: []
      };
      isTestMode = true;
      window.__releaseForegroundMedia = SpeechStatus.holdForMedia();
      finishLogin();
    });
    await page.waitForFunction(() => __workers.length === 1);
    ok(await page.evaluate(() => {
      const [priority, load] = __workers[0].requests;
      return !document.getElementById('step-greeting').classList.contains('hidden') &&
        priority?.action === 'media-priority' && priority.held && load?.action === 'load' && load.deferGrader;
    }), 'welcome starts speech with foreground priority already applied');
    await page.locator('#home-speech-status summary').click();
    await page.evaluate(() => __workers[0].emit({ progress: 14 }));
    await page.waitForFunction(() => document.getElementById('home-speech-badge').textContent.includes('14%'));
    ok(await page.locator('#home-speech-status[open]').isVisible(), 'welcome ladybug opens normal-language progress');
    await page.evaluate(() => __releaseForegroundMedia());
    ok(await page.evaluate(() => __workers[0].requests.some(r => r.action === 'media-priority' && !r.held)),
      'speech may continue with the same worker after foreground media settles');
    await page.evaluate(() => {
      window.playTTS = () => {}; window.synthError = () => {}; window.playHappySound = () => {}; window.osc = () => {};
      window.__events = []; window.queueExerciseEvent = (...args) => __events.push(args);
      window.Recorder = class {
        constructor(options) { window.__recorderOptions = options; }
        static isSupported() { return true; }
        start() { return Promise.resolve(); }
        cancel() { window.__cancelled = (window.__cancelled || 0) + 1; }
        stop() {
          // 300ms at48kHz, including a quiet leading consonant. Must not hit
          // the legacy1000ms sentence gate, trim or repeat short words.
          const n = 14400, v = new DataView(new ArrayBuffer(44 + n * 2));
          v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint16(34, 16, true); v.setUint32(24, 48000, true);
          for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i < 4800 ? 100 : 12000, true);
          return Promise.resolve(new Blob([v], { type: 'audio/wav' }));
        }
      };
      selectedClassContent = { book: 'PU1', unit: '1', page: '11' };
      document.getElementById('loginOverlay')?.classList.add('hidden');
      STUDY_STATE.active = true; STUDY_STATE.words = ['ice cream', 'ball']; STUDY_STATE.sentences = ['This is a pen.'];
      document.getElementById('startScreen').classList.add('hidden');
      document.getElementById('studyModeOverlay').classList.remove('hidden'); startRoundC();
      roundCSlots().forEach((tile, i) => { if (tile.dataset.fixed !== "true") Array.from(document.querySelectorAll("#scramble-bank button")).find(btn => btn.dataset.char === currentTTSWord[i]).click(); }); checkRoundC();
    });
    await page.evaluate(() => __workers[0].emit({ progress: 14 }));
    ok(await page.locator('#home-speech-status').isHidden(), 'ladybug does not overlay Study');
    ok(await page.locator('#scramble-bank .speech-rec-btn').count() === 0,
      'first-load 14% progress does not offer microphone in Study');
    ok(await page.evaluate(() => srStudyResults.length === 1 && __events.filter(e => e[0] === 'wordScramble').length === 1),
      'skipping cold speech preserves the spelling credit');
    await page.waitForFunction(() => STUDY_STATE.currentWordIndex === 1);
    await page.evaluate(() => {
      window.SpeechStatus = { isReady: () => true }; // stale preload status must not override real adaptive readiness
      STUDY_STATE.isTransitioning = false; STUDY_STATE.sentences = ['This is a pen.', 'This is a dog.']; startRoundE();
      Array.from(document.querySelectorAll('#sentence-drop-zone .sentence-slot')).forEach(zone => zone.appendChild(createWordTile(zone.dataset.expected, 0)));
      checkRoundE();
    });
    ok(await page.locator('#sentence-word-bank .speech-rec-btn').count() === 0,
      'Study sentences skip speech even with stale ready preload status');
    await page.waitForFunction(() => STUDY_STATE.currentSentenceIndex === 1);
    await page.evaluate(() => {
      StudyRuntime.suspend(); SPELLING_WORDS = ['ball']; startSpellingGame('ball');
      const e = document.getElementById('spellingGame'), letters = JSON.parse(e.dataset.letters), used = new Set();
      e.dataset.placement = JSON.stringify([...'ball'].map(c => { const i=letters.findIndex((v,i)=>v===c&&!used.has(i));used.add(i);return i; }));
      buildSpellingSlots(); checkSpelling();
    });
    ok(await page.locator('#spelling-speech-gate').count() === 0 && await page.locator('#spelling-result-action').isVisible(), 'Game spelling keeps its reward without cold speech');
    await page.evaluate(() => {
      document.getElementById('spellingGame').classList.add('hidden'); startGrammarGame('This is a pen.');
      Array.from(document.querySelectorAll('#word-dock > .draggable')).forEach(tile => tile.remove());
      'This is a pen.'.split(' ').forEach((word,i) => { const tile=document.createElement('div');tile.className='draggable placed';tile.dataset.word=word;tile.textContent=word;document.querySelectorAll('#sentence-container .drop-zone')[i].appendChild(tile); });
      checkGrammar();
    });
    ok(await page.locator('#grammar-speech-gate').count() === 0 && await page.locator('#grammar-result-action').isVisible(), 'Game grammar can continue without cold speech');
    ok(await page.evaluate(() => __workers.length === 1 && __workers[0].alive), 'opening exercises leaves the original model preparation running');
    await page.evaluate(() => __workers[0].emit({ ready: true, zipaReady: false }));
    await page.waitForFunction(() => AdaptiveSpeech.isReady());
    await page.evaluate(() => document.getElementById('startScreen').classList.remove('hidden'));
    await page.waitForFunction(() => !document.getElementById('home-speech-status').hidden &&
      document.getElementById('home-speech-badge').textContent.includes('可以朗读'));
    ok(!(await page.locator('#home-speech-detail').textContent()).includes('请先让这页保持打开'), 'a deferred grader never asks the child to wait for it');
    await page.evaluate(() => __workers[0].emit({ id: undefined, graderState:'loading' }));
    await page.waitForFunction(() => document.getElementById('home-speech-badge').textContent.includes('发音评分准备中'));
    ok(!(await page.locator('#home-speech-badge').textContent()).includes('100%'), 'recognizer only never shows full readiness');
    await page.evaluate(() => __workers[0].emit({ id: undefined, graderState:'error' }));
    await page.waitForFunction(() => document.getElementById('home-speech-badge').textContent.includes('暂未就绪'));
    await page.evaluate(() => __workers[0].emit({ id: undefined, graderState:'ready' }));
    await page.waitForFunction(() => document.getElementById('home-speech-badge').textContent.includes('100%'));
    ok((await page.locator('#home-speech-badge').textContent()).includes('已就绪'), 'both components ready is the only green completion');
    await page.evaluate(() => document.getElementById('startScreen').classList.add('hidden'));
    await page.evaluate(() => {
      document.getElementById('grammarGame').classList.add('hidden'); STUDY_STATE.active=true;STUDY_STATE.isTransitioning=false;
      srStudyResults=[];__events=[];STUDY_STATE.words=['ice cream','ball'];STUDY_STATE.sentences=['This is a pen.'];
      document.getElementById('studyModeOverlay').classList.remove('hidden');startRoundC();
      roundCSlots().forEach((tile,i)=>{if(tile.dataset.fixed !== "true") Array.from(document.querySelectorAll("#scramble-bank button")).find(btn=>btn.dataset.char===currentTTSWord[i]).click();});checkRoundC();
    });
    ok(await page.locator('#scramble-slots .study-word-tile').count() === 2 && await page.locator('#scramble-bank .speech-rec-btn').isVisible(), 'ready recognizer offers Study speech without waiting for the grader');
    async function record(selector) {
      await page.locator(selector + ' .speech-rec-btn').click();
      await page.waitForFunction(s => document.querySelector(s + ' .speech-rec-btn').dataset.speechState === 'recording', selector);
      const tiles = {'#scramble-bank':'#scramble-slots','#sentence-word-bank':'#sentence-drop-zone','#spelling-speech-gate':'#spelling-input-display','#grammar-speech-gate':'#sentence-container'}[selector];
      ok(await page.locator(tiles+' .speech-reading-neutral').count() > 0 && await page.locator(tiles+' .speech-reading-heard').count() === 0, 'new attempt resets prior greens and checkmarks to purple');
      await page.locator(selector + ' .speech-rec-btn').click();
      await page.waitForFunction(s => document.querySelector(s + ' .speech-rec-btn').dataset.speechState === 'idle', selector);
    }
    await record('#scramble-bank');
    ok(await page.evaluate(() => __recorderOptions.preserveOnset && __workers[0].requests.findLast(request => request.id !== undefined).audio.length === 4800 && __workers[0].requests.findLast(request => request.id !== undefined).audio[0] > 0), '300ms word reaches the adaptive checker at16kHz, with onset intact and no repetition');
    ok(await page.locator('#scramble-slots .correct').count() === 1 && await page.locator('#scramble-slots .speech-reading-neutral').count() === 1, 'multiword vocabulary receives separate green/purple word decisions');
    ok((await page.locator('#scramble-bank .heard-feedback').textContent()) === '读得不错！不过，有些词我们没能听清楚。你可以再试一次，也可以继续，由你决定！', 'partial recognition uses the approved encouraging message');
    ok(await page.locator('#scramble-slots .speech-reading-heard').count() === 1 && await page.locator('#scramble-slots .speech-reading-heard').textContent() === 'ice', 'checkmark state does not alter the target word text');
    ok(await page.locator('#scramble-slots .speech-reading-heard').evaluate(e=>getComputedStyle(e,'::after').content.includes('✓')), 'recognised word renders a bottom-right checkmark');
    await page.evaluate(()=>window.__accept='all');await record('#scramble-bank');
    ok(await page.locator('#scramble-slots .speech-reading-heard').count() === 2 && await page.locator('#scramble-bank .heard-feedback').textContent() === '太棒了！你读得非常好！', 'all-green readings show checkmarks and the clear success message');
    await page.evaluate(()=>window.__accept='none');await record('#scramble-bank');
    ok(await page.locator('#scramble-slots .speech-reading-heard').count() === 0 && await page.locator('#scramble-bank .heard-feedback').textContent() === '抱歉，这次我们没能听清你读的内容。你可以再试一次，也可以继续，由你决定！', 'no recognised words stay unmarked with the approved retry-or-continue message');
    await page.evaluate(()=>window.__accept=null);await record('#scramble-bank');
    if (process.env.SPEECH_QA_DIR) { fs.mkdirSync(process.env.SPEECH_QA_DIR, { recursive: true }); await page.screenshot({ path: path.join(process.env.SPEECH_QA_DIR, 'study-word.png'), fullPage: true }); }
    const study = await page.evaluate(() => ({ ...StudyRuntime.capture(), createdAt: new Date().toISOString(), runId: 'fixture-study' }));
    await page.evaluate(saved => StudyRuntime.restore(saved), study);
    ok(await page.locator('#scramble-bank .speech-sentence-gate').count() === 1 && await page.locator('#scramble-slots .correct').count() === 1, 'Study word speech and feedback restore without re-awarding spelling');
    await page.locator('#scramble-bank .speech-practice-continue').click();
    ok(await page.evaluate(() => STUDY_STATE.currentWordIndex === 1 && srStudyResults.length === 1), 'Continue advances exactly one word, keeping original credit');
    // Sentence gate uses exactly the same worker, even when the blind transcript differs.
    await page.evaluate(() => {
      STUDY_STATE.isTransitioning = false; startRoundE();
      Array.from(document.querySelectorAll('#sentence-drop-zone .sentence-slot')).forEach(zone => { zone.appendChild(createWordTile(zone.dataset.expected, 0)); });
      checkRoundE();
    });
    await record('#sentence-word-bank');
    ok(await page.evaluate(() => __workers.length === 1 && __workers[0].requests.findLast(request => request.id !== undefined).target === 'This is a pen.'), 'Study sentences use the improved adaptive worker too');
    // Start an actual game exercise, then preserve the earned reward through speech.
    await page.evaluate(async () => {
      await GameRuntime.ensureScene('gomoku');
      StudyRuntime.suspend(); activeGameMode = 'Gomoku'; triggerGomoku('regular'); SPELLING_WORDS = ['ice cream', 'ball']; startSpellingGame('ice cream');
      const e = document.getElementById('spellingGame'), letters = JSON.parse(e.dataset.letters), used = new Set();
      e.dataset.placement = JSON.stringify([...e.dataset.targetWord.replace(/[ .?!-]/g, '')].map(c => { const i = letters.findIndex((v, i) => v === c && !used.has(i)); used.add(i); return i; }));
      e.dataset.usedKeys = JSON.stringify(letters.map((_, i) => used.has(i))); buildSpellingSlots(); checkSpelling();
    });
    ok(await page.locator('#spelling-speech-gate').count() === 1 && !await page.locator('#spelling-result-action').isVisible(), 'game word speech appears between correct spelling and claiming its reward');
    await record('#spelling-speech-gate');
    if (process.env.SPEECH_QA_DIR) await page.screenshot({ path: path.join(process.env.SPEECH_QA_DIR, 'game-word.png'), fullPage: true });
    const before = await page.evaluate(() => ({ sr: srGameResults.length, events: __events.filter(e => e[0] === 'spelling').length, saved: GameRuntime.capture() }));
    await page.evaluate(saved => GameRuntime.restore(saved), before.saved);
    ok(await page.locator('#spelling-speech-gate').count() === 1 && await page.locator('#spelling-input-display .correct').count() === 1, 'game word speaking restores with whole-word feedback');
    await page.locator('#spelling-speech-gate .speech-practice-continue').click();
    ok(await page.locator('#spelling-result-action').isVisible() && await page.evaluate(n => srGameResults.length === n, before.sr), 'speech Continue reveals the already earned reward without duplicate SR');
    ok(await page.evaluate(n => __events.filter(e => e[0] === 'spelling').length === n, before.events), 'restoring and continuing do not duplicate the spelling event');
    await page.evaluate(() => {
      document.getElementById('spellingGame').classList.add('hidden'); startGrammarGame('This is a pen.');
      for (const tile of Array.from(document.querySelectorAll('#word-dock > .draggable'))) tile.remove();
      for (const [i, word] of 'This is a pen.'.split(' ').entries()) {
        const tile = document.createElement('div'); tile.className = 'draggable placed'; tile.dataset.word = word; tile.textContent = word;
        document.querySelectorAll('#sentence-container .drop-zone')[i].appendChild(tile);
      }
      checkGrammar();
    });
    await record('#grammar-speech-gate');
    const grammarSaved = await page.evaluate(()=>GameRuntime.capture());
    ok(await page.evaluate(() => __workers.length === 1 && __workers[0].requests.findLast(request => request.id !== undefined).target === 'This is a pen.'), 'game sentences use the same improved worker and accepted sentence');
    await page.locator('#grammar-speech-gate .speech-practice-continue').click();
    await page.evaluate(() => document.getElementById('grammarGame').classList.add('hidden'));
    async function openHeldSpelling() {
      await page.evaluate(() => {
        window.__hold = true;
        startSpellingGame('ball');
        const game = document.getElementById('spellingGame');
        const letters = JSON.parse(game.dataset.letters), used = new Set();
        game.dataset.placement = JSON.stringify([...'ball'].map(letter => {
          const index = letters.findIndex((value, i) => value === letter && !used.has(i));
          used.add(index);
          return index;
        }));
        buildSpellingSlots();
        checkSpelling();
      });
    }
    await openHeldSpelling();
    const mic = page.locator('#spelling-speech-gate .speech-rec-btn');
    await mic.click();
    await page.waitForFunction(() => document.querySelector('#spelling-speech-gate .speech-rec-btn').dataset.speechState === 'recording');
    await mic.click();
    await page.waitForFunction(() => __workers[0].requests.some(r => r.action === 'assess' && r.target === 'ball'));
    ok(!await page.locator('#spelling-speech-gate .speech-practice-continue').isVisible(), 'Continue waits for feedback');
    await page.clock.install();
    await page.clock.runFor(10100);
    await page.locator('#spelling-speech-gate .speech-practice-continue').click();
    ok(await page.evaluate(() => __workers.length === 1 && __workers[0].alive && AdaptiveSpeech.isReady() && AdaptiveSpeech.isBusy()),
      'Continue detaches the exercise and leaves the warm worker available for later prompts');
    await page.evaluate(() => __workers[0].emit({ status: 'checked', transcript: 'late result' }));
    await page.waitForFunction(() => !AdaptiveSpeech.isBusy());
    ok(await page.locator('#spelling-speech-gate').count() === 0,
      'the late result cannot restore the skipped gate');

    // Exercise cancellation and visible-time assessment budgets.
    await openHeldSpelling();
    ok(await mic.isVisible(), 'the next spelling exercise still offers speech after Continue');
    await page.locator('#spelling-speech-gate .speech-rec-btn').click(); await page.waitForFunction(() => document.querySelector('#spelling-speech-gate .speech-rec-btn').dataset.speechState === 'recording');
    await page.evaluate(() => __visibility(true));
    ok(await page.evaluate(() => __cancelled > 0 && __workers[0].alive), 'hiding a live microphone stops capture and retains the prepared model');
    await page.evaluate(() => __visibility(false));
    await page.locator('#spelling-speech-gate .speech-rec-btn').click(); await page.waitForFunction(() => document.querySelector('#spelling-speech-gate .speech-rec-btn').dataset.speechState === 'recording');
    const priorAssessments = await page.evaluate(() => __workers[0].requests.filter(request => request.action === 'assess').length);
    await page.locator('#spelling-speech-gate .speech-rec-btn').click();
    await page.waitForFunction(count => __workers[0].requests.filter(request => request.action === 'assess').length > count, priorAssessments);
    await page.evaluate(() => __visibility(true)); await page.clock.runFor(600000);
    ok(await page.evaluate(() => __workers[0].alive), 'ten hidden minutes do not consume the warm assessment deadline');
    await page.evaluate(() => __visibility(false)); await page.clock.runFor(15100);
    ok(await page.locator('#spelling-speech-gate .speech-practice-continue').isVisible() && await page.locator('#spelling-input-display .correct').count() === 0, 'assessment timeout leaves neutral feedback and optional Continue');
    await page.locator('#spelling-speech-gate .speech-practice-continue').click();
    ok(await page.locator('#spelling-result-action').isVisible(), 'recognition timeout cannot lose the spelling reward');
    await page.evaluate(saved => StudyRuntime.restore(saved), study);
    ok(await page.locator('#scramble-bank .speech-rec-btn').count() === 0, 'restored Study skips speech while the model restarts');
    ok(await page.evaluate(()=>srStudyResults.length===1), 'restoring cold speech preserves the spelling credit');
    await page.evaluate(()=>StudyRuntime.suspend());
    await page.evaluate(saved=>GameRuntime.restore(saved),before.saved);
    ok(await page.locator('#spelling-speech-gate').count() === 0 && await page.locator('#spelling-result-action').isVisible(), 'restored game spelling skips speech and keeps reward during restart');
    await page.evaluate(saved=>GameRuntime.restore(saved),grammarSaved);
    ok(await page.locator('#grammar-speech-gate').count() === 0 && await page.locator('#grammar-result-action').isVisible(), 'restored game grammar skips speech and can continue during restart');
    ok(await page.evaluate(() => __workers.length === 2 && !__workers[0].alive && __workers[1].requests.some(request => request.action === 'load')),
      'an assessment timeout starts a replacement worker automatically');
    await page.evaluate(() => __workers[1].emit({ ready: true }));
    await page.waitForFunction(() => AdaptiveSpeech.isReady());

    await page.goto(base + '/Classroom-survivors-preview/index.html');
    await page.waitForFunction(() => window.AdaptiveSpeech);
    await page.evaluate(() => showGameSelection());
    await page.waitForFunction(() => __workers.length === 1);
    await page.clock.install();
    await page.evaluate(() => { __visibility(true); __workers[0].emit({ error: 'background interruption' }); });
    await page.clock.runFor(600000);
    await page.evaluate(() => __visibility(false));
    ok(await page.evaluate(() => __workers.length === 2 && __workers[1].alive && __workers[1].requests.some(request => request.action === 'load')), 'background preparation recovers automatically from saved files');
    await page.evaluate(() => { __workers[0].onerror(); __workers[1].emit({ ready: true }); });
    await page.waitForFunction(() => AdaptiveSpeech.isReady());
    ok(await page.evaluate(() => __workers[1].alive), 'late errors from an old worker cannot stop recovered preparation');
    await page.evaluate(() => {
      window.Recorder = class { static isSupported() { return true; } cancel() {} };
      AdaptiveSpeech.resetLoad();
      void AdaptiveSpeech.load().catch(() => {});
      __workers[2].emit({ error: 'synthetic interrupted download' });
    });
    await page.waitForFunction(() => !__workers[2].alive);
    ok(await page.evaluate(() => !SpeechUI.canOfferPractice()), 'a failed download does not enable speech');
    await page.evaluate(() => {
      STUDY_STATE.active = true;
      STUDY_STATE.phonics = { stage: 'A', index: 0, words: ['axe'], letters: ['letter-a'], labels: { A: 'Listen', B: 'Look', C: 'Choose', D: 'Write' }, speech: null };
      document.getElementById('studyModeOverlay').classList.remove('hidden');
      document.getElementById('gameSelectionOverlay').classList.add('hidden');
      document.getElementById('loginOverlay').classList.add('hidden');
      PhonicsStudy.render();
    });
    const phonics = page.locator('#study-game-area');
    ok(await phonics.locator('.speech-rec-btn').count() === 0 && await phonics.getByRole('button', { name: '继续 →' }).isVisible(),
      'Phonics still offers listening and Continue after a failed download');
    await page.evaluate(() => {
      void AdaptiveSpeech.load();
      __workers[3].emit({ ready: true, zipaReady: false });
    });
    await page.waitForFunction(() => AdaptiveSpeech.isReady());
    await phonics.getByRole('button', { name: '继续 →' }).click();
    ok(await phonics.locator('.speech-rec-btn').isVisible(), 'the next Phonics item offers speech once the recognizer is ready');
    await page.evaluate(() => {
      AdaptiveSpeech.resetLoad();
      HTMLMediaElement.prototype.play = function() { queueMicrotask(() => this.onended?.()); return Promise.resolve(); };
      PhonicsStudy.cancel();
      STUDY_STATE.phonics = null;
      STUDY_STATE.pictureBook = { index: 0, speech: null, completed: false, microphoneUnavailable: false };
      PhonicsPictureBookStudy.render();
    });
    await phonics.locator('.story-speech button').waitFor({state:'visible'});
    ok(await phonics.locator('.story-speech .speech-rec-btn').count() === 0, 'Phonics picture book offers listening-only continuation while cold');
    assert.deepEqual(errors, []); assert.deepEqual(uploads, []);
    console.log(checks + ' adaptive app integration checks passed');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
