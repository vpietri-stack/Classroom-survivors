'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

function registry() {
    const scope = vm.createContext({console, Math, document:{addEventListener(){}},
        localStorage:{getItem:()=>null}, getCurrentSession:()=>0});
    scope.window=scope;
    for (const name of ['sr_engine.js','teaching_content.js','content_pu1.js','content_pu2.js','content_pu3.js',
        'content_think0.js','content_think1.js','content_think2.js','non_spelling_content.js'])
        vm.runInContext(fs.readFileSync(name,'utf8'),scope,{filename:name});
    const [content, aliasMap] = vm.runInContext('[TEACHING_CONTENT,EXERCISE_SR_LEGACY_KEYS]',scope);
    return { scope, content, aliasMap };
}

test('each corrected exercise key retains historical SR cooldown, success priority, latest record and resumed-run identity',()=>{
    const {scope,content,aliasMap} = registry();
    const maps={...aliasMap,'every day':['everyday']};
    const all = Object.values(content).flatMap(units=>Object.values(units)).flatMap(pages=>Object.values(pages));
    const success=(lastSession, interval, run)=>({lastSession,interval,dueAfterSession:lastSession+interval,lastResult:'success',lapses:2,lastStudyRunId:run});
    const fail=(lastSession,run)=>({lastSession,interval:1,dueAfterSession:lastSession+1,lastResult:'failure',lapses:3,lastStudyRunId:run});
    for (const [canonical,olds] of Object.entries(maps)) {
        const bucket = canonical==='every day'?'vocab':canonical.includes(' | ')?'sentencePairs':'sentences';
        assert(all.some(p=>p[bucket]?.some(item=>scope.itemKey(item)===canonical)),canonical+' must be active');
        for (const old of olds) {
            const state={vocab:{},sentences:{},sentencePairs:{},[bucket]:{[old]:success(5,8,'previous')}};
            assert.equal(scope.getSRPriority(canonical,state[bucket],6).group,4,canonical+' old cooldown');
            assert.equal(scope.getSRPriority(canonical,state[bucket],14).group,2,canonical+' old due');
            const next=scope.updateSRStateForSession(state,[{type:bucket,key:canonical,firstAttempt:true}],14,'next');
            assert.equal(next[bucket][canonical].interval,16,canonical+' old interval retained');
            assert.equal(next[bucket][old].lastSession,5,canonical+' historical stored record unchanged');
            const replay=scope.updateSRStateForSession(next,[{type:bucket,key:canonical,firstAttempt:true}],15,'next');
            assert.equal(replay[bucket][canonical].lastSession,14,canonical+' same run not credited twice');
            if(scope.canonicalExerciseSRKey(old)===canonical) {
                assert.equal(scope.getSRPriority(old,next[bucket],15).group,4,'legacy key resolves corrected state');
                const oldReplay=scope.updateSRStateForSession(next,[{type:bucket,key:old,firstAttempt:true}],15,'next');
                assert.equal(oldReplay[bucket][canonical].interval,16,'old resumed prompt not credited twice');
                assert.equal(oldReplay[bucket][old].lastSession,5,'old resumed prompt not rewritten');
                assert.equal(scope.getSRPriority(canonical,{},15,new Set([old])).group,0,'legacy in-session failure preserved');
            } else {
                assert.equal(old,"where's the bag? | the bag is on the desk.",'only deliberate earlier review retains old independent key');
            }
            const newer={...next[bucket],[old]:fail(16,'other')};
            assert.equal(scope.getSRPriority(canonical,newer,17).group,1,'newer old failure wins');
            assert.equal(scope.getSRPriority(canonical,{...newer,[canonical]:success(16,8,'canonical')},17).group,4,'canonical wins ties');
        }
    }
});

test('three previously undersized boards have three distinct same-page pairs through the real course selector',()=>{
    const {scope,content} = registry();
    for(const [book,unit,page] of [['PU2','6','72'],['PU3','1','9'],['PU3','3','31']]) {
        const source=content[book][unit][page].sentencePairs;
        assert.equal(source.length,3);
        const keyed=new Set(source.map(scope.itemKey));
        assert.equal(keyed.size,3);
        for(let i=0;i<10;i++){
            const entries=scope.NonSpellingContent.buildPool(book,unit,page,{pageOnly:true}).entries;
            const boards=entries.filter(e=>e.item.type==='sentence-match');
            assert.equal(boards.length,1);
            assert.equal(boards[0].item.pairs.length,3);
            assert(boards[0].item.pairs.every(p=>keyed.has(scope.itemKey(p))));
        }
    }
});

for(const delivery of ['legacy','grouped']) test(delivery+': M11 is impossible to submit blank or wrong and solvable for a + look in both Study and Game widget presentations',async t=>{
    const user={...profile('audit-m11'),book:'Think1',unit:'9',page:'84'};
    const {page,url}=await fixture(t,async(route,u)=>{
        if(!u.pathname.endsWith('/login'))return false;
        await route.fulfill({json:{...user,fullName:user.name,token:'fixture'}});
        return true;
    });
    await page.addInitScript(data=>localStorage.setItem('savedUsers',JSON.stringify([data])),user);
    await page.goto(delivery==='legacy'?url+'&lessons=legacy':url);
    await page.locator('#profile-list').getByText('audit-m11',{exact:true}).tap();
    await page.waitForFunction(()=>window.NonSpellingContent&&window.NonSpellingWidget&&
        NonSpellingContent.buildPool('Think1','9','84',{pageOnly:true}).entries.some(e=>e.item.id==='M11'));
    const outcomes=await page.evaluate(()=>{
        const item=NonSpellingContent.buildPool('Think1','9','84',{pageOnly:true}).entries.find(e=>e.item.id==='M11').item;
        if(item.prefixes[0] !== '') throw Error('wrong authored prefix '+JSON.stringify(item));
        const root=document.createElement('section');document.body.append(root);
        const results=[];
        for(const presentation of ['study','game']){
            const mount=()=>NonSpellingWidget.mount(root,item,{presentation});
            const check=()=>root.querySelector('#check').click();
            const snapshot=()=>({solved:NonSpellingWidget.getState().solved,feedback:root.querySelector('#feedback').textContent});
            const click=selector=>{
                const node=root.querySelector(selector);
                if(!node) throw Error('Missing '+selector+' in '+presentation+' '+JSON.stringify(NonSpellingWidget.getState()));
                node.click();
            };
            const enter=(index,letters)=>{click('[data-box="'+index+'"]');
                for(const l of letters)click('[data-letter="'+l+'"]');};
            mount();check();const blank=snapshot();
            enter(0,'k');enter(1,'ook');check();const wrong=snapshot();
            click('#clear');enter(0,'a');enter(1,'ook');check();const correct=snapshot();NonSpellingWidget.destroy();
            results.push({presentation,key:item.key,blank,wrong,correct});
        }
        root.remove();return results;
    });
    for(const outcome of outcomes) {
        assert.equal(outcome.key,'non-spelling:missing-word:think1:9:84:m11');
        assert.equal(outcome.blank.solved,false,outcome.presentation+' blank must not pass');
        assert.equal(outcome.wrong.solved,false,outcome.presentation+' wrong must not pass');
        assert.equal(outcome.correct.solved,true,outcome.presentation+' correct answer must pass: '+JSON.stringify(outcome));
    }
});
