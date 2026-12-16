'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');
const core = require('./api/src/functions/shared/bugReportCore');

test('Study report freezes only the visible practice point and never types into the exercise', async t => {
    const sent = [];
    const { page, url, errors } = await fixture(t, async (route, u, req) => {
        if (u.pathname !== '/__banban_local/reports') return false;
        const body = req.postDataJSON();
        sent.push(body);
        const result = core.sanitize(body, 'a'.repeat(64));
        await route.fulfill(result ? {json:{id:result.id}} : {status:400});
        return true;
    });
    await page.goto(url);
    await page.evaluate(user => {
        window.playTTS = window.synthError = window.playHappySound = () => {};
        window.SpeechStatus = { state:'ready', microphone:'denied', isReady:()=>false };
        window.AdaptiveSpeech.preparation = () => ({recognizerState:'ready', recognizerPct:100, graderState:'loading', graderPct:27});
        authActiveUser = {...user, analytics:[]};
        document.getElementById('studyModeOverlay').classList.remove('hidden');
        STUDY_STATE.active = true;
        STUDY_STATE.startTime = Date.now();
        STUDY_STATE.words = ['hot','tip'];
        STUDY_STATE.sentences = ['Do not include this sentence.'];
        startRoundA();
        checkRoundA(currentTTSWord,document.querySelector('#roundA-container button'));
        studyCancelPending();
        STUDY_STATE.isTransitioning = false;
        startRoundC();
    },profile('pear'));
    const practice = () => page.evaluate(() => JSON.parse(JSON.stringify(BanBanFeedback.snapshot().practice)));
    assert.deepEqual((await practice()).current, {screen:'studyModeOverlay',activity:'study',round:'B',exercise:'wordScramble',position:1});
    const button = page.locator('#bb-study-report'), description = page.locator('#bb-report-description');
    const submit = async () => {
        await page.locator('#bb-report [name=followUp]').uncheck();
        await page.getByRole('button',{name:'发送反馈'}).click();
        await page.getByText(/已收到反馈。编号/).waitFor();
        await page.getByRole('button',{name:'返回',exact:true}).click();
    };
    const slots = () => page.evaluate(() => roundCSlots().map(n => n.innerText));
    const before = await slots();
    await button.click();
    await description.pressSequentially('hot');
    await description.press('Enter');
    assert.deepEqual(await slots(),before);
    await page.evaluate(() => { STUDY_STATE.currentWordIndex = 1; SpeechStatus.microphone = 'unknown'; });
    await submit();
    const first = sent[0].diagnostics.practice;
    assert.equal(first.current.position,1);
    assert.equal(first.lastCompleted.exercise,'wordRecognition');
    assert.equal(first.lastCompleted.round,'A');
    assert.equal(await page.evaluate(() => analyticsQueue.some(row => row.type === 'exercise')),false);
    assert.deepEqual([first.microphone,first.recognizer,first.grader,first.graderPct], ['denied','ready','loading',27]);
    assert.doesNotMatch(JSON.stringify(sent[0].diagnostics), /never send|include this|pear|fixture|hot|studentId|eventId/);
    assert.ok(Buffer.byteLength(JSON.stringify(sent[0])) < 16000);
    assert.deepEqual(core.sanitize(sent[0], 'a'.repeat(64)).report.diagnostics.practice,first);

    await page.evaluate(() => {
        STUDY_STATE.nonSpellingExercises = [{type:'missing-word',id:'M4',book:'PU1',unit:'7',page:'88',
            sentences:['Please ___ the door.'],answers:['open'],key:'not-for-report',srType:'sentences'}];
        NonSpellingFlow.beginStudy();
        Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
    });
    const mixed = await practice();
    assert.deepEqual(mixed.current,{screen:'studyModeOverlay',activity:'study',round:'D',exercise:'missingWord',
        id:'M4',book:'PU1',unit:7,page:88,position:1});
    assert.ok(mixed.foreground && mixed.lastReturnMs >= mixed.lastHiddenMs);
    assert.doesNotMatch(JSON.stringify(mixed),/the door|not-for-report|open"/);
    const widget = () => page.evaluate(() => NonSpellingWidget.getState().input);
    const initial = await widget();
    await button.click();
    await description.pressSequentially('open');
    assert.equal(await description.inputValue(),'open');
    assert.deepEqual(await widget(),initial);
    await page.locator('#bb-report [name=attach]').uncheck();
    await submit();
    assert.equal(sent[1].diagnostics,null);
    await page.evaluate(() => {
        exitStudyMode();
    });
    assert.equal((await practice()).lastExit.id,'M4');
    await page.evaluate(() => resetSaveRecovery());
    assert.equal((await practice()).lastExit,undefined);
    assert.equal((await practice()).lastCompleted,undefined);
    assert.deepEqual(errors,[]);
});
