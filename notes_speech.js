(function () {
  'use strict';
  const { hostname } = location;
  const supportedHost = ['banban.quest', 'localhost', '127.0.0.1'].includes(hostname)
    || (window.isSecureContext && /^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)[\d.]+$/.test(hostname));
  const projectPath = /^\/Classroom-survivors(?:-preview)?(?:\/|$)/i.test(location.pathname);
  if (!supportedHost && !projectPath) return;
  const player = document.querySelector('.player'), caption = document.getElementById('nowPlaying');
  if (!player || !caption) return;
  const controls = document.createElement('div'); controls.className = 'notes-speech';
  const mic = document.createElement('button'), replay = document.createElement('button'), status = document.createElement('small');
  mic.id = 'notes-mic'; mic.type = replay.type = 'button'; mic.textContent = '🎙️ 试试麦克风'; mic.disabled = mic.hidden = true;
  mic.setAttribute('aria-label', '试试麦克风'); mic.setAttribute('aria-pressed', 'false');
  replay.id = 'notes-recording'; replay.textContent = '▷ 听我的录音'; replay.disabled = true;
  status.id = 'notes-speech-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  controls.append(mic, replay, status); player.append(controls);
  if (window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty("--notes-player-height", player.offsetHeight + "px")).observe(player);
  let target = null, phase = 'idle', generation = 0, recorder = null, assessment = null, timer = null, recordingURL = null, ownAudio = null, runtime = null;
  let RecorderClass = null, recorderLoading = null, microphoneOpened = false, recognizer = null, warming = null, preparationFailed = false;
  const micIntro = '如果弹出提示，请点「允许」。';
  const noTarget = '先点一个单词或句子，再点麦克风试读。';
  const message = text => { status.textContent = text; };
  message(noTarget);
  function micDiagnostic(value) {
    try { (window.ClientDiagnostics || parent.ClientDiagnostics)?.record('speech', 'notes: microphone ' + value); } catch (_) {}
  }
  function sessionSpeech() {
    try { return parent.SpeechStatus; } catch (_) { return null; }
  }
  function canPractice() { return !!target && (target.text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length >= 1; }
  function idle() {
    phase = 'idle';
    mic.hidden = sessionSpeech()?.microphone === 'denied' || !canPractice() || !RecorderClass?.isSupported() || !recognizer?.isReady?.();
    mic.disabled = mic.hidden;
    mic.setAttribute('aria-label', microphoneOpened ? '开始录音' : '试试麦克风');
    mic.textContent = microphoneOpened ? '🎤 试着读' : '🎙️ 试试麦克风';
    mic.setAttribute('aria-pressed', 'false');
  }
  function cancel() {
    generation++; clearTimeout(timer); if (assessment) assessment.abort(); assessment = null;
    if (recorder) recorder.cancel(); recorder = null;
    if (ownAudio) { ownAudio.pause(); ownAudio.removeAttribute('src'); ownAudio.load(); ownAudio = null; }
    idle();
  }
  function discard() { if (recordingURL) URL.revokeObjectURL(recordingURL); recordingURL = null; replay.disabled = true; }
  function render(words) {
    if (window.InteractiveNotesPOC?.renderFeedback?.(words, target)) return;
    const displayText = target.displayText || target.text;
    caption.replaceChildren(); let index = 0, offset = 0;
    for (const match of displayText.matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)) {
      caption.append(document.createTextNode(displayText.slice(offset, match.index)));
      const span = document.createElement('span'); span.textContent = match[0];
      const w = words && words[index];
      const cls = [];
      if (w?.heardClear === true) cls.push('notes-heard');
      if (w?.grade === 'yellow') cls.push('notes-grade-yellow');
      else if (w?.grade === 'red') cls.push('notes-grade-red');
      if (cls.length) span.className = cls.join(' ');
      if ((w?.grade === 'yellow' || w?.grade === 'red') && w?.tip) span.title = w.tip;
      caption.append(span); index++; offset = match.index + match[0].length;
    }
    caption.append(document.createTextNode(displayText.slice(offset)));
  }
  function starFx() {
    try { return window.SpeechStarFx || (parent !== window ? parent.SpeechStarFx : null); } catch (_) { return window.SpeechStarFx || null; }
  }
  function script(src) {
    return new Promise((resolve, reject) => { const el = document.createElement('script'); el.src = src; el.onload = resolve; el.onerror = () => { el.remove(); reject(new Error('load')); }; document.head.append(el); });
  }
  function prepareRecorder() {
    if (RecorderClass || recorderLoading) return;
    try { RecorderClass = parent.Recorder; } catch (_) {}
    RecorderClass ||= window.Recorder;
    if (RecorderClass) { idle(); return; }
    recorderLoading = script('speech_recorder.js?v=2026-11-02c').then(() => {
      RecorderClass = window.Recorder;
      if (phase === 'idle') idle();
      if (canPractice()) prepareSpeech();
    }).catch(() => {
      if (canPractice()) message('麦克风暂时打不开。你可以继续点读。');
    }).finally(() => { recorderLoading = null; });
  }
  async function engine() {
    try { if (parent !== window && parent.AdaptiveSpeech?.enabled) return parent.AdaptiveSpeech; } catch (_) {}
    if (!runtime) runtime = (async () => {
      if (!window.AdaptiveSpeech?.enabled) {
        if (typeof SPEECH_PRACTICE_ENABLED === 'undefined') await script('config.js?v=2026-11-27a');
        await script('speech_adaptive_app.js?v=2026-12-17a');
      }
      if (!window.AdaptiveSpeech?.enabled) throw new Error('Adaptive speech unavailable');
      return window.AdaptiveSpeech;
    })().catch(error => { runtime = null; throw error; });
    return runtime;
  }
  function readyChanged() {
    if (phase !== 'idle') return;
    const wasHidden = mic.hidden;
    idle();
    if (!mic.hidden && wasHidden && !microphoneOpened) message(micIntro);
    if (mic.hidden && !wasHidden) message('');
  }
  window.addEventListener('speech-recognizer-ready', readyChanged);
  try { if (parent !== window) parent.addEventListener('speech-recognizer-ready', readyChanged); } catch (_) {}

  function prepareSpeech() {
    if (sessionSpeech()?.microphone === 'denied') return;
    prepareRecorder();
    if (!RecorderClass?.isSupported() || warming || preparationFailed || recognizer?.isReady?.()) return;
    warming = engine().then(async api => {
      recognizer = api;
      // Listening and target selection are never gated by this background load.
      const session = sessionSpeech();
      await session?.checkPermission?.();
      if (session?.microphone === 'denied') {
        message('已跳过朗读，可以继续点读。');
        return;
      }
      return api.load();
    }).then(readyChanged).catch(() => {
      // Do not restart a failing worker on every vocabulary tap.
      preparationFailed = true;
      if (phase === 'idle') idle();
    }).finally(() => { warming = null; });
  }
  window.addEventListener('online', () => {
    if (!preparationFailed || !canPractice()) return;
    preparationFailed = false;
    prepareSpeech();
  });
  async function finish(ticket) {
    clearTimeout(timer); phase = 'checking'; mic.disabled = true; mic.textContent = '正在听…'; message('正在听你的录音…');
    const active = recorder; recorder = null;
    try {
      const blob = await active.stop();
      if (ticket !== generation) return;
      if (!recognizer?.isReady?.()) { message('语音识别暂未就绪，可以继续听。'); return; }
      if (!blob || blob.size < 1000) { message('录音太短了，再试一次吧。'); return; }
      discard(); recordingURL = URL.createObjectURL(blob); replay.disabled = false;
      assessment = new AbortController(); timer = setTimeout(() => { cancel(); message('这次等得有点久，可以再试一次。'); }, 90000);
      if (!recognizer?.isReady?.()) { message('语音识别暂未就绪，可以继续听。'); return; }
      const result = await recognizer.transcribe(blob, {
        target: target.text, assessmentProfile: target.assessmentProfile, signal: assessment.signal,
        onProgress: percent => { if (ticket === generation && percent < 100) message('正在准备朗读功能 ' + Math.round(percent) + '%。你也可以继续点读。'); }
      });
      if (ticket !== generation) return;
      render(target.pictureBookPage && window.PhonicsPictureBookContent ? PhonicsPictureBookContent.assess(result.text, PhonicsPictureBookContent.pages[target.pictureBookPage - 1], result) : result.targetWords);
      if (result.phonicsAudioDetected === false) {
        message('没有听到清楚的声音，请靠近麦克风再读一次。');
      } else if (result.targetStatus === 'unavailable') {
        message('暂时没能检查这些词。可以听自己的录音，或再试一次。');
      } else if (result.pronunciation?.hasSpeech && result.pronunciation?.stars > 0) {
        const s = Math.max(1, Math.min(3, Math.round(result.pronunciation.stars)));
        const fx = starFx();
        if (fx) fx.play(s);
        if (fx?.renderInlineStars) {
          status.replaceChildren(document.importNode(fx.renderInlineStars(s), true), document.createTextNode(' 绿色很清楚，黄色可再饱满一点，红色请再试一次。'));
        } else {
          message('绿色很清楚，黄色可再饱满一点，红色请再试一次。');
        }
      } else {
        message('绿色是听清的词。可以听自己的录音，或再试一次。');
      }
    } catch (_) { if (ticket === generation) message('这次没听清。可以听自己的录音，或再试一次。'); }
    finally { if (ticket === generation) { clearTimeout(timer); assessment = null; idle(); } }
  }
  mic.addEventListener('click', async () => {
    starFx()?.unlockAudio();
    if (phase === 'recording') { finish(generation); return; }
    if (!canPractice() || phase !== 'idle' || !RecorderClass || !recognizer?.isReady?.()) return;
    cancel(); const ticket = generation; discard(); render();
    if (window.InteractiveNotesPOC.prepareRecording) window.InteractiveNotesPOC.prepareRecording();
    else window.InteractiveNotesPOC.pause();
    phase = 'starting'; mic.disabled = true; message(microphoneOpened ? '正在打开麦克风…' : micIntro);
    timer = setTimeout(() => { cancel(); message('麦克风还没打开。你可以继续点读，或再试一次。'); }, 15000);
    try {
      if (!RecorderClass.isSupported()) throw new Error('unsupported');
      recorder = new RecorderClass({ preserveOnset: true });
      await recorder.start();
      if (ticket !== generation) return;
      microphoneOpened = true;
      sessionSpeech()?.microphoneResult?.('opened');
      clearTimeout(timer); phase = 'recording'; mic.disabled = false; mic.textContent = '■ 停止录音'; mic.setAttribute('aria-label', '停止录音'); mic.setAttribute('aria-pressed', 'true');
      window.InteractiveNotesPOC.recordingStarted?.();
      message('正在录音，读完再点一次麦克风。');
      timer = setTimeout(() => { if (ticket === generation) finish(ticket); }, 20000);
    } catch (error) {
      if (ticket !== generation) return;
      microphoneOpened = false;
      const blocked = ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error.name);
      if (blocked) sessionSpeech()?.microphoneResult?.('denied');
      micDiagnostic(blocked ? 'blocked' : 'unavailable');
      cancel();
      message('麦克风打不开。你可以继续点读。');
    }
  });
  replay.addEventListener('click', () => {
    if (!canPractice() || !recordingURL || phase !== 'idle') return;
    window.InteractiveNotesPOC.pause(); if (ownAudio) ownAudio.pause(); ownAudio = new Audio(recordingURL);
    ownAudio.play().catch(() => message('录音暂时没能播放，请再点一次。'));
  });
  window.addEventListener('notes-select', event => {
    const changed = !target || target.id !== event.detail.id;
    const interrupted = phase !== 'idle';
    cancel(); target = event.detail; idle();
    if (changed) discard();
    if (canPractice()) prepareSpeech();
    if (changed || interrupted) message(!canPractice() ? noTarget
      : sessionSpeech()?.microphone === 'denied' ? '已跳过朗读，可以继续点读。'
      : microphoneOpened ? '点麦克风试读，读完再点一次停止。'
      : !mic.hidden ? micIntro : '正在打开朗读按钮…');
  });
  window.addEventListener('notes-playback', () => {
    if (phase === 'idle' && !ownAudio) return;
    const interrupted = phase !== 'idle';
    cancel();
    if (interrupted) message('已停止录音。可以继续点读或试读。');
  });
  document.getElementById('stop').addEventListener('click', () => { cancel(); message('已停止。可以继续点读或试读。'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (['starting', 'recording'].includes(phase) || ownAudio)) { cancel(); discard(); message('已停止录音。'); } });
  function dispose() { cancel(); discard(); target = null; idle(); }
  prepareRecorder();
  window.NotesSpeech = { dispose };
  window.addEventListener('pagehide', event => {
    dispose();
    if (!event.persisted) {
      try { if (parent !== window) parent.removeEventListener('speech-recognizer-ready', readyChanged); } catch (_) {}
    }
  });
})();
