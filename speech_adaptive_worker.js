import {downloadVerifiedAsset, prepareAdaptiveAssets, verifiedCachedAsset} from './speech_adaptive_assets.js?v=10';
import {compactLexicon,decide,sentenceFeatures,binaryProbability} from './speech_adaptive_core.js?v=1';
import {expectedWordSimilarity} from './speech_adaptive_phonetic.js?v=1';
import {words,disposeTensors,stats} from './speech_target.js?v=2026-10-28b';
import {evidence,warmZeroContexts} from './speech_adaptive_evidence.js?v=2';
import {verifyPhonics} from './phonics_speech_evidence.js?v=3';
import {speechSegments} from './phonics_speech_segments.js?v=1';
import {
 computeKaldiFbank,
 logSoftmaxRowMajor,
 parseZipaTokens,
 wordToArpabetVariants,
 mapArpabetSeqToZipa,
 ctcViterbiAlignAndGop,
 scoreUtteranceOption1
} from './speech_option1/zipa_core.js?v=1';

const ZIPA_CACHE_NAME='speech-option1-zipa-v1';
const ZIPA_BASE=new URL('./speech_option1/zipa/',import.meta.url).href;
const TINY_WORDS=new Set(['a','an','the','to','of','in','on','at','is','it','am','are','be','do','for','or','and','but','as','by','up']);

let runtime,pipe,vad,zipaModel,assets,lexicon,zipaVocab,zipaIdToTok,contextSeconds=8,loading,zipaLoading=null;
let zipaNetworkBytes=0,zipaReusedBytes=0,zipaTotalBytes=0,zipaError='',zipaRetryAt=0;

// Finish an in-flight range, but wait before starting another while media loads.
let mediaWait, releaseMedia;
const waitForMedia = () => mediaWait;
const background = new URL(location.href).searchParams.has('background')
 ? { beforeNetwork: waitForMedia, concurrency: 1, priority: 'low' } : {};

async function fetchZipaMetadata(name, parse) {
 await waitForMedia();
 const url = new URL(name, ZIPA_BASE);
 const controller = new AbortController();
 const timer = setTimeout(() => controller.abort(), 25000);
 try {
  const response = await fetch(url, { signal: controller.signal, cache: 'no-cache', ...(background.priority ? { priority: background.priority } : {}) });
  if (!response.ok) throw Error('Could not load ' + name + ' (HTTP ' + response.status + ')');
  return await parse(response);
 } finally {
  clearTimeout(timer);
 }
}

async function downloadZipaChunked() {
 let cache;
 try { cache = await caches.open(ZIPA_CACHE_NAME); } catch (_) {}
 const [manifest, tokens] = await Promise.all([
  fetchZipaMetadata('manifest.json?v=2', response => response.json()),
  fetchZipaMetadata('tokens.txt?v=1', response => response.text())
 ]);
 const chunkBytes = 1024 * 1024;
 if (manifest.schema !== 1 || manifest.chunkBytes !== chunkBytes || !Array.isArray(manifest.parts)
   || manifest.parts.length !== 4 || manifest.parts.some((part, index) =>
     part.name !== `model.w8.part${index}.bin` || !Number.isSafeInteger(part.bytes)
     || part.bytes < 1 || part.bytes > 20 * chunkBytes
     || !Array.isArray(part.chunks) || part.chunks.length !== Math.ceil(part.bytes / chunkBytes))
   || manifest.parts.reduce((sum, part) => sum + part.bytes, 0) !== manifest.totalBytes) {
  throw Error('Sound grader file list is out of date');
 }

 const { vocab, idToTok } = parseZipaTokens(tokens);
 const bytes = new Uint8Array(manifest.totalBytes);
 let networkBytes = 0, reusedBytes = 0, offset = 0, verified = 0, lastPct = 0;
 function progress(length) {
  verified += length;
  const pct = Math.min(99, Math.floor(100 * verified / manifest.totalBytes));
  if (pct >= lastPct + 5) {
   lastPct = pct;
   postMessage({graderState:'loading', graderPct:pct});
  }
 }
 for (const part of manifest.parts) {
  const oldCacheKey = new URL(part.sha256 + '/' + part.name, ZIPA_BASE).href;
  let data;
  try {
   const saved = await cache?.match(oldCacheKey);
   if (saved) data = await verifiedCachedAsset(await saved.arrayBuffer(), part);
  } catch (_) {}

  if (data) { reusedBytes += data.byteLength; progress(data.byteLength); }
  else data = await downloadVerifiedAsset({ ...part, url: 'speech_option1/zipa/' + part.name }, {
   cache, cacheBase: ZIPA_BASE, chunkBytes, timeoutMs: 45000, ...background,
   onNetworkBytes: length => { networkBytes += length; },
   onSegment: (length, reused) => { if (reused) reusedBytes += length; progress(length); }
  });
  bytes.set(data, offset);
  offset += data.byteLength;
 }
 zipaVocab = vocab;
 zipaIdToTok = idToTok;
 return { bytes, networkBytes, reusedBytes, totalBytes: manifest.totalBytes };
}

function ensureZipa(){
 if(zipaModel)return Promise.resolve(zipaModel);
 if(zipaLoading)return zipaLoading;
 zipaLoading=(async()=>{
  let zipaBytesRef=null;
  try{
   postMessage({graderState:'loading',graderPct:0,log:'Preparing the sound grader in the background…'});
   const zipaAsset=await downloadZipaChunked();
   zipaNetworkBytes=zipaAsset.networkBytes;zipaReusedBytes=zipaAsset.reusedBytes;zipaTotalBytes=zipaAsset.totalBytes;
   zipaBytesRef=zipaAsset.bytes;
   postMessage({graderState:'preparing',graderPct:99});
   do {
    await waitForMedia();
    if (busy) await new Promise(r=>setTimeout(r,150));
   } while (busy || mediaWait);
   const originalFetch=self.fetch.bind(self);
   self.fetch=(input,init)=>{
    const url=typeof input==='string'?input:input instanceof URL?input.href:input.url,path=url.split('?')[0];
    if(path.endsWith('/models/zipa-w8/config.json'))return Promise.resolve(new Response('{"model_type":"silero_vad","architectures":["PreTrainedModel"]}',{headers:{'Content-Type':'application/json'}}));
    if(path.endsWith('/models/zipa-w8/onnx/model.onnx')&&zipaBytesRef)return Promise.resolve(new Response(zipaBytesRef,{headers:{'Content-Type':'application/octet-stream'}}));
    return originalFetch(input,init);
   };
   try{
    zipaModel=await runtime.AutoModel.from_pretrained('zipa-w8',{device:'wasm',dtype:'fp32'});
    zipaError='';
    postMessage({graderState:'ready',graderPct:100,networkBytes:zipaNetworkBytes,reusedBytes:zipaReusedBytes,log:'Sound grader ready (stars & 3-color active)'});
    return zipaModel;
   }finally{
    zipaBytesRef=null;
    self.fetch=originalFetch;
   }
  }catch(err){
   zipaModel=null;
   zipaRetryAt=Date.now()+30000;
   zipaError=String(err?.message||err).slice(0,200);
   postMessage({graderState:'error',log:'Sound grader paused: '+zipaError});
   return null;
  }finally{
   zipaBytesRef=null;
   zipaLoading=null;
  }
 })();
 return zipaLoading;
}

async function load(id){
 if(pipe&&vad)return;if(loading)return loading;
 loading=(async()=>{
  const preferLocal=new URL(location.href).searchParams.has('local');
  assets=await prepareAdaptiveAssets(p=>postMessage({id,...p}),{preferLocal,...background});
  await waitForMedia();
  const originalFetch=self.fetch.bind(self);
  self.fetch=(input,init)=>{
   const url=typeof input==='string'?input:input instanceof URL?input.href:input.url,path=url.split('?')[0];
   let key;
   if(path.startsWith(assets.whisperBase))key='whisper/'+path.slice(assets.whisperBase.length);
   else if(path.endsWith('/ort-wasm-simd-threaded.jsep.wasm'))key='runtime/ort-wasm-simd-threaded.jsep.wasm';
   else if(path===assets.vadBase+'config.json')return Promise.resolve(new Response('{"model_type":"silero_vad","architectures":["PreTrainedModel"]}',{headers:{'Content-Type':'application/json'}}));
   else if(path===assets.vadBase+'onnx/model.onnx')key='silero_vad_v5.onnx';
   if(key&&assets.buffers.has(key))return Promise.resolve(new Response(assets.buffers.get(key),{headers:{'Content-Type':path.endsWith('.wasm')?'application/wasm':path.endsWith('.json')?'application/json':'application/octet-stream'}}));
   return originalFetch(input,init);
  };
  try{
   const base=new URL('./lib/',import.meta.url).href;
   postMessage({id,log:'Speech files are ready. Starting the local speech engine…',progress:92});
   runtime=await import(base+'transformers.min.js?v=4');
   const {env}=runtime;env.allowLocalModels=true;env.allowRemoteModels=false;env.useBrowserCache=false;env.localModelPath=new URL('./models/',import.meta.url).href;env.backends.onnx.wasm.wasmPaths=base+'wasm/';env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
   postMessage({id,log:'Preparing the local speech checks…',progress:94});
   pipe=await runtime.pipeline('automatic-speech-recognition','whisper-tiny.en',{device:'wasm',dtype:'q8'});
   const original=pipe.processor,wrapped=async(audio,...args)=>{const f=await original(audio,...args),x=f.input_features,n=x.dims[2],frames=Math.min(n,Math.max(contextSeconds*100,Math.ceil((audio.length/16000+.25)*2)*50));if(frames<n){const data=new Float32Array(x.dims[1]*frames);for(let j=0;j<x.dims[1];j++)data.set(x.data.subarray(j*n,j*n+frames),j*frames);f.input_features=new runtime.Tensor('float32',data,[1,x.dims[1],frames]);x.dispose();}return f;};
   Object.assign(wrapped,original);wrapped.feature_extractor=original.feature_extractor;pipe.processor=wrapped;
   vad=await runtime.AutoModel.from_pretrained('silero-vad-v5',{device:'wasm',dtype:'fp32'});lexicon=compactLexicon(assets.lexicon);
   if(assets.calibration.id!==assets.config.id)throw Error('Speech configuration mismatch');
   assets.buffers.clear();
   postMessage({id,log:'Warming up the word and sentence checks…',progress:97});
   await warmZeroContexts(pipe,runtime,[assets.config.word.contextMinimumSec,assets.config.sentence.contextMinimumSec],seconds=>{contextSeconds=seconds;});
  }finally{
   assets.buffers.clear();self.fetch=originalFetch;
  }
 })();try{await loading;}catch(e){loading=null;throw e;}
}

async function speechPresence(audio){
 const Tensor=runtime.Tensor,sr=new Tensor('int64',BigInt64Array.from([16000n]),[]);let state=new Tensor('float32',new Float32Array(256),[2,1,128]),context=new Float32Array(64);const scores=[];
 try{for(let i=0;i<audio.length+4096;i+=512){const frame=new Float32Array(576);frame.set(context);frame.set(audio.subarray(i,Math.min(audio.length,i+512)),64);context=frame.slice(-64);const input=new Tensor('float32',frame,[1,576]);let out;try{out=await vad.sessions.model.run({input:input.ort_tensor,state:state.ort_tensor,sr:sr.ort_tensor});state.dispose();state=new Tensor(out.stateN);const probability=new Tensor(out.output);scores.push(probability.data[0]);probability.dispose();}finally{input.dispose();}}return scores;}finally{state.dispose();sr.dispose();}
}

async function runZipaForward(audio){
 const pad=3200; // 200ms leading & trailing zero padding so first/last sounds are not clipped
 const pcm=new Float32Array(audio.length+pad*2);
 pcm.set(audio,pad);
 const fb=computeKaldiFbank(pcm);
 const Tensor=runtime.Tensor;
 const x=new Tensor('float32',fb.data,[1,fb.numFrames,80]);
 const xLens=new Tensor('int64',BigInt64Array.from([BigInt(fb.numFrames)]),[1]);
 let out;
 try{
  out=await zipaModel.sessions.model.run({x:x.ort_tensor,x_lens:xLens.ort_tensor});
  const lpTensor=out.log_probs||Object.values(out)[0];
  const T=lpTensor.dims[1],V=lpTensor.dims[2];
  return {logProbs:logSoftmaxRowMajor(lpTensor.data,T,V),T,V};
 }finally{x.dispose();xLens.dispose();if(out)disposeTensors(out);}
}

let busy=false;
self.onmessage=async e=>{
 const {id,action,audio,target,assessmentProfile}=e.data;
 if (action === 'media-priority') {
  if (e.data.held && !mediaWait) mediaWait = new Promise(resolve => { releaseMedia = resolve; });
  if (!e.data.held && mediaWait) {
   mediaWait = null;
   releaseMedia();
   releaseMedia = null;
  }
  return;
 }
 if(busy){postMessage({id,error:'A recording is already being checked'});return;}
 busy=true;
 try{
  await load(id);
  if(action==='load'){
   if(e.data.waitForZipa){busy=false;await ensureZipa();}
   else if(!e.data.deferGrader){void ensureZipa();}
   postMessage({id,ready:true,assetBytes:assets.total+zipaTotalBytes,networkBytes:assets.networkBytes+zipaNetworkBytes,reusedBytes:assets.reusedBytes+zipaReusedBytes,configuration:assets.config.id,zipaReady:Boolean(zipaModel),zipaError});
   return;
  }
  const targetWords=words(target||'');
  if(!(audio instanceof Float32Array)||!targetWords.length||targetWords.length>40||audio.some(x=>!Number.isFinite(x)))throw Error('Choose a short English word or sentence');
  // A real assessment, not a speculative recognizer warm-up, is the
  // first evidence the optional grader will be used. Start it after this
  // turn's recognition work, without delaying delivery of the result.
  const audioStats=stats(audio),started=performance.now();
  const neutral=()=>({status:'unassessed',targetWords:targetWords.map(w=>({text:w.text,heardClear:false,basis:null})),transcript:'',pronunciation:{hasSpeech:false,overall:0,stars:0,headline:''},audioStats,totalMs:performance.now()-started});
  if(audioStats.seconds<assets.config.audio.minimumSeconds||audioStats.seconds>assets.config.audio.maximumSeconds){postMessage({id,...neutral()});return;}
  const vadScores=await speechPresence(audio);
  if(Math.max(...vadScores)<assets.config.vad.thresholdMax){postMessage({id,...neutral(),vadMax:Math.max(...vadScores)});return;}
  const isWord=targetWords.length===1;
  contextSeconds=isWord?assets.config.word.contextMinimumSec:assets.config.sentence.contextMinimumSec;
  const phonicsProfile=assessmentProfile==='phonics1'||assessmentProfile==='phonics1-initial';
  const generationOptions=phonicsProfile?{repetition_penalty:1.2,no_repeat_ngram_size:3}:{};
  const maximumTokens=isWord?assets.config.generation.maxWordTokens:assets.config.generation.maxSentenceTokens;
  let result=await evidence(pipe,runtime,audio,target,[],maximumTokens,generationOptions),targetResult=decide(result,vadScores,lexicon,assets.calibration,assets.config);
  const initials=text=>words(text).map(w=>({text:w.normal,phones:[...new Set((lexicon[w.normal]||[]).map(p=>p[0]))]}));
  let phonicsInitials=phonicsProfile?initials(result.transcript):undefined,phonicsAlternatives,phonicsSoundUnassessed=false,phonicsWordTranscript,phonicsWordInitials;
  if(phonicsProfile){
   if(assessmentProfile==='phonics1-initial'&&targetWords.length===3){
    const spans=speechSegments(audio,12),last=spans.at(-1);
    if(last){const decoded=await pipe(audio.slice(last.start,last.end),{...generationOptions,max_new_tokens:16});phonicsWordTranscript=decoded.text;phonicsWordInitials=initials(decoded.text);}
   }
   const inspect=(r,t)=>verifyPhonics({text:r.transcript,targetWords:t,targetStatus:'checked',phonicsInitials:initials(r.transcript),phonicsWordTranscript,phonicsWordInitials},audio,target,assessmentProfile==='phonics1-initial');
   const primary=inspect(result,targetResult);
   if(!primary.targetWords.every(w=>w.heardClear)){
    const alternate=await evidence(pipe,runtime,audio,target,[],maximumTokens,{repetition_penalty:1.05,no_repeat_ngram_size:6}),alternateTargets=decide(alternate,vadScores,lexicon,assets.calibration,assets.config),secondary=inspect(alternate,alternateTargets);
    phonicsAlternatives=[result.transcript,alternate.transcript];
    if(secondary.targetWords.filter(w=>w.heardClear).length>primary.targetWords.filter(w=>w.heardClear).length){result=alternate;targetResult=alternateTargets;phonicsInitials=initials(result.transcript);}
   }
   const chosen=inspect(result,targetResult),heard=words(result.transcript.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g,' ').replace(/[-–—]/g,' '));
   if(targetWords.length===3&&chosen.targetWords[0].heardClear&&!chosen.targetWords[1].heardClear&&chosen.targetWords[2].heardClear&&heard.length>=2){
    const spans=speechSegments(audio);
    for(const span of spans.slice(1,-1)){
     if(span.end-span.start>16000)continue;
     for(const options of [generationOptions,{repetition_penalty:1.05,no_repeat_ngram_size:6}]){
      const decoded=await pipe(audio.slice(span.start,span.end),{...options,max_new_tokens:12});
      const candidate={...result,transcript:heard[0].text+' '+decoded.text+' '+heard.slice(1).map(w=>w.text).join(' ')};
      if(inspect(candidate,targetResult).targetWords.every(w=>w.heardClear)){
       phonicsAlternatives||=[];phonicsAlternatives.push(candidate.transcript);result=candidate;phonicsInitials=initials(result.transcript);break;
      }
     }
     if(inspect(result,targetResult).targetWords.every(w=>w.heardClear))break;
    }
    const final=inspect(result,targetResult);
    phonicsSoundUnassessed=assessmentProfile==='phonics1-initial'&&spans.length>=3&&final.targetWords[0].heardClear&&!final.targetWords[1].heardClear&&final.targetWords[2].heardClear;
   }
   if(assessmentProfile==='phonics1-initial'&&targetWords.length===5){
    const final=inspect(result,targetResult);
    if(final.targetWords.slice(0,2).every(w=>w.heardClear)&&!final.targetWords.slice(2).every(w=>w.heardClear)&&speechSegments(audio).length>=3)phonicsSoundUnassessed=true;
   }
  }
  let pronunciation=null,zipaAssessError='';
  if(zipaModel&&zipaIdToTok){
   try{
    let whisperWordProbs;
    if(isWord){
     const sim=expectedWordSimilarity(targetWords[0].text,result.transcript,lexicon);
     const baseP=Math.max(sim.exact?0.99:0,sim.phone||0,targetResult[0]?.heardClear?0.85:0.15);
     whisperWordProbs=[{prob:baseP,heardClear:Boolean(targetResult[0]?.heardClear)}];
    }else{
     const feats=sentenceFeatures(result,vadScores,lexicon);
     whisperWordProbs=feats.map((fv,idx)=>({prob:binaryProbability(assets.calibration,fv),heardClear:Boolean(targetResult[idx]?.heardClear)}));
    }
    const {logProbs,T,V}=await runZipaForward(audio);
    const wordVariantsList=targetWords.map(tw=>wordToArpabetVariants(tw.text,lexicon).slice(0,4).map(seq=>mapArpabetSeqToZipa(seq,zipaVocab,true)));
    const zipaRes=ctcViterbiAlignAndGop(logProbs,T,V,wordVariantsList,0,[0,1,2,3],[0,3]);
    pronunciation=scoreUtteranceOption1({targetWords,whisperWords:whisperWordProbs,vadScores,zipaRes,idToTok:zipaIdToTok,audioSeconds:audioStats.seconds});
    targetResult=targetResult.map((w,i)=>{
     const pw=pronunciation.words[i];
     if(!pw)return w;
     const grade=w.heardClear?(pw.score>=72?'green':'yellow'):(pw.score>=42?'yellow':'red');
     pw.grade=grade;
     pw.color=grade==='green'?'green':grade==='yellow'?'amber':'coral';
     return {...w,score:pw.score,grade,tip:pw.tip||''};
    });
    const redWords=targetResult.filter(w=>w.grade==='red');
    const yellowWords=targetResult.filter(w=>w.grade==='yellow');
    const greenOrYellow=targetResult.length-redWords.length;
    const oneTinyYellowOk=targetResult.length>=4&&redWords.length===0&&yellowWords.length===1
     &&TINY_WORDS.has(String(yellowWords[0].text||'').toLowerCase().replace(/[^a-z']/g,''))
     &&pronunciation.overall>=80;
    pronunciation.stars=(redWords.length===0&&(yellowWords.length===0||oneTinyYellowOk))
     ?3
     :((pronunciation.overall>=55||(greenOrYellow*2>=targetResult.length&&redWords.length<targetResult.length))?2:1);
   }catch(err){pronunciation=null;zipaAssessError=String(err?.message||err).slice(0,200);}
  }
  postMessage({id,status:'checked',targetWords:targetResult,transcript:result.transcript,pronunciation,zipaError,zipaAssessError,phonicsInitials,phonicsWordTranscript,phonicsWordInitials,phonicsAlternatives,phonicsSoundUnassessed,audioStats,totalMs:performance.now()-started,contextMinimumSec:contextSeconds,vadMax:Math.max(...vadScores),sharedEncoderVerified:result.sharedEncoderVerifiedByRunCount,configuration:assets.config.id});
 }catch(e){postMessage({id,error:String(e.message||e).slice(0,400)});}
 finally{
  busy=false;
  if(action==='assess' && audio instanceof Float32Array && audio.length &&
     pipe && vad && !zipaModel && !zipaLoading && Date.now()>=zipaRetryAt) void ensureZipa();
 }
};
