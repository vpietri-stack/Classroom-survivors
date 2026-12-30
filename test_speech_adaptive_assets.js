const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto'),{pathToFileURL}=require('url');
(async()=>{const base='speech_assets/adaptive-20261029a/',manifest=JSON.parse(fs.readFileSync(base+'manifest.json')),dictionary=manifest.files.find(f=>f.name==='phonetic-lexicon.json'),source=fs.readFileSync('speech_adaptive_assets.js','utf8').replaceAll('import.meta.url',JSON.stringify(pathToFileURL(path.resolve('speech_adaptive_assets.js')).href)),assets=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const banban = new URL('https://banban.quest/');
const model = manifest.files.find(file => file.name === 'whisper/onnx/decoder_model_merged_quantized.onnx');
const raw = 'https://raw.githubusercontent.com/vpietri-stack/Classroom-survivors/' + model.sourceRevision + '/' + model.url;
assert.deepEqual(assets.adaptiveAssetSources(model, banban), [
  'https://gh-proxy.com/' + raw, new URL(model.url, banban).href, raw
], 'custom-domain model downloads use the pinned repository and retain both fallbacks');
const small = manifest.files[0];
assert.equal(assets.adaptiveAssetSources(small, banban)[0], new URL(small.url, banban).href);
const preview = new URL('https://vpietri-stack.github.io/Classroom-survivors-preview/');
assert.equal(assets.adaptiveAssetSources(model, preview)[0], new URL(model.url, preview).href);
assert.match(assets.adaptiveAssetSources(model, preview)[1], /githubusercontent\.com\/vpietri-stack\/Classroom-survivors-preview\//);
const local = new URL('https://localhost:8443/Classroom-survivors/');
assert.deepEqual(assets.adaptiveAssetSources(model, local), [new URL(model.url, local).href]);
assert.deepEqual(assets.adaptiveAssetSources(model.variants[0], banban), model.variants[0].urls);

const zipaManifest = JSON.parse(fs.readFileSync('speech_option1/zipa/manifest.json'));
assert.equal(zipaManifest.chunkBytes, 1024 * 1024);
const zipaPart = zipaManifest.parts[0];
const checksum = value => crypto.createHash('sha256').update(value).digest('hex');
const zipaBytes = fs.readFileSync(path.join('speech_option1/zipa', zipaPart.name));
assert.equal(zipaBytes.length, zipaPart.bytes);
assert.equal(checksum(zipaBytes), zipaPart.sha256);
assert.deepEqual(zipaPart.chunks, Array.from({ length: Math.ceil(zipaPart.bytes / zipaManifest.chunkBytes) },
  (_, index) => checksum(zipaBytes.subarray(index * zipaManifest.chunkBytes, (index + 1) * zipaManifest.chunkBytes))));

const fixture = Buffer.from('chunk-onechunk-twochunk-end');
const chunkBytes = 9;
const fixtureFile = {
  name: 'model.w8.fixture.bin', bytes: fixture.length, sha256: checksum(fixture),
  chunks: Array.from({ length: 3 }, (_, index) => checksum(fixture.subarray(index * chunkBytes, (index + 1) * chunkBytes)))
};
const segments = new Map();
const cache = {
  match: key => segments.get(key)?.clone(),
  delete: key => segments.delete(key),
  put: (key, response) => segments.set(key, response)
};
const routes = ['https://broken.test/part.bin', 'https://verified.test/part.bin'];
let interrupted = true;
const requested = [];
const fetcher = async (url, options) => {
  const [, first, last] = /^bytes=(\d+)-(\d+)$/.exec(options.headers.Range);
  const start = Number(first), end = Number(last);
  const host = new URL(url).hostname;
  requested.push({ host, start });
  if (start === chunkBytes && interrupted) throw Error('connection dropped');
  const bytes = host === 'broken.test' ? new Uint8Array(end - start + 1) : fixture.subarray(start, end + 1);
  return new Response(bytes, { status: 206, headers: { 'Content-Range': `bytes ${start}-${end}/${fixture.length}` } });
};
const transportOptions = { cache, cacheBase: banban, chunkBytes, fetcher, routes };
await assert.rejects(assets.downloadVerifiedAsset(fixtureFile, transportOptions), /Verified parts are saved/);
assert.equal(segments.size, 2, 'only verified segments survive an interrupted download');
interrupted = false;
requested.length = 0;
const resumed = await assets.downloadVerifiedAsset(fixtureFile, transportOptions);
assert.deepEqual(Buffer.from(resumed), fixture);
assert(requested.length > 0 && requested.every(({ start }) => start === chunkBytes),
  'a retry downloads only the interrupted segment');

let foregroundMedia, finishMedia, firstSegmentSaved;
const firstSegment = new Promise(resolve => { firstSegmentSaved = resolve; });
const backgroundRequests = [];
const backgroundDownload = assets.downloadVerifiedAsset(fixtureFile, {
  chunkBytes, concurrency: 1, priority: 'low', routes: [routes[1]],
  beforeNetwork: () => foregroundMedia,
  fetcher: (url, options) => {
    backgroundRequests.push(options.headers.Range);
    assert.equal(options.priority, 'low');
    return fetcher(url, options);
  },
  onSegment: () => {
    if (backgroundRequests.length === 1) {
      foregroundMedia = new Promise(resolve => { finishMedia = resolve; });
      firstSegmentSaved();
    }
  }
});
await firstSegment;
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(backgroundRequests, ['bytes=0-8'], 'foreground media prevents starting another range');
finishMedia();
assert.deepEqual(Buffer.from(await backgroundDownload), fixture);
assert.deepEqual(backgroundRequests, ['bytes=0-8', 'bytes=9-17', 'bytes=18-26'],
  'background preparation resumes at the next segment');

// The background recognizer can ask for several consecutive segments in
// one range. It must preserve existing cache entries and boundary checks.
const grouped = { ...transportOptions, concurrency:1, groupSegments:4, priority:'low', routes:[routes[1]] };
async function checkGrouped(fault, missing, ranges) {
  const calls = [], saved = [];
  segments.clear();
  const key = offset => new URL('__chunks__/' + fixtureFile.sha256 + '/' + offset, banban).href;
  if (missing) segments.set(key(chunkBytes), new Response(fixture.subarray(chunkBytes, 2 * chunkBytes)));
  let bytesOnWire = 0;
  const result = await assets.downloadVerifiedAsset(fixtureFile, {
    ...grouped,
    onSegment: (bytes, reused) => saved.push([bytes, reused]),
    onNetworkBytes: n => { bytesOnWire += n; },
    fetcher: (url, init) => {
      assert.equal(init.priority, 'low');
      const range = init.headers.Range;
      calls.push(range);
      if (range !== 'bytes=0-26') return fetcher(url, init);
      assert.equal(new URL(url).searchParams.get('part'), '0-26');
      if (fault === 'ignored') return new Response(fixture, { status:200 });
      if (fault === 'no-stream') return { status:206, headers:new Headers(), body:null };
      if (fault === 'oversized') return new Response(Buffer.concat([fixture, Buffer.from('!')]), {status:206});
      if (fault === 'refused') return new Response('', { status:416 });
      if (fault === 'header') return new Response(fixture, {status:206, headers:{'Content-Range':'bytes 1-27/28'}});
      const body = Buffer.from(fixture);
      if (fault === 'corrupt') body[13] ^= 1;
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(body.subarray(0, 4));
          controller.enqueue(body.subarray(4, 12));
          if (fault !== 'short') controller.enqueue(body.subarray(12));
          controller.close();
        }
      }), {status:206});
    }
  });
  assert.deepEqual(calls, ranges, fault);
  assert.deepEqual(Buffer.from(result), fixture);
  assert.deepEqual(saved, [[9, false], [9, missing], [9, false]]);
  if (!fault) assert.equal(bytesOnWire, fixture.length - (missing ? 9 : 0));
  for (let start = 0; start < fixture.length; start += chunkBytes)
    assert.deepEqual(Buffer.from(await cache.match(key(start)).arrayBuffer()), fixture.subarray(start, start + chunkBytes));
}
const all = ['bytes=0-26'], rest = ['bytes=9-17','bytes=18-26'];
await checkGrouped('', false, all);
await checkGrouped('', true, ['bytes=0-8','bytes=18-26']);
for (const fault of ['short','corrupt']) await checkGrouped(fault, false, [...all,...rest]);
for (const fault of ['refused','header','ignored','no-stream','oversized']) await checkGrouped(fault, false, [...all,'bytes=0-8',...rest]);

// Foreground, parallel and unsupported options keep the original per-part path.
for (const options of [{priority:'high'}, {concurrency:2}, {groupSegments:2.5}]) {
  const calls = [];
  const data = await assets.downloadVerifiedAsset(fixtureFile, {
    ...grouped, ...options, cache:null,
    fetcher:(url, init) => { calls.push(init.headers.Range); return fetcher(url, init); }
  });
  assert.deepEqual(calls.sort(), ['bytes=0-8', ...rest].sort());
  assert.deepEqual(Buffer.from(data), fixture);
}

// Interruption after verification must allow a fresh worker to finish only
// the two missing segments, without repeating the saved prefix.
segments.clear();
let firstRange = true;
await assert.rejects(assets.downloadVerifiedAsset(fixtureFile, {
  ...grouped, fetcher: async () => {
    if (!firstRange) throw Error('offline');
    firstRange = false;
    return new Response(fixture.subarray(0, 12), {status:206});
  }
}), /Verified parts are saved/);
assert.equal(segments.size, 1);
const retryRanges = [];
let resumeNetwork;
const block = new Promise(resolve => { resumeNetwork = resolve; });
const retry = assets.downloadVerifiedAsset(fixtureFile, {
  ...grouped, beforeNetwork: () => block, fetcher: (url, init) => {
    retryRanges.push(init.headers.Range);
    return fetcher(url, init);
  }
});
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(retryRanges, []);
resumeNetwork();
assert.deepEqual(Buffer.from(await retry), fixture);
assert.deepEqual(retryRanges, ['bytes=9-26']);
console.log('Verified grouped ranges, partial reads, foreground pause, cache gaps, corrupt bytes, fallback and restart passed.');

const packed=fs.readFileSync(dictionary.packed.url);assert.equal(packed.length,dictionary.packed.bytes);assert.equal(crypto.createHash('sha256').update(packed).digest('hex'),dictionary.packed.sha256);assert.deepEqual(require('zlib').gunzipSync(packed),fs.readFileSync(dictionary.url));assert(packed.length<dictionary.bytes*.4);
const originalCaches=globalThis.caches,originalDecompress=globalThis.DecompressionStream;async function run(mode){const store=new Map(manifest.files.filter(f=>f!==dictionary).map(f=>[f.sha256,fs.readFileSync(f.url)])),key=url=>String(url).match(/__files__\/([a-f0-9]+)/)?.[1]||String(url);const cache={match:async u=>store.has(key(u))?new Response(store.get(key(u))):undefined,put:async(u,r)=>store.set(key(u),new Uint8Array(await r.arrayBuffer())),keys:async()=>[...store.keys()].map(url=>({url})),delete:async u=>store.delete(key(u))};globalThis.caches={open:async()=>cache};globalThis.DecompressionStream=mode==='legacy'?undefined:originalDecompress;const requests=[];const fetcher=async(input,init={})=>{const url=String(input);if(url.includes('manifest.json?'))return new Response(JSON.stringify(manifest));requests.push(url);const file=url.includes('gzip.bin')?dictionary.packed:dictionary;if(mode==='broken'&&file===dictionary.packed)return new Response('Unavailable',{status:503});const bytes=fs.readFileSync(file.url),m=init.headers.Range.match(/bytes=(\d+)-(\d+)/),start=+m[1],end=+m[2];return new Response(bytes.subarray(start,end+1),{status:206,headers:{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}});};const result=await assets.prepareAdaptiveAssets(()=>{},{fetch:fetcher,sources:f=>['https://public-assets.test/'+f.url]});assert(result.lexicon.words.ball);assert.equal(result.config.id,'speech-encouragement-20261029-a');assert(result.buffers.has('whisper/onnx/encoder_model_quantized.onnx'));result.buffers.clear();return {networkBytes:result.networkBytes,requests,lexicon:result.lexicon};}
try{const compressed=await run('modern'),legacy=await run('legacy'),fallback=await run('broken');assert.equal(compressed.networkBytes,dictionary.packed.bytes);assert(compressed.requests.every(u=>u.includes('gzip.bin')));assert.equal(legacy.networkBytes,dictionary.bytes);assert(legacy.requests.every(u=>!u.includes('gzip.bin')));assert.equal(fallback.networkBytes,dictionary.bytes);assert(fallback.requests.some(u=>u.includes('gzip.bin'))&&fallback.requests.some(u=>u.includes('phonetic-lexicon.json')));assert.deepEqual(compressed.lexicon,legacy.lexicon);assert.deepEqual(fallback.lexicon,legacy.lexicon);console.log('Adaptive asset transport: exact compressed data, older-browser fallback, failed-route recovery and identical decoded dictionary passed.');}finally{globalThis.caches=originalCaches;globalThis.DecompressionStream=originalDecompress;}})().catch(e=>{console.error(e);process.exitCode=1});
