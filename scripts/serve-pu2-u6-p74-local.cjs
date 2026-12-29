"use strict";
// Loopback-only fixture: uses the real catalog, reader and Study runtime
// against a generated student, with no network connection to classroom APIs.
const http=require("node:http"), fs=require("node:fs"), path=require("node:path");
const root=path.resolve(__dirname,"..");
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".webp":"image/webp",".mp3":"audio/mpeg",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml",".woff2":"font/woff2",".wasm":"application/wasm"};
const fixture=`
window.addEventListener("DOMContentLoaded",()=>{
 const now=Date.now();
 if(navigator.geolocation) navigator.geolocation.getCurrentPosition=()=>{};
 if(window.AdaptiveSpeech) AdaptiveSpeech.enabled=false;
 if(window.HWRecognition) HWRecognition.load=()=>Promise.resolve();
 resetInMemorySessionState();
 authActiveUser={id:"pu2-u6-p74-local-fixture",name:"Local preview",role:"student",book:"PU2",unit:"6",page:"47",
   avatar:"🍎",previewAssignments:["pu2-u6-p74"],previewNotes:{},sessionCount:0,srState:{vocab:{},sentences:{},sentencePairs:{}},analytics:[],
   targets:[{startTime:new Date(now-86400000).toISOString(),endTime:new Date(now+86400000).toISOString(),targetSessions:3}]};
 isTestMode=false;window.__pu2LocalSaves=[];
 apiFetch=async(url,options={})=>{
   const body=typeof options.body==="string"?JSON.parse(options.body):{};
   window.__pu2LocalSaves.push({url,body});
   return {ok:true,status:200,json:async()=>({addedEventIds:(body.events||[]).map(e=>e.eventId),duplicateEventIds:[],srSeq:body.srSeq})};
 };
 PreviewNotes.remapPlacement(authActiveUser);
 finishLogin();
 PreviewNotes.onLogin(authActiveUser);
}, {once:true});`;
function createServer(){
 return http.createServer((req,res)=>{
  if(!["GET","HEAD"].includes(req.method)){res.writeHead(405);res.end();return;}
  let url;
  try {url=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);}catch(_){res.writeHead(400);res.end();return;}
  res.setHeader("Content-Security-Policy","connect-src 'self' blob: data:; frame-src 'self'; object-src 'none'");
  res.setHeader("Cache-Control","no-store");
  const search=new URL(req.url,"http://127.0.0.1").searchParams;
  const requested=search.get("page");
  const pu1Lesson=url.includes('pu1-u8-p98')?'pu1-u8-p98':url.includes('pu1-u8-p100')?'pu1-u8-p100':null;
  const lesson=pu1Lesson||'pu2-u6-p74';
  const pages=pu1Lesson?['97','98','100']:['72','74'];
  const n=pages.includes(requested)?requested:pu1Lesson?pu1Lesson.slice(-2)==='98'?'98':'100':'74';
  const fixtureRoute='/_'+lesson+'-fixture.js';
  if(url===fixtureRoute){
   let script=fixture.replace('page:"47"','page:"'+n+'"').replace('pu2-u6-p74-local-fixture',lesson+'-local-fixture-'+n);
   if(pu1Lesson)script=script.replace('book:"PU2",unit:"6"','book:"PU1",unit:"8"').replace('previewAssignments:["pu2-u6-p74"]','previewAssignments:["'+lesson+'"]');
   res.writeHead(200,{"Content-Type":types[".js"]});res.end(req.method==="HEAD"?null:script);return;
  }
  if(url==="/app-config.json"){res.writeHead(200,{"Content-Type":types[".json"]});res.end("{}");return;}
  if(url==="/"||url==="/"+lesson+"-test"){
   const page=fs.readFileSync(path.join(root,"index.html"),"utf8").replace("</body>",'<script src="'+fixtureRoute+'?page='+n+'"></script></body>');
   res.writeHead(200,{"Content-Type":types[".html"]});res.end(req.method==="HEAD"?null:page);return;
  }
  const file=path.resolve(root,"."+url);
  const candidate=path.relative(root,file);
  if(candidate.startsWith("..")||path.isAbsolute(candidate)||candidate.split(path.sep).some(s=>s.startsWith("."))){res.writeHead(403);res.end();return;}
  if(!types[path.extname(file)]||/app-config|\/api\//i.test(url)&&!url.startsWith('/api/src/functions/shared/')){res.writeHead(404);res.end();return;}
  fs.stat(file,(e,stat)=>{
   if(e||!stat.isFile()){res.writeHead(404);res.end();return;}
   const mime=types[path.extname(file)];
   const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||"");
   let start=0,end=stat.size-1,status=200;
   const headers={"Content-Type":mime,"Accept-Ranges":"bytes"};
   if(m){start=Number(m[1]);end=m[2]?Math.min(end,Number(m[2])):end;if(start>end){res.writeHead(416);res.end();return;}status=206;headers["Content-Range"]="bytes "+start+"-"+end+"/"+stat.size;}
   headers["Content-Length"]=Math.max(0,end-start+1);res.writeHead(status,headers);
   if(req.method==="HEAD"||end<start){res.end();return;}
   const stream=fs.createReadStream(file,{start,end});res.on("close",()=>stream.destroy());stream.on("error",()=>res.destroy());stream.pipe(res);
  });
 });
}
module.exports={createServer};
if(require.main===module)createServer().listen(Number(process.argv[2]||7614),"127.0.0.1",()=>console.log("http://127.0.0.1:"+(process.argv[2]||7614)+"/pu2-u6-p74-test"));
