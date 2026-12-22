// Synthetic browser + in-memory rollout. No live API, speech files or credentials.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const path = require('node:path');
const compat = require('./api/src/functions/shared/compatibility');

async function exerciseRollout(sample) {
    const ids = ['one','two','three','four','five'];
    let plan = { id:'rollout', _etag:'before', phase:'pilot', trial:'old',
        pilot:ids, excluded:['out'], endsAt:new Date(0).toISOString() };
    const earlier = ids.map(studentId => ({studentId,stage:2,sample:{practiceSeen:true}}));
    const saved = new Map();
    const db = {
        item(id,pk) { return {
            read:async()=>({resource:id === 'rollout' ? plan : saved.get(pk+'/'+id)}),
            replace:async(doc,opts)=>{ assert.equal(opts.accessCondition.condition,plan._etag);plan={...doc,_etag:'new'}; }
        }; },
        items:{
            query:()=>({fetchAll:async()=>({resources:earlier})}),
            create:async doc=>{const key=doc.studentId+'/'+doc.id;if(saved.has(key))throw {code:409};saved.set(key,doc);}
        }
    };
    const send = (sub,body,role='student') => compat.handle(db,{method:'POST',text:async()=>JSON.stringify(body)},{role,sub});
    const expand = {action:'expand',reviewed:true,revision:'before'};
    assert.equal((await send('one',expand,'teacher')).status,403);
    assert.equal((await send('one',expand)).jsonBody.accepted,false);
    earlier[4].stage=1;
    assert.equal((await send('admin',expand,'admin')).status,409);
    earlier[4].stage=2;
    assert.equal((await send('admin',expand,'admin')).status,200);
    assert.equal(Date.parse(plan.endsAt)-Date.parse(plan.startedAt),14*86400000);
    assert.notEqual(plan.trial,'old');
    assert.equal(compat.studentConfig(plan,'out'),null);
    assert.equal(compat.studentConfig(plan,'new',1),null);
    assert(compat.studentConfig(plan,'new',2));
    assert.equal((await compat.expandReviewedPilot(db,'before')).status,409);
    const body={trial:plan.trial,day:new Date(Date.now()+28800000).toISOString().slice(0,10),
        stage:1,browserId:'a'.repeat(24),sample:{...sample,transcript:'discard',url:'discard',audio:'discard'}};
    assert.equal((await send('out',body)).jsonBody.accepted,false);
    assert.equal((await send('new',{...body,trial:'old'})).jsonBody.accepted,false);
    assert.equal((await send('new',body)).jsonBody.accepted,true);
    body.stage=2;
    for(let i=0;i<2;i++)assert.equal((await send('new',body)).jsonBody.accepted,true);
    assert.equal(saved.size,2);
    const stored=[...saved.values()][1];
    assert(!JSON.stringify(stored).includes('discard"'));
    assert.equal(stored.ttl,14*86400);
    for(const key of Object.keys(sample))assert.deepEqual(stored.sample[key],sample[key],key);
    plan.endsAt=new Date(0).toISOString();
    assert.equal((await send('new',body)).jsonBody.accepted,false);
}

(async()=>{
    const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    try {
        const page=await browser.newPage();
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',route=>{
            const name=new URL(route.request().url()).pathname.slice(1);
            if(!name)return route.fulfill({contentType:'text/html',body:'<div id="step-greeting">Hello</div>'});
            if(!/^(compatibility[_a-z]*|speech_adaptive_app|client_diagnostics)\.(html|js|css)$/.test(name))return route.abort();
            return route.fulfill({path:path.join(__dirname,name)});
        });
        await page.goto('http://localhost:8888/compatibility.html');
        await page.getByText('Check this browser').click({timeout:5000});
        await page.waitForSelector('#compatPreview .cp-grid',{timeout:5000});
        assert.equal(await page.locator('.cp-coverage > div').count(),4);
        await page.goto('http://localhost:8888/');
        await page.evaluate(()=>{
            window.SPEECH_PRACTICE_ENABLED=true;
            window.authActiveUser={id:'synthetic'};
            window.studentLoginTimings={signInMs:200,greetingMs:30,startupMs:230,startupVisibleMs:210,startupHiddenMs:20};
            window.Worker=class {
                constructor(){window.worker=this}
                postMessage(msg){if(msg.action==='load')queueMicrotask(()=>this.onmessage({data:{id:msg.id,ready:true,networkBytes:4096,reusedBytes:8192}}))}
                terminate(){}
            };
        });
        await page.addScriptTag({url:'/speech_adaptive_app.js'});
        await page.evaluate(()=>AdaptiveSpeech.load());
        await page.addScriptTag({url:'/client_diagnostics.js'});
        await page.evaluate(async()=>{
            const {inspect,observe}=await import('/compatibility_probe.js?v=2');
            window.results=[];
            const real=navigator.userAgent;
            for(const ua of ['Android 11; T1; wv) MQQBrowser/6 MicroMessenger/8','Windows NT OpenHarmony 7 ArkWeb/7 HuaweiBrowser/8','Android 13; wv) Chrome/119','Android 12 Quark/7','Android 12 MQQBrowser/12','Android 13 HeyTapBrowser/15','Android 11 MiuiBrowser/16','Android 11 VivoBrowser/9','Android 12 UCBrowser/15','Android 12 baiduboxapp/9']){
                Object.defineProperty(navigator,'userAgent',{value:ua,configurable:true});
                const s=await inspect(()=>false);
                results.push([s.browser,s.t1,s.desktopHint]);
            }
            Object.defineProperty(navigator,'userAgent',{value:real,configurable:true});
            window.rows=[];
            const plan={owner:'synthetic',trial:'trial',endsAt:new Date(Date.now()+60000).toISOString()};
            const key='csCompat_v1_synthetic';
            localStorage.setItem(key,JSON.stringify({day:'earlier',trial:'trial',browserId:'b'.repeat(24),stage:2,graphics:'WebGL 2'}));
            window.BanBanCompatibility=observe(plan,()=>true,async body=>{rows.push(JSON.parse(JSON.stringify(body)));return {accepted:true}},()=>{});
            worker.onmessage({data:{graderState:'loading',graderPct:0}});
            worker.onmessage({data:{graderState:'ready',networkBytes:3072,reusedBytes:1024}});
            ClientDiagnostics.network('/api/saveAnalytics?secret=no',503,302);
            ClientDiagnostics.network('/api/updateStudent',429,80);
            BanBanCompatibility.speechIssue('micBlocked');
            BanBanCompatibility.speechFailure('assess',true);
            BanBanCompatibility.assessment(400,'checked');
        });
        await page.waitForFunction(()=>rows.length===1,null,{timeout:11000});
        await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
        await page.waitForFunction(()=>rows.length===2,null,{timeout:3000});
        const {sample,labels,other}=await page.evaluate(()=>{
            window.authActiveUser={id:'different'};
            return {sample:rows[1].sample,labels:results,other:AdaptiveSpeech.loadMetrics()};
        });
        assert.deepEqual(labels.map(x=>x[0]),['WeChat','Huawei','WebView','Quark','QQ','OPPO','Xiaomi','Vivo','UC','Baidu']);
        assert(labels[0][1] && labels[1][2]);
        assert.equal(other.speechLoadMs,undefined);
        for(const [key,value] of Object.entries({speechNetworkKB:4,speechCachedKB:8,graderNetworkKB:3,graderCachedKB:1,
            saveFailures:1,profileFailures:1,throttled:1,serverErrors:1,micBlocked:1,workerTimeouts:1,speechChecks:1,
            graphicsCached:true,sameVisit:true,probeVersion:2,graphics:'WebGL 2'}))assert.equal(sample[key],value,key);
        assert(sample.frameSamples>0&&sample.frameSamples<=120);
        assert.deepEqual(errors,[]);
        await exerciseRollout(sample);
        console.log('PASS compatibility browser coverage, startup, early speech, frame sampling, cached WebGL, privacy, account isolation and 14-day rollout');
    } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
