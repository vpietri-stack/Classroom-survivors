const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright-core'), core=require('./api/src/functions/shared/previewNotesCore.js');
const root=__dirname, route='/act3_u3_p18_notes.html';
const note=core.atPage({book:'Act3',unit:3,page:18});
assert.equal(note.reader,route.slice(1));
assert.match(note.title,/Page 19 Part 1/);
assert.equal(core.atPage({book:'Act3',unit:3,page:19}),undefined);
const mime={'.js':'text/javascript; charset=utf-8','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.mp3':'audio/mpeg','.webp':'image/webp'};
const s=http.createServer((req,res)=>{
 try{
 const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)||pathname.split('/').some(x=>x.startsWith('.'))||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const st=fs.statSync(file);res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');res.setHeader('Accept-Ranges','bytes');
 const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
 if(m){const start=Number(m[1]),end=m[2]?Math.min(st.size-1,Number(m[2])):st.size-1;if(start>end){res.writeHead(416);res.end();return;}
 res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+st.size,'Content-Length':end-start+1});fs.createReadStream(file,{start,end}).pipe(res);}
 else{res.setHeader('Content-Length',st.size);fs.createReadStream(file).pipe(res);}
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
(async()=>{
 if(process.argv.includes('--serve')){s.listen(8818,'127.0.0.1');return;}
 await new Promise(r=>s.listen(0,'127.0.0.1',r));let b;
 try{
 const base='http://127.0.0.1:'+s.address().port;
 b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
 for(const width of [1180,390]){
 const c=await b.newContext({viewport:{width,height:790}});
 try{
 await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await c.addInitScript(()=>{window.__started=0;const Old=window.Audio;window.Audio=function(...args){const a=new Old(...args);a.muted=true;a.addEventListener('playing',()=>window.__started++);return a};});
 const p=await c.newPage();p.setDefaultTimeout(8500);
 const errs=[];p.on('pageerror',x=>errs.push(x.message));
 await p.goto(base+route); await p.waitForFunction(()=>window.InteractiveNotesPOC?.snapshot().pageCount===4);
 const pages=p.locator('.note-page');
 for(let i=0;i<4;i++){
 const block=pages.nth(i);await block.scrollIntoViewIfNeeded();
 await p.waitForFunction(i=>{const im=document.querySelectorAll('.page-image')[i];return im?.complete&&im.naturalWidth===1200},i);
 const buttons=block.locator('.hotspot'); for(let j=0;j<await buttons.count();j++){
 const target=buttons.nth(j); const id=await target.getAttribute('data-clip');
 const count=await p.evaluate(()=>window.__started);
 await target.click();
 await p.waitForFunction(({id,count})=>window.__started>count&&window.InteractiveNotesPOC.snapshot().currentClip===id,{id,count});
 const display=await p.locator('#nowPlaying').textContent();
 assert.equal(display,await p.evaluate(id=>window.InteractiveNotesData.clips[id].text,id));
 }
 }
 assert.deepEqual(errs,[]);console.log('PASS '+width+'px: four posters and all '+await p.locator('.hotspot').count()+' taps play the correct selected audio');
 }finally{await c.close();}
 }
 }finally{if(b)await b.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
