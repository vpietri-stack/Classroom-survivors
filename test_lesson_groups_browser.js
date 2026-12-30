'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {fixture,profile} = require('./scripts/banban-browser-fixture.cjs');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
const articles = [...new Set([...read('index.html').matchAll(/data-article="([\w-]+)"/g)].map(m=>m[1]))];
const pu2 = {book:'PU2',unit:'4',page:'47'};
async function open(t, {saved=pu2, assigned=pu2, query='', intercept=()=>{}} = {}) {
    const calls = [];
    const {page:p,url,errors} = await fixture(t,async (route,u,request) => {
        calls.push(u.pathname.slice(1));
        if (await intercept(route,u,request)) return true;
        if (u.pathname === '/__banban_local/api/login') {
            const id = request.postDataJSON().id;
            await route.fulfill({json:{...profile(id), fullName:id, token:'fixture', ...assigned}});
            return true;
        }
        return false;
    });
    await p.addInitScript(user => {
        localStorage.setItem('savedUsers',JSON.stringify([user]));
        const fetch = window.fetch.bind(window);
        window.cancellations = [];
        window.fetch = (input,init) => {
            if(init?.signal) init.signal.addEventListener('abort', () => cancellations.push(String(input)));
            return fetch(input,init);
        };
    }, {...profile('River'),...saved});
    await p.goto(url+'&td=0&3d=0'+query);
    const login = () => p.locator('#profile-list').getByText('River',{exact:true}).tap();
    await login();
    const home = p.locator('#home-study-start');
    const groups = () => calls.filter(s=>s.startsWith('lesson_groups/') && s.endsWith('.json')).sort();
    return {p,calls,errors,home,groups,login};
}

test('only the chosen book loads, with previous work, the home cue and no bulk requests', async t => {
    const {p,calls,errors,home,groups}=await open(t);
    await home.waitFor();
    assert.deepEqual(groups(),['lesson_groups/PU2.json']);
    assert.ok(!calls.some(s=>/^content_(pu|think)|^translations\.js$|^non_spelling_content\.js$|^pu3_.*_lesson\.js/.test(s)));
    assert.equal(await p.evaluate(()=>Object.keys(TEACHING_CONTENT.PU2).length>1 && !TEACHING_CONTENT.PU1),true);
    await p.waitForTimeout(2200);
    assert.equal(calls.filter(s=>/^(audio_mp3|images\/vocab)\//.test(s)).length,0);
    await home.tap();
    await p.locator('#roundA-container button').first().waitFor();
    const run=await p.evaluate(()=>({
        selected:selectedClassContent,words:STUDY_STATE.words.length,
        count:document.querySelectorAll('#roundA-container button').length,
        td:document.getElementById('towerDefenseBtn').disabled
    }));
    assert.deepEqual(run,{selected:pu2,words:5,count:5,td:true});
    assert.deepEqual(errors,[]);
});

test('a verified reassignment cancels the obsolete hint without installing it', async t => {
    let release;
    const held = new Promise(r=>release=r);
    try {
        const {p,home,errors,groups}=await open(t,{saved:{book:'PU1'},intercept:async(route,u)=>{
            if (u.pathname==='/lesson_groups/PU1.json') { await held; await route.abort().catch(()=>{}); return true; }
            return false;
        }});
        await home.waitFor();
        assert.deepEqual(groups(),['lesson_groups/PU1.json','lesson_groups/PU2.json']);
        assert.ok(await p.evaluate(()=>cancellations.some(s=>s.includes('PU1.json')) && !TEACHING_CONTENT.PU1));
        assert.deepEqual(await p.evaluate(()=>selectedClassContent),pu2);
        assert.deepEqual(errors,[]);
    } finally { release(); }
});

test('all optional article registrations follow explicit assignments across books, once each', async t => {
    assert.equal(articles.length,18);
    assert.ok(articles.includes('think1-u10-town-forum') && articles.includes('pu3-u4-p52-story'));
    const {p,home,groups,errors}=await open(t,{assigned:{...pu2,previewAssignments:articles}});
    await home.waitFor();
    assert.deepEqual(groups(),['PU1','PU2','PU3','Think0','Think1'].map(b=>'lesson_groups/'+b+'.json'));
    assert.deepEqual(await p.evaluate(ids=>ids.map(id=>ArticleStudy.get(id)?.id),articles),articles);
    const valid = await p.evaluate(ids=>ids.map(id=>{
        const note=PreviewNotesState.find(id), plan=PreviewNotes.prepareStudy(id);
        return !!plan?.words?.length && plan.context.book===note.book && plan.context.id===id;
    }),articles);
    assert.deepEqual(valid,articles.map(()=>true));
    assert.deepEqual(errors,[]);
});

test('an invalid or mismatched response cannot replace teaching material',async t=>{
    const {p,calls,home,errors}=await open(t,{intercept:async(route,u)=>{
        if(u.pathname!=='/lesson_groups/PU2.json') return false;
        await route.fulfill({json:{book:'PU2',units:{4:{47:{vocab:['incorrect']}}},catalog:{},translations:{}}});
        return true;
    }});
    await home.waitFor();
    assert.equal(calls.filter(f=>f==='content_pu2.js').length,1);
    assert.ok(await p.evaluate(()=>TEACHING_CONTENT.PU2[4][47].vocab.includes('long - longer than')
        && NonSpellingContent.selectPage('PU2','4','47',5).length===5 && getLocalTranslation('long - longer than')));
    assert.deepEqual(errors,[]);
});

test('if the group and its previous source both fail, no partial lesson starts',async t=>{
    const {p,home}=await open(t,{intercept:async(route,u)=>{
        if (!/\/(lesson_groups\/PU2\.json|content_pu2\.js)$/.test(u.pathname)) return false;
        await route.abort();return true;
    }});
    await p.locator('#studentBootRetry').waitFor();
    assert.match(await p.locator('#studentBootRetry').getAttribute('href'),/lessons=legacy/);
    assert.equal(await home.isVisible(),false);
    assert.equal(await p.evaluate(()=>!!STUDY_STATE.active),false);
});

test('previous loader and ungrouped articles remain reachable without generated files', async t=>{
    const {p,calls,home,errors}=await open(t,{query:'&lessons=legacy'});
    await home.waitFor();
    assert.ok(!calls.some(s=>s.startsWith('lesson_groups/')||s==='lesson_loader.js'));
    assert.ok(calls.includes('translations.js')&&calls.includes('content_think1.js'));
    assert.deepEqual(await p.evaluate(ids=>ids.map(id=>ArticleStudy.get(id)?.id),articles),articles);
    await home.tap();
    await p.locator('#roundA-container button').first().waitFor();
    assert.deepEqual(errors,[]);
});

test('the compact control font renders every student icon like the original',async t=>{
    const {p,home,calls,errors}=await open(t);
    await home.waitFor();
    const html=read('index.html');
    const files=[...new Set([...html.matchAll(/<script[^>]+src="([a-z0-9_]+\.js)\?/g)].map(m=>m[1]))];
    const icons=[...new Set([html,...files.map(read)].join('\n').match(/\bfa-[\w-]+/g))].filter(c=>c!=='fa-spin');
    const same=await p.evaluate(async icons=>{
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=96;
        const ctx=canvas.getContext('2d');
        const glyphs=icons.map(name=>{
            const el=document.createElement('i');
            el.className='fas '+name;
            document.body.appendChild(el);
            const before=getComputedStyle(el,'::before');
            const info={name,family:before.fontFamily,text:before.content.replace(/["']/g,'')};
            el.remove();
            return info;
        });
        const draw=(font,text)=>{
            ctx.clearRect(0,0,96,96);
            ctx.font=font;
            ctx.fillText(text,4,64);
            return [ctx.measureText(text).width,canvas.toDataURL()];
        };
        const fonts=['900 48px "BanBan Controls"','900 48px "Font Awesome 6 Free"'];
        const chars=glyphs.map(item=>item.text).join('');
        for(const font of fonts) if(!(await document.fonts.load(font,chars)).length) throw Error('Missing '+font);
        return glyphs.filter(g=>!g.family.includes('BanBan Controls')||g.text.length!==1||
            JSON.stringify(draw(fonts[0],g.text))!==JSON.stringify(draw(fonts[1],g.text)));
    },icons);
    assert.deepEqual(same,[]);
    for (const [family,weights] of [['Fredoka',[400,500,600,700]],['Nunito',[400,600,700,800]]]){
        for (const zone of ['latin','latin-ext']) {
            const faces=weights.map(w=>fs.readFileSync(path.join(__dirname,'fonts',family+'-'+w+'-'+zone+'.woff2')));
            assert.ok(faces.every(b=>b.equals(faces[0])));
        }
        await p.evaluate(async ([family,weights])=>{
            for (const w of weights) await document.fonts.load(w+' 20px '+family,'Clock');
        },[family,weights]);
        assert.deepEqual([...new Set(calls.filter(f=>f.startsWith('fonts/'+family)&&f.endsWith('-latin.woff2')))],
            ['fonts/'+family+'-400-latin.woff2']);
    }
    console.log('matching glyph pixels and advances',icons.length);
    assert.deepEqual(errors,[]);
});

test('missing compact font uses full controls, including the replay button',async t=>{
    const {p,home,calls,errors}=await open(t,{intercept:async(route,u)=>{
        if(!u.pathname.endsWith('/student-controls.woff2'))return false;
        await route.abort(); return true;
    }});
    await home.tap();
    const replay=p.getByRole('button',{name:'Play Audio'}).first();
    await replay.waitFor();
    await p.evaluate(()=>document.fonts.ready.then(()=>true));
    assert.ok(calls.some(f=>f.endsWith('fa-solid-900.woff2')));
    assert.ok((await replay.boundingBox()).width>=32);
    assert.deepEqual(errors,[]);
});

test('one committed scramble cue, cancelled on Exit, can be requested again',async t=>{
    const {p,home,errors}=await open(t);
    await home.tap();
    await p.locator('#roundA-container button').first().waitFor();
    await p.evaluate(()=>{
        stopPromptAudio();
        const original=window.Audio;
        window.nextLog={pictures:[],clips:[],played:[],aborts:0};
        window.Audio=function(src){
            const a=new original();
            if (src) nextLog.clips.push(src);
            a.play=async()=>{ nextLog.played.push(src); };
            return a;
        };
        const oldFetch=window.fetch;
        window.fetch=(input,init)=>{
            if(!String(input).includes('images/vocab/controlled.png'))return oldFetch(input,init);
            nextLog.pictures.push(String(input));
            if(nextLog.pictures.length===1)return new Promise((_,reject)=>{
                init.signal.addEventListener('abort',()=>{nextLog.aborts++;reject(new DOMException('Exit','AbortError'));});
            });
            return Promise.resolve(new Response(new Blob(['fixture'],{type:'image/png'})));
        };
        STUDY_STATE.words=['bag','controlled','third'];
        STUDY_STATE.currentWordIndex=0;
        STUDY_STATE.round='C';
        studyLater('scramble_next',advanceRoundCWord,3000);
    });
    await p.waitForFunction(()=>nextLog.pictures.length && nextLog.clips.length);
    await p.locator('#study-close').tap();
    await p.waitForFunction(()=>nextLog.aborts===1);
    const log=await p.evaluate(async()=>{
        const url=await AssetCache.getBlobUrl('images/vocab/controlled.png');
        return {...nextLog,retried:!!url,queued:!!preparedStudyCue};
    });
    assert.equal(log.queued,false);
    assert.equal(log.retried,true);
    assert.equal(log.pictures.length,2);
    assert.deepEqual(log.clips,['https://dict.youdao.com/dictvoice?audio=controlled&type=1']);
    assert.deepEqual(log.played,[]);
    assert.deepEqual(errors,[]);
});

test('late clip cache cannot start after exit or replace a scoped recording',async t=>{
    const {p,home,errors}=await open(t);
    await home.tap();
    await p.locator('#roundA-container button').first().waitFor();
    const log=await p.evaluate(async()=>{
        stopPromptAudio();
        const original=Audio,created=[],played=[];
        window.Audio=function(src) {
            created.push(src);
            const a=new original();
            a.play=async()=>{played.push(src);a.dispatchEvent(new Event('playing'));};
            return a;
        };
        let release;
        AssetCache.getCached=()=>new Promise(r=>release=r);
        currentTTSWord='first';
        schedulePromptAudio(500,true);
        stopPromptAudio();
        currentTTSWord='second';
        PreviewNotes.scopedStudyWord=()=>({audio:'local-recording.mp3'});
        schedulePromptAudio(25,true);
        release('blob:old');
        await new Promise(r=>setTimeout(r,120));
        return {created,played};
    });
    assert.deepEqual(log,{created:['local-recording.mp3'],played:['local-recording.mp3']});
    assert.deepEqual(errors,[]);
});
