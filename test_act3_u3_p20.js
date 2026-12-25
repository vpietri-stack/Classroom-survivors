
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright-core');
const vocab = ["sandbox","how many","there is","there are","has"];
const sentences = ["How many slides are there?","There are two slides.","My playground has two slides.","How many swings are there?","There are two swings.","How many seesaws are there?","There are three seesaws.","How many sandboxes are there?","There is one sandbox.","My playground has one sandbox.","There is one jungle gym.","My playground has one jungle gym."];
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json' };
const server = http.createServer((req, res) => {
    try {
        const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/Classroom-survivors-preview/, '');
        const file = path.resolve(__dirname, '.' + name);
        if (!file.startsWith(__dirname + path.sep) || !fs.statSync(file).isFile()) throw Error();
        res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(404).end(); }
});
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    let browser;
    try {
        browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
        const context = await browser.newContext();
        await context.route('**/*', route => {
            const u = new URL(route.request().url());
            if (u.pathname.startsWith('/api/')) return route.fulfill({
                json: { enabled: false, addedEventIds: [], duplicateEventIds: [] },
                headers: { 'Access-Control-Allow-Origin': '*' }
            });
            return u.origin === origin && !/\/(models|lib\/wasm)\//.test(u.pathname) ? route.continue() : route.abort();
        });
        const page = await context.newPage();
        await page.goto(origin + '/Classroom-survivors-preview/index.html');
        await page.waitForFunction(() => window.Act3Study && typeof initStudyMode === 'function');
        const result = await page.evaluate(async ({ vocab, sentences }) => {
            const id = 'act3_p20_fixture';
            setSessionToken('x.' + btoa(JSON.stringify({ sub: id })) + '.x');
            saveUserToLocalAndStart({ id, role:'student', name:'Act 3 fixture', book:'Act3', unit:'3', page:'20',
                sessionCount:1, srState:{ vocab:{}, sentences:{}, sentencePairs:{} }, analytics:[] });
            window.playTTS = () => {};
            initStudyMode();
            const selected = selectedClassContent.page;
            const words = [...STUDY_STATE.words], prompts = [...STUDY_STATE.sentences];
            Act3Study.enter('D');
            const options = STUDY_STATE.act3.recQuestion.options.length;
            STUDY_STATE.sentences = sentences;
            startRoundE();
            const exercise = sentences.map((s, i) => {
                STUDY_STATE.currentSentenceIndex = i;
                nextRoundESentence();
                return {
                    text: currentTTSWord,
                    translation: document.querySelector('#roundE-translation')?.textContent,
                    listen: !!document.querySelector('#act3-sentence-audio'),
                    recordedPath: getAct3SentenceAudioPath(s)
                };
            });
            const imageWidths = await Promise.all(vocab.map(async word => {
                const img = new Image();
                img.src = getAct3VocabImagePath(word);
                await img.decode();
                return img.naturalWidth;
            }));
            return {
                imageWidths,
                assigned: TEACHING_CONTENT.Act3['3']['20'], available: AVAILABLE_CONTENT.Act3['3'],
                selected, words, prompts, options, exercise,
                translatedVocab: vocab.map(w => ACT3_TRANSLATIONS[w]),
                gaps: vocab.map(getAct3GapIndices),
                earlierWord: words.some(w => !vocab.includes(w)),
                priorAudio: getAct3SentenceAudioPath("I'm playing on the swing.")
            };
        }, { vocab, sentences });
        assert.deepEqual(result.available, ['18','19','20']);
        assert.deepEqual(result.assigned.vocab, vocab);
        assert.deepEqual(result.assigned.sentences, sentences);
        assert.deepEqual(result.assigned.nonSpellingExercises, sentences.map(sentence => ({ type:'sentence-scramble', sentence })));
        assert.equal(result.selected, '20');
        assert.deepEqual(result.imageWidths, [320,320,320,320,320]);
        assert.equal(result.words.length, 5);
        assert.equal(result.prompts.length, 5);
        assert.equal(result.options, 3);
        assert.equal(result.exercise.length, 12);
        result.exercise.forEach((entry, i) => {
            assert.equal(entry.text, sentences[i]);
            assert.match(entry.translation, /\p{Script=Han}/u);
            assert.ok(entry.listen);
            assert.ok(fs.statSync(path.join(__dirname, entry.recordedPath)).size > 500);
        });
        assert.ok(result.priorAudio);
        result.translatedVocab.forEach(zh => assert.match(zh, /\p{Script=Han}/u));
        assert.deepEqual(result.gaps, [[0,4],[0,4,6],[0,6],[0,6],[0,1]]);

        vocab.forEach(w => { const p = path.join(__dirname,'media','act3','vocab',w.replace(/ /g,'-')+'.webp'); assert.ok(fs.statSync(p).size < 100000); });
        console.log('PASS Act3 U3 p20: study assigned, 5 vocab, 12 sentence scrambles, all contextual translations and five decoded images under 100 KB; all twelve teacher recordings.');
    } finally {
        if (browser) await browser.close();
        server.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
