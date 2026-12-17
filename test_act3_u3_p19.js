
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright-core');
const vocab = ['monkey bars', 'merry-go-round', 'tube', 'in'];
const sentences = ['on the monkey bars', 'on the merry-go-round', 'on the tube', 'in the tube']
    .flatMap(place => ["I'm", "We're"].map(subject => subject + ' playing ' + place + '.'));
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
            const id = 'act3_p19_fixture';
            setSessionToken('x.' + btoa(JSON.stringify({ sub: id })) + '.x');
            saveUserToLocalAndStart({ id, role:'student', name:'Act 3 fixture', book:'Act3', unit:'3', page:'19',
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
                assigned: TEACHING_CONTENT.Act3['3']['19'], available: AVAILABLE_CONTENT.Act3['3'],
                selected, words, prompts, options, exercise,
                translatedVocab: vocab.map(w => ACT3_TRANSLATIONS[w]),
                gaps: vocab.map(getAct3GapIndices),
                earlierWord: words.some(w => !vocab.includes(w)),
                priorAudio: getAct3SentenceAudioPath("I'm playing on the swing.")
            };
        }, { vocab, sentences });
        assert.deepEqual(result.available, ['18','19']);
        assert.deepEqual(result.assigned.vocab, vocab);
        assert.deepEqual(result.assigned.sentences, sentences);
        assert.deepEqual(result.assigned.nonSpellingExercises, sentences.map(sentence => ({ type:'sentence-scramble', sentence })));
        assert.equal(result.selected, '19');
        assert.deepEqual(result.imageWidths, [320,320,320,320]);
        assert.equal(result.words.length, 5);
        assert.ok(result.earlierWord);
        assert.equal(result.prompts.length, 5);
        assert.equal(result.options, 3);
        assert.equal(result.exercise.length, 8);
        result.exercise.forEach((entry, i) => {
            assert.equal(entry.text, sentences[i]);
            assert.match(entry.translation, /\p{Script=Han}/u);
            assert.ok(entry.listen);
            assert.equal(entry.recordedPath, '');
        });
        assert.ok(result.priorAudio);
        result.translatedVocab.forEach(zh => assert.match(zh, /\p{Script=Han}/u));
        assert.deepEqual(result.gaps, [[0,3,7],[0,3,6,9],[0,1],[0,1]]);
        const teacher = await context.newPage();
        await teacher.goto(origin + '/Classroom-survivors-preview/teacher_dashboard.html');
        await teacher.waitForFunction(() => Array.isArray(AVAILABLE_CONTENT?.Act3?.['3']));
        assert.deepEqual(await teacher.evaluate(() => AVAILABLE_CONTENT.Act3['3']), ['18','19']);
        console.log('PASS browser: p19 is assignable, regular Study fills five slots, four vocab images decode, recognition offers three choices, and all eight translated scrambles render with Listen.');
    } finally {
        if (browser) await browser.close();
        server.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });

