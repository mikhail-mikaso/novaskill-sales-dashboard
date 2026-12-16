/**
 * NovaSkill — Процедурный движок UI-звуков (SFX) и фоновой ambient-музыки
 * Построен на чистом Web Audio API (без внешних аудиофайлов и зависимостей).
 * Уважает политику автовоспроизведения браузеров: запускается по клику пользователя.
 */
window.NovaSound = (function () {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let delayNode = null;
  let delayFeedback = null;

  let sfxEnabled = true;
  let musicPlaying = false;
  let musicTimer = null;
  let arpTimer = null;
  let chordStep = 0;
  let arpStep = 0;
  let lastStatus = 'balance';

  // Спокойная вдохновляющая гармония в стиле Apple/Stripe Keynote (Dmaj9 -> Bm9 -> Gmaj9 -> A6sus4)
  const CHORDS = [
    { bass: 73.42, pad: [293.66, 369.99, 440.0, 554.37, 659.25], arp: [587.33, 739.99, 880.0, 1108.73] }, // Dmaj9
    { bass: 61.74, pad: [246.94, 293.66, 369.99, 440.0, 554.37], arp: [493.88, 587.33, 739.99, 880.0] },   // Bm9
    { bass: 98.0,  pad: [246.94, 293.66, 369.99, 440.0, 587.33], arp: [587.33, 659.25, 739.99, 987.77] },  // Gmaj9
    { bass: 55.0,  pad: [220.0,  293.66, 329.63, 440.0, 554.37], arp: [554.37, 659.25, 880.0, 1108.73] },  // A6sus4
  ];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.9;
    masterGain.connect(ctx.destination);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = sfxEnabled ? 0.5 : 0;
    sfxGain.connect(masterGain);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.0001;
    musicGain.connect(masterGain);

    // Мягкий пространственный дилей для кристальной глубины
    delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.38;
    delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.32;

    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1800;

    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayFilter.connect(musicGain);

    return true;
  }

  /* ========================================================================
     UI-звуки (SFX): тактильные, деликатные, в духе Linear / Apple
     ======================================================================== */

  function playTone({ freq, type = 'sine', duration = 0.09, gain = 0.14, delay = 0, filterFreq = 2600, pan = 0 }) {
    if (!sfxEnabled || !ensureContext()) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      filter.connect(panner);
      panner.connect(g);
    } else {
      filter.connect(g);
    }
    g.connect(sfxGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playPeriodClick(idx) {
    const freqs = [523.25, 587.33, 659.25]; // C5 -> D5 -> E5 по мере роста потока
    const base = freqs[idx] || 587.33;
    playTone({ freq: base, type: 'triangle', duration: 0.085, gain: 0.14, filterFreq: 2400 });
    playTone({ freq: base * 1.5, type: 'sine', duration: 0.11, gain: 0.06, delay: 0.018, filterFreq: 3200 });
  }

  function playFunnelSwitch(mode) {
    if (mode === 'hot') {
      playTone({ freq: 587.33, type: 'triangle', duration: 0.12, gain: 0.12, pan: -0.15 });
      playTone({ freq: 739.99, type: 'sine', duration: 0.14, gain: 0.10, delay: 0.045, pan: 0.05 });
      playTone({ freq: 880.0, type: 'sine', duration: 0.18, gain: 0.09, delay: 0.09, pan: 0.2 });
    } else {
      playTone({ freq: 523.25, type: 'triangle', duration: 0.11, gain: 0.11, pan: 0.1 });
      playTone({ freq: 659.25, type: 'sine', duration: 0.14, gain: 0.08, delay: 0.04, pan: -0.1 });
    }
  }

  function playSliderTick(reps, status) {
    // Тактильный щелчок деления (как колёсико Digital Crown)
    const tickFreq = 340 + (reps - 4) * 44;
    playTone({ freq: tickFreq, type: 'triangle', duration: 0.032, gain: 0.11, filterFreq: 2200 });

    // При переходе границы статуса — мягкая тональная подсказка
    if (status !== lastStatus) {
      lastStatus = status;
      if (status === 'deficit') {
        playTone({ freq: 246.94, type: 'sine', duration: 0.16, gain: 0.10, delay: 0.02, filterFreq: 900 });
      } else if (status === 'balance') {
        playTone({ freq: 587.33, type: 'sine', duration: 0.16, gain: 0.09, delay: 0.02 });
        playTone({ freq: 880.0, type: 'sine', duration: 0.2, gain: 0.07, delay: 0.06 });
      } else {
        playTone({ freq: 659.25, type: 'sine', duration: 0.16, gain: 0.09, delay: 0.02 });
        playTone({ freq: 987.77, type: 'sine', duration: 0.22, gain: 0.07, delay: 0.06 });
      }
    }
  }

  function playModalOpen() {
    const notes = [440.0, 554.37, 659.25, 880.0];
    notes.forEach((f, i) => {
      playTone({
        freq: f,
        type: 'sine',
        duration: 0.26,
        gain: 0.085,
        delay: i * 0.038,
        filterFreq: 3000,
        pan: (i - 1.5) * 0.18,
      });
    });
  }

  function playModalClose() {
    playTone({ freq: 587.33, type: 'sine', duration: 0.11, gain: 0.07 });
    playTone({ freq: 440.0, type: 'sine', duration: 0.14, gain: 0.06, delay: 0.035 });
  }

  /* ========================================================================
     Генеративный Ambient-саундтрек (Executive Focus Pad + Soft Bell Arp)
     ======================================================================== */

  function triggerChord() {
    if (!musicPlaying || !ctx) return;
    const chord = CHORDS[chordStep % CHORDS.length];
    const now = ctx.currentTime;
    const dur = 4.6;

    // 1. Глубокий мягкий бас
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    const bassFilter = ctx.createBiquadFilter();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(chord.bass, now);
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(220, now);

    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.18, now + 0.9);
    bassGain.gain.setValueAtTime(0.16, now + dur - 1.1);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    bassOsc.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(musicGain);
    bassOsc.start(now);
    bassOsc.stop(now + dur + 0.1);

    // 2. Тёплый стеклянный аккордовый пэд (легкая расстройка для ширины)
    chord.pad.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i - 2) * 3.5, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.linearRampToValueAtTime(1180, now + dur * 0.45);
      filter.frequency.linearRampToValueAtTime(640, now + dur);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.042, now + 1.1);
      g.gain.setValueAtTime(0.036, now + dur - 1.2);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(filter);
      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.value = (i - 2) * 0.24;
        filter.connect(pan);
        pan.connect(g);
      } else {
        filter.connect(g);
      }
      g.connect(musicGain);

      osc.start(now);
      osc.stop(now + dur + 0.15);
    });

    chordStep++;
  }

  function triggerArpNote() {
    if (!musicPlaying || !ctx) return;
    // Не играем каждый такт — оставляем «воздух» для благородного ambient-звучания
    if (arpStep % 3 === 2) {
      arpStep++;
      return;
    }

    const activeChord = CHORDS[(chordStep - 1 + CHORDS.length) % CHORDS.length];
    const freq = activeChord.arp[arpStep % activeChord.arp.length];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    osc.connect(filter);
    filter.connect(g);
    g.connect(musicGain);
    g.connect(delayNode);

    osc.start(now);
    osc.stop(now + 1.2);

    arpStep++;
  }

  function startMusic() {
    if (musicPlaying) return true;
    if (!ensureContext()) return false;

    musicPlaying = true;
    const now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(Math.max(musicGain.gain.value, 0.0001), now);
    musicGain.gain.linearRampToValueAtTime(0.68, now + 1.1);

    triggerChord();
    musicTimer = setInterval(triggerChord, 4100);
    arpTimer = setInterval(triggerArpNote, 680);
    return true;
  }

  function stopMusic() {
    if (!musicPlaying) return;
    musicPlaying = false;
    clearInterval(musicTimer);
    clearInterval(arpTimer);
    musicTimer = null;
    arpTimer = null;

    if (ctx && musicGain) {
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setValueAtTime(musicGain.gain.value, now);
      musicGain.gain.linearRampToValueAtTime(0.0001, now + 0.45);
    }
  }

  function toggleMusic() {
    if (musicPlaying) {
      stopMusic();
    } else {
      startMusic();
    }
    return musicPlaying;
  }

  /**
   * Кинематографичный вход: шумовой «вжух» + раскрытие аккорда.
   */
  function playIntro() {
    if (!ensureContext()) return;
    const now = ctx.currentTime;

    // 1. Riser: отфильтрованный белый шум с нарастающей частотой
    const len = Math.floor(ctx.sampleRate * 1.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(300, now);
    bp.frequency.exponentialRampToValueAtTime(5200, now + 1.3);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.exponentialRampToValueAtTime(0.16, now + 1.15);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(masterGain);
    noise.start(now);
    noise.stop(now + 1.6);

    // 2. Раскрытие аккорда D-маж9 в момент «удара»
    const hit = now + 1.2;
    [146.83, 220.0, 293.66, 369.99, 440.0, 659.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = i < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, hit);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, hit);
      lp.frequency.exponentialRampToValueAtTime(3200, hit + 0.6);
      g.gain.setValueAtTime(0.0001, hit);
      g.gain.linearRampToValueAtTime(0.07, hit + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, hit + 2.6);
      osc.connect(lp);
      lp.connect(g);
      g.connect(masterGain);
      if (delayNode) g.connect(delayNode);
      osc.start(hit);
      osc.stop(hit + 2.7);
    });
  }

  /**
   * Попытка автозапуска музыки без клика. Браузеры разрешают это только
   * для сайтов с высокой «вовлечённостью»; иначе вернётся false.
   */
  function tryAutoplay() {
    if (!ensureContext()) return Promise.resolve(false);
    return ctx.resume()
      .catch(() => {})
      .then(() => {
        if (ctx.state === 'running') {
          startMusic();
          return true;
        }
        return false;
      });
  }

  function toggleSfx() {
    sfxEnabled = !sfxEnabled;
    if (ctx && sfxGain) {
      sfxGain.gain.setValueAtTime(sfxEnabled ? 0.5 : 0, ctx.currentTime);
    }
    if (sfxEnabled) {
      playPeriodClick(2);
    }
    return sfxEnabled;
  }

  return {
    playPeriodClick,
    playFunnelSwitch,
    playSliderTick,
    playModalOpen,
    playModalClose,
    playIntro,
    tryAutoplay,
    startMusic,
    stopMusic,
    toggleMusic,
    toggleSfx,
    isMusicPlaying: () => musicPlaying,
    isSfxEnabled: () => sfxEnabled,
  };
})();
