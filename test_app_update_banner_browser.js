'use strict';
const a=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const {chromium}=require('playwright-core');
const source=fs.readFileSync('frontend_auth.js');
const current=/const APP_VERSION = '([^']+)'/.exec(source.toString())[1];
const newer='2099-12-31z';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/frontend_auth.js'){res.setHeader('Content-Type','text/javascript');return res.end(source);}
 if(u.pathname==='/version.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({version:u.searchParams.get('fixture')||current}));}
 res.setHeader('Content-Type','text/html;charset=UTF-8');
 res.end('<!doctype html><body><script>const API_BASE_URL="/api"; window.studentBoot={};</script><script src="/frontend_auth.js"></script>');
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
  const p=await b.newPage({viewport:{width:390,height:780}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  let version=current;
  await p.route('**/version.json?*',r=>r.fulfill({json:{version}}));
  await p.goto(base+'/teacher_dashboard.html?view=students#top');
  const banner=p.locator('#appUpdateBanner');
  // Capture the real watchdog's scheduled tick; keep test clocks deterministic.
  await p.evaluate(()=>{
   const old=window.setTimeout;
   window.setTimeout=(fn,ms,...args)=>ms===5000?(window.qaTick=fn,1):old(fn,ms,...args);
   startVersionWatchdog();
   window.setTimeout=old;
  });
  for(const v of [current,'2000-01-01','broken']){
   version=v;await p.evaluate(()=>window.qaTick());a.equal(await banner.count(),0);
  }
  const auth=await p.evaluate(async()=>{
   authActiveUser={id:'fixture',login:'test'};
   analyticsQueue=[{type:'exercise',eventId:'e1',ownerId:'fixture'}];
   window.persistAnalyticsQueue=()=>localStorage.setItem('banner-fixture-queue',JSON.stringify(analyticsQueue));
   const statuses=[];
   trySilentRelogin=async()=>{statuses.push('silent-login');return true;};
   apiFetch=async()=>{statuses.push('save');return new Response('',{status:401});};
   await flushAnalytics();
   return {statuses,queued:[...new Set(analyticsQueue.map(x=>x.eventId))]};
  });
  a.deepEqual(auth,{statuses:['save','silent-login','save'],queued:['e1']});
  a.match(await banner.innerText(),/\u91cd\u65b0\u767b\u5f55/);
  await banner.getByRole('button').click();
  await p.locator('#reloginPwd').waitFor();
  version=newer;await p.evaluate(()=>window.qaTick());
  a.match(await banner.innerText(),/\u73ed\u73ed\u5df2\u66f4\u65b0.*\u5237\u65b0\u9875\u9762/);
  a.equal(await p.locator('#reloginOverlay').count(),0);
  await p.evaluate(()=>{
   registerUpdateBanner('save-401');registerSaveBlockedBanner();showOfflineBanner();
   sessionStorage.setItem('csStaffSession_v1','fixture-token');
  });
  a.match(await banner.innerText(),/\u5237\u65b0\u9875\u9762/);
  await Promise.all([p.waitForURL(/_cb=\d+.*#top/),banner.getByRole('button').click()]);
  const url=new URL(p.url());a.equal(url.pathname,'/teacher_dashboard.html');a.equal(url.searchParams.get('view'),'students');
  a.equal(await p.evaluate(()=>getSessionToken()),'fixture-token');
  a.deepEqual(await p.evaluate(()=>[...new Set(JSON.parse(localStorage.getItem('banner-fixture-queue')).map(x=>x.eventId))]),['e1']);
  a.equal(await p.locator('#reloginOverlay').count(),0);
  a.deepEqual(errors,[]);
  console.log('Watchdog version drift, rejected-save sign-in, banner priority, and session-preserving refresh passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
