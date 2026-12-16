/* =========================================================================
 * speech_debug.js  —  On-screen speech diagnostics (hidden by default).
 *
 * Two jobs:
 *  1. Define window.__speechLog(msg) — the hook the speech engine/preload call
 *     but which was previously defined NOWHERE (so every diagnostic was lost).
 *  2. Render a debug panel showing the live model-load state
 *     (state / % / current file / chosen mirror / message) plus a rolling log.
 *
 * The panel is HIDDEN by default behind a small 🐞 toggle button (bottom-left)
 * that is ALWAYS present, with a state-colored dot so load status is visible
 * at a glance without opening the panel. Tapping toggles the panel so it never
 * blocks navigation. (Was previously gated on the logged-in student's name
 * containing "test" — but the check ran at DOMContentLoaded, BEFORE any login,
 * so the toggle never appeared for anyone. Field debugging needs it always.)
 *
 * Depends on: window.SpeechStatus (speech_preload.js), window.LocalEngine
 * (speech_engine.js).
 * ========================================================================= */
(function (global) {
  'use strict';

  var MAX_LINES = 40;
  var buffer = [];
  var panelVisible = false;

  function ts() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  // The missing diagnostic hook. Engine + preload call this; we keep a rolling
  // buffer and push it into the panel.
  global.__speechLog = function (msg) {
    if (global.ClientDiagnostics) global.ClientDiagnostics.record('speech', String(msg));
    buffer.push('[' + ts() + '] ' + msg);
    if (buffer.length > MAX_LINES) buffer.shift();
    renderLog();
  };

  // --- Panel construction ---------------------------------------------------
  var panel, toggleBtn, dotEl, stateEl, pctEl, fileEl, mirrorEl, msgEl, logEl, retryEl;

  function buildPanel() {
    if (document.getElementById('speechDebugPanel')) return;

    var st = document.createElement('style');
    st.textContent =
      '#speechDebugToggle{position:fixed;left:8px;bottom:8px;z-index:2147483647;' +
      'width:36px;height:36px;border-radius:50%;background:rgba(15,23,42,.85);' +
      'border:1px solid #334155;color:#fbbf24;font-size:18px;cursor:pointer;' +
      'display:flex;align-items:center;justify-content:center;opacity:.75;}' +
      '#speechDebugToggle .sdg-dot{position:absolute;right:-1px;top:-1px;width:11px;height:11px;' +
      'border-radius:50%;border:2px solid rgba(15,23,42,.9);background:#94a3b8;}' +
      '#speechDebugPanel{position:fixed;left:8px;bottom:52px;z-index:2147483647;' +
      'width:290px;max-width:44vw;max-height:42vh;display:none;flex-direction:column;' +
      'background:rgba(15,23,42,.92);color:#e2e8f0;border:1px solid #334155;' +
      'border-radius:10px;padding:8px 10px;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;' +
      'box-shadow:0 6px 24px rgba(0,0,0,.45);pointer-events:auto;}' +
      '#speechDebugPanel.show{display:flex;}' +
      '#speechDebugPanel .sdg-title{font-weight:700;color:#fbbf24;margin-bottom:4px;' +
      'display:flex;justify-content:space-between;align-items:center;}' +
      '#speechDebugPanel .sdg-grid{display:grid;grid-template-columns:auto 1fr;gap:1px 8px;}' +
      '#speechDebugPanel .sdg-k{color:#94a3b8;}' +
      '#speechDebugPanel .sdg-v{color:#f1f5f9;word-break:break-all;}' +
      '#speechDebugPanel .sdg-log{margin-top:6px;border-top:1px solid #334155;padding-top:4px;' +
      'overflow-y:auto;white-space:pre-wrap;word-break:break-all;flex:1;min-height:40px;max-height:22vh;}' +
      '#speechDebugPanel .sdg-retry{margin-top:6px;display:none;background:#ef4444;color:#fff;' +
      'border:0;border-radius:6px;padding:5px 10px;font:inherit;font-weight:700;cursor:pointer;}';
    document.head.appendChild(st);

    // Toggle button (always present; dot mirrors SpeechStatus.state color)
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'speechDebugToggle';
    toggleBtn.type = 'button';
    toggleBtn.innerHTML = '\uD83D\uDC1E<span class="sdg-dot"></span>';
    toggleBtn.onclick = function () {
      panelVisible = !panelVisible;
      if (panel) panel.classList.toggle('show', panelVisible);
    };
    document.body.appendChild(toggleBtn);
    dotEl = toggleBtn.querySelector('.sdg-dot');

    // Panel (hidden by default)
    panel = document.createElement('div');
    panel.id = 'speechDebugPanel';
    panel.innerHTML =
      '<div class="sdg-title"><span>\uD83D\uDC1E Speech debug</span><span id="sdgState">…</span></div>' +
      '<div class="sdg-grid">' +
      '<span class="sdg-k">progress</span><span class="sdg-v" id="sdgPct"></span>' +
      '<span class="sdg-k">file</span><span class="sdg-v" id="sdgFile"></span>' +
      '<span class="sdg-k">mirror</span><span class="sdg-v" id="sdgMirror"></span>' +
      '<span class="sdg-k">message</span><span class="sdg-v" id="sdgMsg"></span>' +
      '</div>' +
      '<div class="sdg-log" id="sdgLog"></div>' +
      '<button class="sdg-retry" id="sdgRetry">↻ Retry load</button>';
    document.body.appendChild(panel);

    stateEl = document.getElementById('sdgState');
    pctEl = document.getElementById('sdgPct');
    fileEl = document.getElementById('sdgFile');
    mirrorEl = document.getElementById('sdgMirror');
    msgEl = document.getElementById('sdgMsg');
    logEl = document.getElementById('sdgLog');
    retryEl = document.getElementById('sdgRetry');
    retryEl.onclick = function () {
      if (global.SpeechStatus && typeof global.SpeechStatus.retry === 'function') {
        global.__speechLog('Debug: manual retry requested');
        global.SpeechStatus.retry();
      }
    };
  }

  function renderLog() {
    if (!logEl) return;
    logEl.textContent = buffer.join('\n');
    logEl.scrollTop = logEl.scrollHeight;
  }

  var STATE_COLOR = {
    ready: '#22c55e', error: '#ef4444', unsupported: '#f59e0b',
    loading: '#38bdf8', preparing: '#a78bfa', idle: '#94a3b8'
  };

  function render() {
    if (!panel) return;
    var s = global.SpeechStatus || {};
    var state = s.state || 'idle';
    if (dotEl) dotEl.style.background = STATE_COLOR[state] || '#94a3b8';
    if (stateEl) {
      stateEl.textContent = state;
      stateEl.style.color = STATE_COLOR[state] || '#e2e8f0';
    }
    if (pctEl) pctEl.textContent = (s.pct || 0) + '%';
    if (fileEl) fileEl.textContent = s.file || '—';
    var src = (global.LocalEngine && global.LocalEngine.chosenSource) ? global.LocalEngine.chosenSource() : null;
    if (mirrorEl) mirrorEl.textContent = src ? src.name : '—';
    if (msgEl) msgEl.textContent = s.message || '—';
    if (retryEl) retryEl.style.display = (state === 'error' || state === 'unsupported') ? 'block' : 'none';
  }

  function initHomeStatus() {
    var card = document.getElementById('home-speech-status');
    if (!card) return;
    var badge = document.getElementById('home-speech-badge');
    var detail = document.getElementById('home-speech-detail');
    var enable = document.getElementById('home-speech-enable');
    if (enable) enable.onclick = function () {
      global.SpeechStatus?.enablePractice?.();
      update();
    };
    var previous;
    function update() {
      if (document.hidden) return;
      var engine = global.AdaptiveSpeech;
      var screen = document.getElementById('startScreen');
      var greeting = document.getElementById('step-greeting');
      var home = screen && greeting && !screen.classList.contains('hidden') &&
        !greeting.classList.contains('hidden') && !document.getElementById('preview-notes-overlay') &&
        !document.getElementById('study-resume-dialog') && !document.getElementById('game-resume-dialog');
      card.hidden = !home;
      if (!home) { card.open = false; return; }
      var speech = global.SpeechStatus || {};
      var grader = engine?.getGraderState?.();
      var recognitionReady = engine?.enabled ? engine.isReady() : speech.isReady?.();
      var color = '#93c5fd', label = '准备中', help;
      if (enable) enable.hidden = speech.microphone !== 'denied';
      if (speech.microphone === 'denied') {
        color = '#fcd34d'; label = '已跳过朗读';
        help = '麦克风未获允许。你可以继续学习。想朗读时，请先在浏览器或微信设置中允许使用麦克风，再点下面的按钮。';
      } else if (recognitionReady && (!engine?.enabled || grader === 'ready')) {
        color = '#86efac'; label = '✓ 已就绪 · 100%';
        help = '语音识别和发音评分都已准备好。';
      } else if (speech.state === 'unsupported' || speech.state === 'error' || grader === 'error') {
        color = '#fcd34d'; label = '暂未就绪';
        help = '语音暂时没有准备好。可以先学习，不用一直等。';
      } else if (recognitionReady && grader === 'idle') {
        label = '可以朗读';
        help = '语音识别已就绪。第一次录音后会开始准备发音评分。';
      } else if (recognitionReady) {
        label = '发音评分准备中';
        help = '现在可以朗读，发音评分准备好后会显示星星。';
      } else {
        var pct = Math.max(0, Math.min(99, Math.floor(Number(speech.pct) || 0)));
        label = pct > 0 && pct < 99 ? '语音识别 ' + pct + '%' : '语音识别准备中';
        help = '可以先开始学习。语音识别准备好后就能朗读。';
      }
      var key = color + label + help;
      if (key !== previous) {
        badge.style.color = color; badge.textContent = label; detail.textContent = help; previous = key;
      }
    }
    update();
    card.addEventListener('toggle', update);
    document.addEventListener('visibilitychange', update);
    setInterval(update, 350);
  }

  function init() {
    initHomeStatus();
    // With user-facing feedback enabled, do not show a separate debug control
    // unless a developer explicitly requests it. The speech log hook stays active.
    if (global.BanBanFeedback && new URLSearchParams(global.location.search).get('speechDebug') !== '1') return;
    buildPanel();
    render();
    setInterval(render, 500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window);
