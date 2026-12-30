/* =========================================================================
 * asset_cache.js — mirror-aware fetch + IndexedDB cache for repo assets.
 * (Generalized from td_asset_cache.js, which covered only TD sprites.)
 *
 * Problem (field-tested 2026-07-27, no VPN): assets served same-origin from
 * GitHub Pages are GFW-throttled — TD's ~5MB of sprites took forever on first
 * load, and the hand-recorded audio_mp3 files loaded so slowly that the audio
 * chain fell through to the robotic Baidu TTS before they arrived. WeChat also
 * evicts the HTTP cache, so students keep re-downloading.
 *
 * Fix — the pattern that solved the 41MB Whisper download (speech_engine.js):
 *   • Every asset fetch goes through the CN-fast gh-proxy mirror first,
 *     same-origin fallback, and lands in IndexedDB permanently.
 *   • Prefetch in the background: TD sprites right after page load, and the
 *     current teaching page's vocab images + MP3s as soon as the class
 *     content is known (auto-derived from TEACHING_CONTENT — new vocab and
 *     new recordings are picked up with ZERO list maintenance).
 *   • Anything not prefetched is cached on first use via getBlobUrl(), so
 *     every asset ever touched becomes instant + WeChat-eviction-proof.
 *
 * API (window.AssetCache):
 *   url(path)        sync   blob: URL if already in memory, else plain path
 *   getCached(path)  async  blob: URL from memory/IndexedDB only (no network)
 *   getBlobUrl(path) async  memory → IndexedDB → mirror download; null if all fail
 *   prefetch(paths)  async  background warm-up of a path list
 *
 * Every failure path degrades to the original same-origin behavior; this
 * module can only make loads faster, never break them.
 * ========================================================================= */
(function (global) {
  'use strict';

  var DB_NAME = 'asset-cache';
  var DB_VERSION = 1;
  var FETCH_TIMEOUT_MS = 45000; // per file, per mirror — background work, be patient

  // Version token per path prefix — bump ONE group when its files change and
  // only that group re-downloads. Unmatched paths fall into the 'misc' group.
  var GROUP_VERSIONS = [
    { prefix: 'pu2_u6_p69_assets/', token: 'pu2-u6-p69-v1' },
    { prefix: 'pu2_u6_p71_assets/', token: 'pu2-u6-p71-v1' },
    { prefix: 'pu2_u6_p72_assets/', token: 'pu2-u6-p72-v1' },
    { prefix: 'pu2_u6_p74_assets/', token: 'pu2-u6-p74-v1' },
    { prefix: 'pu2_u8_p100_assets/', token: 'pu2-u8-p100-v1' },
    { prefix: 'pu3_u8_p95_assets/', token: 'pu3-u8-p95-v3' },
    { prefix: 'pu3_u9_p107_assets/', token: 'pu3-u9-p107-v1' },
    { prefix: 'pu3_u9_p109_assets/', token: 'pu3-u9-p109-v1' },
    { prefix: 'pu1_u5_p66_assets/', token: 'pu1-u5-p66-v1' },
    { prefix: 'pu3_u6_p69_assets/', token: 'pu3-u6-p69-v1' },
    { prefix: 'pu3_u6_p71_assets/', token: 'pu3-u6-p71-v1' },
    { prefix: 'pu3_u6_p72_assets/', token: 'pu3-u6-p72-v1' },
    { prefix: 'pu3_u8_p100_assets/', token: 'pu3-u8-p100-v1' },
    { prefix: 'pu3_u5_p57_assets/', token: 'pu3-u5-p57-v1' },
    { prefix: 'pu3_u5_p59_assets/', token: 'pu3-u5-p59-v1' },
    { prefix: 'pu3_u5_p60_assets/', token: 'pu3-u5-p60-v1' },
    { prefix: 'pu3_u8_p102_assets/', token: 'pu3-u8-p102-v2' },
    { prefix: 'pu1_u7_p90_assets/', token: 'pu1-u7-p90-v2' },
    { prefix: 'pu1_u5_p64_assets/', token: 'pu1-u5-p64-story-v1' },
    { prefix: 'pu2_u5_p64_assets/', token: 'pu2-u5-p64-v1' },
    { prefix: 'pu1_u7_p88_assets/', token: 'pu1-u7-p88-v2' },
    { prefix: 'sprites/td/',   token: 'td-sprites-v1' },
    { prefix: 'sprites/vs/',   token: 'vs-sprites-v3' },
    { prefix: 'images/vocab/striped.png', token: 'pu3-u5-stripes-v2' },
    { prefix: 'images/vocab/stripes.png', token: 'pu3-u5-stripes-v2' },
    { prefix: 'images/vocab/at-night.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/different.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/flats.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/houseboat.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/hut.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/live-in.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/pu1-u8-floor.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/pu1-u8-rug.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/pu1-u8-sofa.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/ranch.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/the-same.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/treehouse.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/village.png', token: 'pu1-u8-square-v1' },
    { prefix: 'images/vocab/', token: 'vocab-v1' },
    { prefix: 'media/act3/', token: 'act3-v1' },
    { prefix: 'act3_u2_p14_assets/', token: 'act3-u2-p14-v1' },
    { prefix: 'act3_u3_p20_assets/', token: 'act3-u3-p20-preview-1' },
    { prefix: 'act3_u3_p19_assets/', token: 'act3-u3-p19-preview-1' },
    { prefix: 'act3_u3_p18_assets/', token: 'act3-u3-p18-pu-style' },
    { prefix: 'act3_u2_p13_assets/', token: 'act3-u2-p13-v1' },
    { prefix: 'act3_u2_p12_assets/', token: 'act3-u2-p12-v1' },
    { prefix: 'act3_u2_p11_assets/', token: 'act3-u2-p11-v1' },
    { prefix: 'act3_u1_p6_assets/', token: 'act3-u1-p6-v1' },
    { prefix: 'act3_u1_p5_assets/', token: 'act3-u1-p5-v1' },
    { prefix: 'act3_u1_p4_assets/', token: 'act3-u1-p4-v1' },
    { prefix: 'act3_u1_p3_assets/', token: 'act3-u1-p3-v1' },
    { prefix: 'pu2_u2_p26_assets/', token: 'pu2-u2-p26-v1' },
    { prefix: 'pu2_u8_p102_assets/', token: 'pu2-u8-p102-story-v1' },
    { prefix: 'pu3_u2_p26_assets/', token: 'pu3-u2-p26-v1' },
    { prefix: 'pu1_u8_p97_assets/', token: 'pu1-u8-p97-v1' },
    { prefix: 'pu1_u8_p98_assets/', token: 'pu1-u8-p98-v1' },
    { prefix: 'pu1_u8_p100_assets/', token: 'pu1-u8-p100-v2' },
    { prefix: 'think1_u10_p94_assets/', token: 'think1-u10-p94-v2' },
    { prefix: 'think0_u5_p50_assets/', token: 'think0-u5-p50-v1' },
    { prefix: 'think0_u5_p51_assets/', token: 'think0-u5-p51-v1' },
    { prefix: 'think0_u5_p52_assets/', token: 'think0-u5-p52-v1' },
    { prefix: 'think0_u5_p48_assets/', token: 'think0-u5-p48-v1' },
    { prefix: 'think0_wb41_assets/', token: 'think0-wb41-v1' },
    { prefix: 'think_parks_assets/', token: 'think-parks-v1' },
    { prefix: 'pu2_race_assets/', token: 'pu2-race-v1' },
    { prefix: 'pu3_u1_p11_assets/', token: 'pu3-u1-p11-v1' },
    { prefix: 'pu3_circus_assets/', token: 'pu3-circus-v1' },
    { prefix: 'pu3_u1_p7_assets/', token: 'pu3-u1-p7-v1' },
    { prefix: 'pu3_u1_p9_assets/', token: 'pu3-u1-p9-v1' },
    { prefix: 'pu3_u9_p114_story_assets/', token: 'pu3-u9-p114-v1' },
    { prefix: 'pu3_u3_p36_story_assets/', token: 'pu3-u3-p36-v1' },
    { prefix: 'pu3_u3_p38_story_assets/', token: 'pu3-u3-p38-v2' },
    { prefix: 'pu1_u6_p69_assets/', token: 'pu1-u6-p69-v1' },
    { prefix: 'pu1_u7_p83_assets/', token: 'pu1-u7-p83-v3' },
    { prefix: 'pu1_u7_p87_assets/', token: 'pu1-u7-p87-v1' },
    { prefix: 'pu3_u3_p33_assets/', token: 'pu3-u3-p33-v1' },
    { prefix: 'pu3_u3_p35_assets/', token: 'pu3-u3-p35-v2' },
    { prefix: 'pu3_u4_p45_assets/', token: 'pu3-u4-p45-v1' },
    { prefix: 'pu3_u4_p47_assets/', token: 'pu3-u4-p47-v1' },
    { prefix: 'pu3_u4_p48_assets/', token: 'pu3-u4-p48-v1' },
    { prefix: 'pu3_u8_p99_assets/', token: 'pu3-u8-p99-v1' },
    { prefix: 'pu1_u5_p61_assets/', token: 'pu1-u5-p61-v1' },
    { prefix: 'pu1_u5_p63_assets/', token: 'pu1-u5-p63-v1' },
    { prefix: 'pu2_u5_p60_assets/', token: 'pu2-u5-p60-v1' },
    { prefix: 'pu2_u5_p62_assets/', token: 'pu2-u5-p62-v1' },
    { prefix: 'pu2_u2_p21_assets/', token: 'pu2-u2-p21-v1' },
    { prefix: 'pu2_u2_p24_assets/', token: 'pu2-u2-p24-v1' },
    { prefix: 'pu2_u2_p22_assets/', token: 'pu2-u2-p22-v2' },
    { prefix: 'pu2_u2_p19_assets/', token: 'pu2-u2-p19-v1' },
    { prefix: 'pu2_u8_p95_assets/', token: 'pu2-u8-p95-v1' },
    { prefix: 'pu3_u2_p23_assets/', token: 'pu3-u2-p23-v1' },
    { prefix: 'pu2_u8_p98_assets/', token: 'pu2-u8-p98-v1' },
    { prefix: 'pu2_u8_p97_assets/', token: 'pu2-u8-p97-v1' },
    { prefix: 'pu3_u2_p21_assets/', token: 'pu3-u2-p21-v1' },
    { prefix: 'pu3_u2_p19_assets/', token: 'pu3-u2-p19-v1' },
    { prefix: 'friendly_farm_assets/', token: 'friendly-farm-v1' },
    { prefix: 'audio_mp3/',    token: 'audio-v1' },
    { prefix: 'music/',        token: 'music-v1' },
    { prefix: 'sfx/',          token: 'sfx-v1' }
  ];
  var MISC_TOKEN = 'misc-v1';
  function keyFor(path) {
    for (var i = 0; i < GROUP_VERSIONS.length; i++) {
      if (path.indexOf(GROUP_VERSIONS[i].prefix) === 0) return GROUP_VERSIONS[i].token + '/' + path;
    }
    return MISC_TOKEN + '/' + path;
  }

  // Every image tower_defense.js preload() requests. test_asset_manifest.js
  // asserts this list covers every .png under sprites/td/ on disk, so a new
  // game sprite CANNOT be added without being prefetched here.
  var TD_SPRITES = [
    'sprites/td/enemies.png',
    'sprites/td/towers.png',
    'sprites/td/anim/dropout.png',
    'sprites/td/anim/backpack.png',
    'sprites/td/anim/nerd.png',
    'sprites/td/anim/pencil.png',
    'sprites/td/anim/parts/dropout/head.png',
    'sprites/td/anim/parts/dropout/torso.png',
    'sprites/td/anim/parts/dropout/arm.png',
    'sprites/td/anim/parts/dropout/leg.png',
    'sprites/td/anim/parts/dropout/head_attack.png',
    'sprites/td/anim/parts/dropout/head_hit.png',
    'sprites/td/anim/dropout_walk.png',
    'sprites/td/anim/dropout_action.png'
  ];

  // Every image vampire_survivors.js preload() requests (player puppet parts +
  // school-item art). Same manifest-test guarantee as TD_SPRITES. Files with
  // '_raw' in the name (uncut Nano Banana sheets, tooling input only) are
  // deliberately excluded — they are never loaded at runtime.
  var VS_SPRITES = [
    'sprites/vs/player_body.png',
    'sprites/vs/player_arm.png',
    'sprites/vs/player_foot_l.png',
    'sprites/vs/player_foot_r.png',
    'sprites/vs/skippy_body.png',
    'sprites/vs/skippy_arm.png',
    'sprites/vs/skippy_foot_l.png',
    'sprites/vs/skippy_foot_r.png',
    'sprites/vs/portrait_monitor.png',
    'sprites/vs/portrait_skippy.png',
    'sprites/vs/fx_slash_sheet.png',
    'sprites/vs/item_jumprope.png',
    'sprites/vs/item_balloon.png',
    'sprites/vs/item_book.png',
    'sprites/vs/item_chest.png',
    'sprites/vs/item_eraser.png',
    'sprites/vs/item_magnet.png',
    'sprites/vs/item_milk.png',
    'sprites/vs/item_plane.png',
    'sprites/vs/item_ruler.png',
    'sprites/vs/item_scissors.png',
    'sprites/vs/item_star.png',
    'sprites/vs/item_tornado.png',
    'sprites/vs/item_triangle.png',
    'sprites/vs/enemy_rat_walk.png',
    'sprites/vs/enemy_rat_hit.png',
    'sprites/vs/enemy_bat_up.png',
    'sprites/vs/enemy_bat_down.png',
    'sprites/vs/enemy_bat_hit.png',
    'sprites/vs/enemy_zombie_walk_a.png',
    'sprites/vs/enemy_zombie_walk_b.png',
    'sprites/vs/enemy_zombie_windup.png',
    'sprites/vs/enemy_zombie_lunge.png',
    'sprites/vs/enemy_zombie_hit.png',
    'sprites/vs/enemy_zombie_dead.png',
    'sprites/vs/enemy_boss_walk_a.png',
    'sprites/vs/enemy_boss_walk_b.png',
    'sprites/vs/enemy_boss_windup.png',
    'sprites/vs/enemy_boss_lunge.png',
    'sprites/vs/enemy_boss_hit.png',
    'sprites/vs/enemy_boss_dead.png',
    'sprites/vs/enemy_bp_walk_a.png',
    'sprites/vs/enemy_bp_walk_b.png',
    'sprites/vs/enemy_bp_windup.png',
    'sprites/vs/enemy_bp_lunge.png',
    'sprites/vs/enemy_bp_hit.png',
    'sprites/vs/enemy_bp_dead.png'
  ];

  // Background music (bgm.js) goes through the cache once the scene starts.
  var MUSIC = [
    'music/study_hall_shuffle.mp3'
  ];

  // Sampled SFX recordings (game.js loadSfxSample/playSfxSample). Without the
  // cache these streamed from GitHub Pages, so first plays fell back to the
  // procedural synths mid-game. Manifest-checked like the sprite lists.
  var SFX = [
    'sfx/bat_death.mp3',
    'sfx/book_travelling.mp3',
    'sfx/electric_arc_hit.mp3',
    'sfx/jump_rope_fireball_hit.mp3',
    'sfx/paper_plane_hit.mp3',
    'sfx/paper_plane_travelling.mp3',
    'sfx/scissors_travelling.mp3',
    'sfx/sword-hit.mp3',
    'sfx/sword-slash.mp3',
    'sfx/tornado.mp3',
    'sfx/zombie_death.mp3'
  ];

  var urlMap = {};   // path -> blob: URL (memory; read synchronously by url())
  var missing = {};  // path -> true when every source failed this session (no refetch storms)
  var inflight = {}; // path -> Promise, dedupes concurrent getBlobUrl calls

  // --- IndexedDB ------------------------------------------------------------
  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'name' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function cacheGet(path) {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction('files', 'readonly');
        var req = tx.objectStore('files').get(keyFor(path));
        req.onsuccess = function () { resolve(req.result ? req.result.data : null); };
        req.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function cachePut(path, blob) {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put({ name: keyFor(path), data: blob });
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    }).catch(function () {});
  }

  // --- Mirrors (same host logic as speech_engine's rawRepoBase) --------------
  // On GitHub Pages (including banban.quest): gh-proxy first, then same-origin.
  // Anywhere else (localhost / file:// / future hosts): same-origin only.
  function sources() {
    var h = (location.hostname || '').toLowerCase();
    var out = [];
    if (h === 'banban.quest') {
      out.push('https://gh-proxy.com/https://raw.githubusercontent.com/vpietri-stack/Classroom-survivors/main/');
    } else if (h.endsWith('.github.io')) {
      var owner = h.slice(0, -'.github.io'.length);
      var repo = (location.pathname || '').split('/').filter(Boolean)[0];
      if (owner && repo) {
        out.push('https://gh-proxy.com/https://raw.githubusercontent.com/' + owner + '/' + repo + '/main/');
      }
    }
    out.push(new URL('./', location.href).href); // same-origin
    return out;
  }

  // Paths are stored raw ("audio_mp3/Yes, he does.mp3"); encode per segment
  // for the actual request URL (spaces/commas in the hand-recorded filenames).
  function encodePath(path) {
    var q = path.indexOf('?');
    var base = q === -1 ? path : path.slice(0, q);
    return base.split('/').map(encodeURIComponent).join('/') + (q === -1 ? '' : path.slice(q));
  }

  function fetchBlobWithTimeout(url, signal) {
    var ctrl = new AbortController();
    const abort = () => ctrl.abort();
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, {once:true});
    var timer = setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT_MS);
    // A fetch resolves at the headers. A stalled body must not occupy a
    // sample slot forever or keep the next source from being attempted.
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      if (!r.ok) { ctrl.abort(); throw new Error('HTTP ' + r.status); }
      return r.blob();
    }).finally(function () {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    });
  }

  function log(msg) { if (global.__speechLog) global.__speechLog('Assets: ' + msg); }

  // Keep spare connections for Study, saving and navigation during the
  // first wave of game samples. Existing demand still shares inflight[path].
  let soundDownloads = 0;
  const waitingSounds = [];
  async function fetchSample(path, options) {
    if (soundDownloads >= 3) await new Promise(resolve => waitingSounds.push(resolve));
    else soundDownloads++;
    try { return await fetchAndCache(path, sources(), { ...options, race: false }); }
    finally {
      if (waitingSounds.length) waitingSounds.shift()();
      else soundDownloads--;
    }
  }

  function fetchAndCache(path, srcs, options) {
    // Interactive assets can race the mirror and origin after a cache miss.
    if (options && options.race && srcs.length > 1) {
      return new Promise(function (resolve, reject) {
        var controllers = [], timers = [], remaining = srcs.length, settled = false;
        srcs.forEach(function (source) {
          var controller = new AbortController(); controllers.push(controller);
          var timer = setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT_MS); timers.push(timer);
          fetch(source + encodePath(path), { signal: controller.signal }).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.blob();
          }).then(function (blob) {
            if (settled) return;
            settled = true; timers.forEach(clearTimeout);
            controllers.forEach(function (other) { if (other !== controller) other.abort(); });
            urlMap[path] = URL.createObjectURL(blob); cachePut(path, blob); resolve(urlMap[path]);
          }).catch(function () {
            clearTimeout(timer);
            if (--remaining === 0 && !settled) reject(new Error('all sources failed'));
          });
        });
      });
    }
    var attempt = function (i) {
      // A sample may be waiting behind a full batch when the child exits.
      // Drop queued work and mirror retries without caching a failure.
      if (options?.signal?.aborted || (options?.current && !options.current())) return Promise.resolve(null);
      if (i >= srcs.length) return Promise.reject(new Error('all sources failed'));
      return fetchBlobWithTimeout(srcs[i] + encodePath(path), options?.signal).then(function (blob) {
        if (options?.signal?.aborted) return null;
        urlMap[path] = URL.createObjectURL(blob);
        cachePut(path, blob); // fire-and-forget
        return urlMap[path];
      }).catch(function () { return attempt(i + 1); });
    };
    return attempt(0);
  }

  // memory → IndexedDB; never touches the network.
  function getCached(path) {
    if (urlMap[path]) return Promise.resolve(urlMap[path]);
    return cacheGet(path).then(function (blob) {
      if (!blob) return null;
      urlMap[path] = URL.createObjectURL(blob);
      return urlMap[path];
    });
  }

  // memory → IndexedDB → mirror download. Resolves null when every source
  // fails (e.g. the file simply doesn't exist) — callers fall back to the
  // plain path / next audio source, exactly like before this module existed.
  function getBlobUrl(path, options) {
    if (urlMap[path]) return Promise.resolve(urlMap[path]);
    if (missing[path]) return Promise.resolve(null);
    // On-demand media takes precedence, even when sharing an existing prefetch.
    var release;
    if (!options?.background) {
      try {
        release = (global.SpeechStatus || global.parent?.SpeechStatus)?.holdForMedia?.(30000);
      } catch (_) { /* a standalone or cross-origin reader has no shared worker */ }
    }
    // An aborted lookahead must never suppress or erase a later real request.
    if (inflight[path]?.signal?.aborted) delete inflight[path];
    if (!inflight[path]) {
      const download = getCached(path).then(function (u) {
        if (u) return u;
        const task = path.startsWith('sfx/') ? fetchSample(path, options) : fetchAndCache(path, sources(), options);
        return task.catch(function () {
          if (!options?.signal) missing[path] = true;
          return null;
        });
      }).finally(function () { if (inflight[path] === download) delete inflight[path]; });
      download.signal = options?.signal;
      inflight[path] = download;
    }
    return release ? inflight[path].finally(release) : inflight[path];
  }

  function prefetch(paths, label) {
    var t0 = Date.now();
    var hits = 0, downloads = 0, fails = 0;
    return Promise.all(paths.map(function (path) {
      return getCached(path).then(function (u) {
        if (u) { hits++; return; }
        return getBlobUrl(path, { background: true }).then(function (got) { got ? downloads++ : fails++; });
      });
    })).then(function () {
      log((label || 'prefetch') + ': ' + paths.length + ' files in ' +
        ((Date.now() - t0) / 1000).toFixed(1) + 's (cache ' + hits +
        ', downloaded ' + downloads + ', fallback ' + fails + ')');
    });
  }

  // --- Vocab/audio path derivation (mirrors game.js conventions) -------------
  function vocabImagePath(word) {
    return 'images/vocab/' + word.trim().toLowerCase().replace(/ /g, '-') + '.png';
  }
  var think0Unit5VocabImages = {
      "technology": "images/vocab/think0-u5-p51-technology.webp",
      "laptop": "images/vocab/think0-u5-laptop.webp",
      "headphones": "images/vocab/think0-u5-headphones.webp",
      "VR headset": "images/vocab/think0-u5-vr-headset.webp",
      "check your phone": "images/vocab/think0-u5-check-your-phone.webp",
      "text your friends": "images/vocab/think0-u5-text-your-friends.webp",
      "have no power": "images/vocab/think0-u5-have-no-power.webp",
      "worry": "images/vocab/think0-u5-worry.webp",
      "too much": "images/vocab/think0-u5-too-much.webp",
      "do housework": "images/vocab/think0-u5-do-housework.webp",
      "play computer games": "think0_u5_p48_assets/activity-4.webp",
      "go shopping": "images/vocab/go-shopping.png",
      "do homework": "images/vocab/do-homework.png",
      "dance": "images/vocab/dance.png",
      "ride my bike": "think0_u5_p48_assets/activity-7.webp",
      "read comics": "think0_u5_p48_assets/activity-6.webp",
      "chat online": "images/vocab/think0-u5-chat-online.webp",
      "go dancing": "images/vocab/think0-u5-go-dancing.webp",
      "hang out": "images/vocab/think0-u5-hang-out.webp",
      "play board games": "images/vocab/think0-u5-play-board-games.webp",
      "watch online videos": "images/vocab/think0-u5-watch-online-videos.webp",
      "go skating": "images/vocab/think0-u5-go-skating.webp",
      "always": "images/vocab/think0-u5-always.png",
      "usually": "images/vocab/think0-u5-usually.png",
      "often": "images/vocab/think0-u5-often.png",
      "sometimes": "images/vocab/think0-u5-sometimes.png",
      "never": "images/vocab/think0-u5-never.png"
  };
  var think1Unit10Images = {
    "concert hall": "images/study/think1-u10/concert-hall.webp",
    "sports centre": "images/study/think1-u10/sports-centre.webp",
    "shopping mall": "images/vocab/shopping-centre.png",
    "bus station": "images/study/think1-u10/bus-station.webp",
    "police station": "images/study/think1-u10/police-station.webp",
    "post office": "images/vocab/post-office.png",
    "football stadium": "images/study/think1-u10/football-stadium.webp",
    "car park": "images/study/think1-u10/car-park.webp",
    "airport": "images/study/think1-u10/airport.webp",
    "motorway": "images/study/think1-u10/motorway.webp",
    "city centre": "images/study/think1-u10/city-centre.webp",
    "the underground": "images/study/think1-u10/the-underground.webp",
    "railway station": "images/vocab/train-station.png",
    "billboard": "images/study/think1-u10/billboard.webp",
    "cycle lane": "images/study/think1-u10/cycle-lane.webp",
    "graffiti wall": "images/study/think1-u10/graffiti-wall.webp",
    "high street": "images/study/think1-u10/high-street.webp",
    "litter bin": "images/vocab/litter-bin.png",
    "speed camera": "images/study/think1-u10/speed-camera.webp",
    "youth club": "images/study/think1-u10/youth-club.webp",
    "zebra crossing": "images/study/think1-u10/zebra-crossing.webp",
    "playground": "images/vocab/playground.png",
    "skateboard park": "images/vocab/skate-park.png",
    "climbing wall": "images/study/think1-u10/climbing-wall.webp",
    "arts centre": "images/study/think1-u10/arts-centre.webp",
    "quick - quickly": "images/vocab/quick.png",
    "happy - happily": "images/study/think1-u10/happy---happily.webp",
    "easy - easily": "images/vocab/easy---easier-than.png",
    "safe - safely": "images/study/think1-u10/safe---safely.webp",
    "cheap - cheaply": "images/study/think1-u10/cheap---cheaply.webp",
    "slow - slowly": "images/vocab/slow.png",
    "careful - carefully": "images/vocab/carefully.png",
    "dangerous - dangerously": "images/vocab/dangerous.png",
    "nervous - nervously": "images/vocab/nervous.png",
    "quiet - quietly": "images/vocab/quietly.png",
    "bad - badly": "images/vocab/badly.png",
    "loud - loudly": "images/vocab/loudly.png",
    "fast - fast": "images/study/think1-u10/fast---fast.webp",
    "good - well": "images/vocab/good.png",
    "I'm going to send a letter at the post office.": "images/study/think1-u10/sentence-01.webp",
    "We're going to watch a match at the football stadium.": "images/study/think1-u10/sentence-02.webp",
    "She isn't going to take the underground.": "images/study/think1-u10/sentence-03.webp",
    "Are you going to buy anything at the shopping mall?": "images/study/think1-u10/sentence-04.webp",
    "Is Ella going to visit the city centre?": "images/study/think1-u10/sentence-05.webp",
    "I'm meeting my cousin at the railway station at ten.": "images/study/think1-u10/sentence-06.webp",
    "Dad's taking me to the sports centre on Saturday.": "images/study/think1-u10/sentence-07.webp",
    "We aren't flying from that airport tomorrow.": "images/study/think1-u10/sentence-08.webp",
    "What are you doing on Sunday afternoon?": "images/study/think1-u10/sentence-09.webp",
    "Would you like to go to the concert with us?": "images/study/think1-u10/sentence-10.webp",
    "There's a speed camera just ahead.": "images/study/think1-u10/sentence-11.webp",
    "You can cross safely at the zebra crossing.": "images/study/think1-u10/sentence-12.webp",
    "We ride our bikes in the cycle lane.": "images/study/think1-u10/sentence-13.webp",
    "Why don't we build a playground near the youth club?": "images/study/think1-u10/sentence-14.webp",
    "How about putting more litter bins on the high street?": "images/study/think1-u10/sentence-15.webp",
    "The music studio lets local bands record music cheaply.": "images/study/think1-u10/sentence-16.webp",
    "He's a careful driver, and he drives carefully.": "images/study/think1-u10/sentence-17.webp",
    "My sister speaks quietly in the library.": "images/study/think1-u10/sentence-18.webp",
    "She plays table tennis really well.": "images/study/think1-u10/sentence-19.webp",
    "The cars are driving too fast near the school.": "images/study/think1-u10/sentence-20.webp",
    "He drives his car carefully near the school.": "images/study/think1-u10/sentence-21.webp"
};
  const contextualStudyImages = {
    'PU3:4': { hard: 'pu3-u4-hard-effort' },
    'PU3:5': { rubber: 'pu3-u5-rubber-material', card: 'pu3-u5-card-material', glass: 'pu3-u5-glass-material' },
    'PU3:6': { copy: 'pu3-u6-copy-command', paste: 'pu3-u6-paste-command' },
    'PU3:7': {"Spanish": "pu3-u7-p85-spanish", "tour": "pu3-u7-p85-tour", "address": "pu3-u7-p85-address", "boat ride": "pu3-u7-p85-boat-ride", "perfect": "pu3-u7-p85-perfect", "follow": "pu3-u7-p85-follow", "grow up": "pu3-u7-p85-grow-up", "competition": "pu3-u7-p85-competition", "prize": "pu3-u7-p85-prize"},
    'PU3:9': { over: 'pu3-u9-over-finished', tour: 'pu3-u9-tour-performance' },
    'Think0:5': {
      'play computer games': 'think0-u5-play-computer-games',
      'ride my bike': 'think0-u5-ride-my-bike',
      'read comics': 'think0-u5-read-comics'
    }
  };
  function contextualVocabImagePath(word, book, unit) {
    if (book === 'PU2' && String(unit) === '6' &&
        ['weather', 'weather report', 'weather map', 'warm', 'cool', 'ago'].includes(word)) {
      return 'images/vocab/pu2-u6-p74-' + word.replace(/ /g, '-') + (['weather', 'ago'].includes(word) ? '-square' : '') + '.webp';
    }
    const studyImage = contextualStudyImages[book + ':' + unit];
    if (studyImage && Object.prototype.hasOwnProperty.call(studyImage, word)) {
      return 'images/vocab/' + studyImage[word] + '.webp';
    }
    // These ten home words are assigned only to PU1 U8 p100. Keep their versioned
    // square images for later spaced review too, even after Unit 8 is completed.
    if (book === 'PU1' &&
        ['hut', 'ranch', 'houseboat', 'treehouse', 'live in', 'at night', 'the same', 'different', 'village', 'flats'].includes(word)) {
      return 'images/vocab/' + word.replace(/ /g, '-') + '.png?v=20261229-square';
    }
    if (book === 'PU1' && String(unit) === '8' &&
        ['armchair', 'clock', 'floor', 'hall', 'lamp', 'painting', 'phone', 'rug', 'sofa'].includes(word)) {
      return 'images/vocab/pu1-u8-' + word + '.png' + (['floor','rug','sofa'].includes(word) ? '?v=20261229-square' : '');
    }
    if (book === 'Think1' && String(unit) === '10' && Object.prototype.hasOwnProperty.call(think1Unit10Images, word)) {
      return think1Unit10Images[word];
    }
    if (book === 'Think0' && String(unit) === '5' && Object.prototype.hasOwnProperty.call(think0Unit5VocabImages, word)) {
      return think0Unit5VocabImages[word];
    }
    return word === 'break' && book === 'PU3' && String(unit) === '6'
      ? 'images/vocab/pu3-u6-school-break.svg' : '';
  }
  function audioPath(text, book, unit) {
    if (book === 'PU3' && String(unit) === '7' && ["kind", "unkind", "friendly", "unfriendly", "clever", "smart", "lazy", "brave", "popular", "interesting", "boring", "funny", "silly", "lovely", "brilliant", "terrible", "naughty", "dangerous", "scary", "ugly"].includes(text)) {
      return 'pu3_u7_p86_assets/audio/word-' + text + '.mp3';
    }
    if (book === 'PU1' && String(unit) === '6') {
      const letsAudio = {
        "let's": "lets", "let's draw": "lets-draw", "let's read": "lets-read",
        "let's play": "lets-play", "let's colour": "lets-colour", "good idea": "good-idea"
      };
      if (Object.prototype.hasOwnProperty.call(letsAudio, text)) {
        return 'pu1_u6_p73_assets/audio/p73-vocab-' + letsAudio[text] + '.mp3';
      }
    }
    if (book === 'PU2' && String(unit) === '6') {
      const weatherAudio = {
        'weather': 'weather-study', 'weather report': 'weather-report', 'weather map': 'weather-map',
        'warm': 'warm', 'cool': 'cool', 'ago': 'ago-word'
      };
      if (Object.prototype.hasOwnProperty.call(weatherAudio, text)) {
        return 'pu2_u6_p74_assets/audio/' + weatherAudio[text] + '.mp3';
      }
    }
    // Explicit tracked filename casing for case-sensitive CDN deployments.
    const recordedCase = {
      'here you are': 'Here you are',
      "She isn't": "she isn't",
      "They aren't": "they aren't",
      "We aren't": "we aren't"
    };
    if (Object.prototype.hasOwnProperty.call(recordedCase, text)) text = recordedCase[text];
    // Strip characters that cannot appear in Windows filenames (the recordings
    // live in the repo): \ / : * ? " < > |  — e.g. "Does he want?" → "Does he want.mp3"
    return 'audio_mp3/' + text.replace(/\bIT\b/g, 'letter-names-i-t').replace(/[\\/:*?"<>|]/g, '').trim() + '.mp3';
  }

  // Prefetch the CURRENT teaching page's vocab images + recordings as soon as
  // the class content is known (login / class pick sets selectedClassContent).
  // Derived from TEACHING_CONTENT at runtime → new pages, new vocab and new
  // recordings are covered automatically, no list to maintain. Items from
  // earlier pages (SR review) are cached on first use via getBlobUrl instead.
  var prefetchedPages = {};
  function prefetchCurrentPage() {
    try {
      var scc = global.selectedClassContent;
      var tc = global.TEACHING_CONTENT;
      if (!scc || !tc) return;
      var pageKey = scc.book + '/' + scc.unit + '/' + scc.page;
      if (prefetchedPages[pageKey]) return;
      var pageData = tc[scc.book] && tc[scc.book][scc.unit] && tc[scc.book][scc.unit][scc.page];
      if (!pageData) return;
      prefetchedPages[pageKey] = true;
      var paths = [];
      var act3 = scc.book === 'Act3';
      (pageData.vocab || []).forEach(function (w) {
        var word = (typeof w === 'string') ? w : (w && w.word) || '';
        if (!word) return;
        var act3Image = act3 && typeof getAct3VocabImagePath === 'function' && getAct3VocabImagePath(word);
        paths.push(act3Image || contextualVocabImagePath(word, scc.book, scc.unit) || vocabImagePath(word));
        paths.push(audioPath(word, scc.book, scc.unit));
      });
      (pageData.sentences || []).forEach(function (s) {
        if (typeof s !== 'string' || !s) return;
        if (scc.book === 'Think1' && String(scc.unit) === '10') {
          var sentenceImage = contextualVocabImagePath(s, scc.book, scc.unit);
          if (sentenceImage) paths.push(sentenceImage);
        }
        var act3Audio = act3 && typeof getAct3SentenceAudioPath === 'function' && getAct3SentenceAudioPath(s);
        paths.push(act3Audio || audioPath(s));
      });
      (pageData.sentencePairs || []).forEach(function (p) {
        if (p && p.a) paths.push(audioPath(p.a));
        if (p && p.b) paths.push(audioPath(p.b));
      });
      if (paths.length) prefetch(paths, 'page ' + pageKey);
    } catch (_) { /* prefetch is best-effort */ }
  }

  global.AssetCache = {
    url: function (path) { return urlMap[path] || path; },
    getCached: getCached,
    getBlobUrl: getBlobUrl,
    prefetch: prefetch,
    vocabImagePath: vocabImagePath,
    contextualVocabImagePath: contextualVocabImagePath,
    audioPath: audioPath,
    TD_SPRITES: TD_SPRITES,
    VS_SPRITES: VS_SPRITES,
    MUSIC: MUSIC,
    SFX: SFX,
    warmGame: warmGame,
    warmGames: warmGame // older picker calls this without a selection (no-op)
  };

  // Warm only the selected game's media, after its launch scripts have arrived.
  // A picker visit or a round of UNO/Gomoku should not queue a sprite library.
  const gamesWarmed = new Set();
  function warmGame(kind) {
    if ((kind !== 'vs' && kind !== 'td') || gamesWarmed.has(kind)) return;
    if (kind === 'td' && (typeof TD_ENABLED === 'undefined' || !TD_ENABLED)) return;
    gamesWarmed.add(kind);
    // Music and samples are requested on play, never from the picker.
    prefetch(kind === 'td' ? TD_SPRITES : VS_SPRITES, kind + '-sprites');
  }
  function start() {
    if (!global.studentBoot?.grouped) setInterval(prefetchCurrentPage, 2000);
  }
  if (document.readyState === 'complete') start();
  else global.addEventListener('load', start, { once: true });
})(window);
