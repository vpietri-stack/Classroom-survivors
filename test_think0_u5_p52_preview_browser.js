'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),d=require('./think0_u5_p52_notes_data');
const {chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-think0-u5-p51-p52-local.cjs');
let HOME=process.env.THINK_TEST_BASE, localServer;
const all=d.pages.flatMap(p=>p.hotspots);
assert.equal(d.pages.length,4);
assert.equal(Object.keys(d.clips).length,50);
assert.equal(all.length,50);
const voiceRows=require('./think0_u5_p52_assets/audio-sources.json'),byId=Object.fromEntries(voiceRows.map(x=>[x.id,x]));
for(const p of d.pages){
  assert.ok(fs.statSync(path.join(__dirname,d.assetBase,p.file)).size>12000);
  for(const [n,h] of p.hotspots.entries()){
    const [x,y,w,k]=h.rect;
    assert(x>=0 && y>=0 && w>0 && k>0 && x+w<=p.width && y+k<=p.height,h.clip);
    assert(d.clips[h.clip],h.clip);
    const c=d.clips[h.clip];assert.match(c.translation,/\p{Script=Han}/u);
    assert.ok(fs.statSync(path.join(__dirname,c.audio)).size>500,c.audio);
    assert.equal(byId[h.clip].text,c.text,h.clip);
    assert.ok(byId[h.clip].seconds>.18,h.clip);
    for(const prev of p.hotspots.slice(0,n)){
      const [px,py,pw,ph]=prev.rect;
      assert(x+w<=px||px+pw<=x||y+k<=py||py+ph<=y,h.clip+' overlaps '+prev.clip);
    }
  }
}
for(const id of ['chat-q1','chat-q2','chat-q3','chat-q4','short-q1','short-q3','example-check-phone','example-no-power'])assert.equal(byId[id].voice,'Tom',id);
for(const id of ['chat-a1','chat-a2','chat-a3','chat-a4','chat-final','short-q2','short-q4','example-text-friends','example-worry','example-housework'])assert.equal(byId[id].voice,'Mia',id);
(async()=>{
  if(!HOME){localServer=createServer();await new Promise((resolve,reject)=>{localServer.once('error',reject);localServer.listen(0,'127.0.0.1',resolve)});HOME='http://127.0.0.1:'+localServer.address().port;}
  const b=await chromium.launch({headless:true,channel:'msedge',args:['--mute-audio']});
  try{
    const c=await b.newContext({viewport:{width:390,height:805}});
    await c.route('**/*',r=>r.request().url().startsWith(HOME+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
    await c.addInitScript(()=>{window.__qaAudio=[];const A=window.Audio;window.Audio=function(...x){const z=new A(...x);window.__qaAudio.push(z);return z};window.Audio.prototype=A.prototype;});
    const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
    await p.goto(HOME+'/think0_u5_p52_notes.html',{waitUntil:'domcontentloaded'});
    assert.equal(await p.locator('.hotspot').count(),50);
    for(const [i,s] of d.pages.entries()){
      const im=p.locator('#page-'+(i+1)+' img');await im.scrollIntoViewIfNeeded();
      await p.waitForFunction(([i,w,h])=>{const im=document.querySelector('#page-'+i+' img');return im?.naturalWidth===w&&im?.naturalHeight===h},[i+1,s.width,s.height]);
      if(process.argv.includes('--capture'))await p.locator('#page-'+(i+1)).screenshot({path:path.join(process.env.THINK_QA_DIR||'.checks','think0-p52-mobile-'+(i+1)+'.png')});
    }
    for(const h of await p.locator('.hotspot').all()){
      const id=await h.getAttribute('data-clip'),x=d.clips[id];
      await h.evaluate(n=>n.scrollIntoView({block:'center'}));
      assert.ok(await h.evaluate(n=>{const b=n.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===n}),'hit geometry: '+id);
      const before=await p.evaluate(()=>window.__qaAudio.length);
      await h.click(); assert.equal(await p.locator('#nowPlaying').innerText(),x.text,id);
      assert.ok((await p.locator('#playerStatus').innerText()).includes(x.translation),id);
      await p.waitForFunction(n=>window.__qaAudio.slice(n).some(a=>a.currentTime>.045),before,{polling:35,timeout:8500});
    }
    await p.setViewportSize({width:1250,height:900});
    for(const h of await p.locator('.hotspot').all()){await h.evaluate(n=>n.scrollIntoView({block:'center'}));assert(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}));}
    await p.locator('#zoom').selectOption('1.5');
    await p.locator('[data-clip="chat-q2"]').click();
    assert.equal(await p.locator('#nowPlaying').innerText(),'Do you check your phone before school?');
    await p.locator('#zoom').selectOption('1');
    await p.locator('#replay').click();await p.waitForFunction(()=>window.__qaAudio.at(-1)?.currentTime>.045);
    await p.locator('#speed').selectOption('0.8');assert.equal(await p.evaluate(()=>window.__qaAudio.at(-1).playbackRate),.8);
    await p.locator('#stop').click();assert(await p.locator('#stop').isDisabled());assert.deepEqual(errors,[]);
    console.log('P52: 4 posters, 50 audio hotspots, translations and matched speaker metadata; playback, mobile and desktop geometry, zoom, replay, speed and stop passed');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>localServer?.close());
