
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
        assert.deepEqual(result.available, ['18','19','20']);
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
            assert.ok(fs.statSync(path.join(__dirname, entry.recordedPath)).size > 4000);
        });
        assert.ok(result.priorAudio);
        result.translatedVocab.forEach(zh => assert.match(zh, /\p{Script=Han}/u));
        assert.deepEqual(result.gaps, [[0,3,7],[0,3,6,9],[0,1],[0,1]]);

        const columns = await context.newPage();
        await columns.goto(origin + '/Classroom-survivors-preview/act3_u3_p19_notes.html');
        await columns.waitForFunction(() => window.InteractiveNotesPOC && window.InteractiveNotesData?.loadAudio);
        const data = await columns.evaluate(() => ({ id: InteractiveNotesData.id, pages: InteractiveNotesData.pages, clips: Object.keys(InteractiveNotesData.clips) }));
        assert.equal(data.id, 'act3-u3-p19');
        assert.equal(data.pages.length, 2);
        assert.equal(data.clips.length, 13);
        for (const poster of data.pages) {
            for (const { rect: [x,y,w,h] } of poster.hotspots) assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=poster.width&&y+h<=poster.height);
            for (const [i, a] of poster.hotspots.entries()) for (const b of poster.hotspots.slice(i+1)) {
                const [ax,ay,aw,ah]=a.rect, [bx,by,bw,bh]=b.rect;
                assert.ok(ax+aw<=bx || bx+bw<=ax || ay+ah<=by || by+bh<=ay, a.clip+' overlaps '+b.clip);
            }
        }
        for (let i=0;i<2;i++){
            const poster=columns.locator('#page-'+(i+1)+' img');
            await poster.scrollIntoViewIfNeeded();
            await columns.waitForFunction(i=>document.querySelectorAll('.page-image')[i].naturalWidth===1055,i);
        }
        await columns.evaluate(() => {
            window.__clipsStarted = [];
            const play = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play=function(){
                this.addEventListener('playing',()=>window.__clipsStarted.push(InteractiveNotesPOC.snapshot().currentClip),{once:true});
                return play.call(this);
            };
        });
        for (const clip of data.clips) {
            await columns.locator('[data-clip="'+clip+'"]').click();
            await columns.waitForFunction(clip=>window.__clipsStarted.includes(clip),clip);
            await columns.locator('#stop').click();
        }
        const handoff=columns.waitForRequest(req=>req.isNavigationRequest()&&new URL(req.url()).searchParams.get('previewStudy')==='act3-u3-p19');
        await columns.locator('#reader-study-start').click();
        await handoff;
        await columns.close();
        await page.evaluate(()=>{
            exitStudyMode();
            const original = getStudyContentSR;
            getStudyContentSR = (book,unit,number,type,count) => book==='Act3'&&number==='19'&&type==='vocab'
                ? TEACHING_CONTENT.Act3[3][19].vocab.slice() : original(book,unit,number,type,count);
            PreviewNotes.close();
            PreviewNotes.openNote('act3-u3-p19',true);
        });
        const iframe = page.locator('#preview-notes-overlay iframe');
        const reader = page.frameLocator('#preview-notes-overlay iframe');
        await reader.locator('#reader-study-start').waitFor();
        assert.ok((await iframe.getAttribute('src')).includes('study=assignment'));
        await reader.locator('#reader-study-start').click();
        await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.previewNote?.id==='act3-u3-p19');
        assert.deepEqual(await page.evaluate(()=>[STUDY_STATE.previewNote.page,STUDY_STATE.words.length]),['19',4]);
        console.log('PASS both posters and 13 tappable clips play; the assigned Start Study button opens page 19 even with only four available words.');

        const teacher = await context.newPage();
        await teacher.goto(origin + '/Classroom-survivors-preview/teacher_dashboard.html');
        await teacher.waitForFunction(() => Array.isArray(AVAILABLE_CONTENT?.Act3?.['3']));
        assert.deepEqual(await teacher.evaluate(() => AVAILABLE_CONTENT.Act3['3']), ['18','19','20']);
        console.log('PASS browser: p19 is assignable, regular Study fills five slots, four vocab images decode, recognition offers three choices, and all eight translated scrambles render with Listen.');
    } finally {
        if (browser) await browser.close();
        server.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
