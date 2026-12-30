"use strict";
// Loopback-only fixture: uses the real catalog, reader and Study runtime
// against a generated student, with no network connection to classroom APIs.
const http=require("node:http"), fs=require("node:fs"), path=require("node:path");
const root=path.resolve(__dirname,"..");
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".webp":"image/webp",".mp3":"audio/mpeg",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml",".woff2":"font/woff2",".wasm":"application/wasm",".bin":"application/octet-stream"};
const fixture=`
window.addEventListener("DOMContentLoaded",()=>{
 const now=Date.now();
 const noteId=location.pathname==="/think1-u10-p96-test"?"think1-u10-town-forum":"think1-u10-p97";
 if(navigator.geolocation) navigator.geolocation.getCurrentPosition=()=>{};
 if(window.AdaptiveSpeech) AdaptiveSpeech.enabled=false;
 if(window.HWRecognition) HWRecognition.load=()=>Promise.resolve();
 resetInMemorySessionState();
 authActiveUser={id:"think1-u10-p97-local-fixture",name:"Local preview",role:"student",book:"Think1",unit:"10",page:"94",
   avatar:"🍎",previewAssignments:[noteId],previewNotes:{},sessionCount:0,srState:{vocab:{},sentences:{},sentencePairs:{}},analytics:[],
   targets:[{startTime:new Date(now-86400000).toISOString(),endTime:new Date(now+86400000).toISOString(),targetSessions:3}]};
 isTestMode=false;window.__think1U10LocalSaves=[];
 apiFetch=async(url,options={})=>{
   const body=typeof options.body==="string"?JSON.parse(options.body):{};
   window.__think1U10LocalSaves.push({url,body});
   return {ok:true,status:200,json:async()=>({addedEventIds:(body.events||[]).map(e=>e.eventId),duplicateEventIds:[],srSeq:body.srSeq})};
 };
 PreviewNotes.remapPlacement(authActiveUser);
 finishLogin();
 if(location.pathname==="/think1-u10-p97-test"||location.pathname==="/think1-u10-p96-test") PreviewNotes.openNote(noteId,false,{view:"unit",book:"Think1",unit:"10"});
}, {once:true});`;
function createServer(){
 return http.createServer((req,res)=>{
  if(!["GET","HEAD"].includes(req.method)){res.writeHead(405);res.end();return;}
  let url;
  try {url=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);}catch(_){res.writeHead(400);res.end();return;}
  res.setHeader("Content-Security-Policy","connect-src 'self' blob: data:; frame-src 'self'; object-src 'none'");
  res.setHeader("Cache-Control","no-store");
  if(url==="/_think1-u10-p97-fixture.js"){
   const script=fixture;
   res.writeHead(200,{"Content-Type":types[".js"]});res.end(req.method==="HEAD"?null:script);return;
  }
  if(url==="/app-config.json"){res.writeHead(200,{"Content-Type":types[".json"]});res.end("{}");return;}
  if(url==="/"||url==="/think1-u10-p97-test"||url==="/think1-u10-p96-test"){
   const page=fs.readFileSync(path.join(root,"index.html"),"utf8").replace("</body>",'<script src="/_think1-u10-p97-fixture.js"></script></body>');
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
if(require.main===module)createServer().listen(Number(process.argv[2]||7636),"127.0.0.1",()=>console.log("http://127.0.0.1:"+(process.argv[2]||7636)+"/think1-u10-p97-test"));
