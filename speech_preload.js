/* =========================================================================
 * speech_preload.js  —  invisible, eager model preload.
 * The welcome screen, Study and Game start preparation ahead of speech rounds.
 * Exposes window.SpeechStatus for the UI to read (Round B / game mode).
 * ========================================================================= */
(function (global) {
  'use strict';

  // Preview uses the same single adaptive worker as its word/sentence gates.
  // Do not load a second legacy pipeline alongside it on memory-limited tablets.
  const engine = global.AdaptiveSpeech && global.AdaptiveSpeech.enabled ? global.AdaptiveSpeech : global.LocalEngine;

  // This is a passive permissions query only. Some WebViews omit, reject
  // or never resolve it. Unknown permission must still allow a later tap.
  async function microphonePermission() {
    let timer;
    try {
      if (!navigator.permissions?.query) return 'unknown';
      const result = await Promise.race([
        navigator.permissions.query({ name: 'microphone' }),
        new Promise(resolve => { timer = setTimeout(resolve, 500); })
      ]);
      return ['denied','granted','prompt'].includes(result?.state) ? result.state : 'unknown';
    } catch { return 'unknown'; }
    finally { clearTimeout(timer); }
  }

  const SpeechStatus = {
    state: 'idle',        // idle | loading | preparing | ready | error | unsupported
    pct: 0,
    file: '',
    message: '',
    supported: !!(engine && global.Recorder && global.Recorder.isSupported && global.Recorder.isSupported()),
    _started: false,
    microphone: 'unknown',
    _checked: false,
    _checking: null,
    _session: 0,

    // A refusal suppresses future optional gates for this login only. The
    // ready recognizer can be reused after a successful user-initiated retry.
    beginSession: function () {
      this._session++;
      this.microphone = this.supported ? 'unknown' : 'unsupported';
      this._checked = false;
      this._checking = null;
      global.SpeechUI?.resetMicrophone?.();
    },
    microphoneResult: function (result) {
      this.microphone = result;
      this._checked = true;
    },
    checkPermission: function () {
      if (!this.supported || this._checked) return;
      if (!this._checking) {
        const session = this._session;
        this._checking = microphonePermission().then(result => {
          if (session !== this._session) return;
          this._checking = null;
          if (!this._checked) this.microphoneResult(result);
        });
      }
      return this._checking;
    },
    canPrompt: function () {
      return !this._checking && this.microphone !== 'denied' && this.microphone !== 'unsupported';
    },
    enablePractice: function () {
      // The next ready exercise offers the microphone again. Only pressing
      // its record button can request access or start a recording.
      this.microphoneResult('unknown');
      this.start();
    },

    isReady: function () { return this.state === 'ready'; },
    holdForMedia: function (maxWaitMs) {
      const release = engine?.holdForMedia?.();
      if (!release) return () => {};
      if (!maxWaitMs) return release;
      const timer = setTimeout(release, maxWaitMs);
      return () => { clearTimeout(timer); release(); };
    },

    // Begin preload (idempotent).
    start: async function () {
      if (!engine) { this.state = 'error'; this.message = 'engine missing'; return; }

      if (!this.supported) {
        this.microphone = 'unsupported';
        this.state = 'unsupported';
        this.message = '麦克风不可用（请在系统/微信设置中允许麦克风）';
        if (global.__speechLog) global.__speechLog('Speech: mic unsupported on this device');
        return;
      }

      const session = this._session;
      await this.checkPermission();
      if (session !== this._session) return;
      if (this._started || !this.canPrompt()) return;
      this._started = true;
      this.state = 'loading';
      try {
        engine.load((pct, file, stage) => {
          this.pct = pct;
          this.file = file || '';
          this.state = stage === 'preparing' || pct >= 100 ? 'preparing' : 'loading';
        }).then(function () {
          this.state = 'ready';
          this.pct = 100;
          this.message = '';
        }.bind(this)).catch(function (e) {
          this.state = 'error';
          this.message = (e && e.message) || 'model load failed';
          if (global.__speechLog) global.__speechLog('Speech load error: ' + this.message);
        }.bind(this));
      } catch (e) {
        this.state = 'error';
        this.message = (e && e.message) || 'preload failed';
      }
    },

    // Manual retry (wired to the debug panel's Retry button). Clears the engine's
    // in-flight load state and re-runs start(), so a student can recover from a
    // transient download failure without a full page reload.
    retry: function () {
      if (engine && typeof engine.resetLoad === 'function') {
        engine.resetLoad();
      }
      this._started = false;
      this.state = 'loading';
      this.pct = 0;
      this.file = '';
      this.message = '';
      this.start();
    }
  };

  global.SpeechStatus = SpeechStatus;

})(window);
