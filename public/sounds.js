'use strict';
// Sons sintetizados do Fliperama do Sofá (WebAudio, sem arquivos).
(function () {
  let ctx = null;
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, start, dur, type = 'sine', vol = 0.16) {
    const audio = ensure();
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const t0 = audio.currentTime + start;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  const SOUNDS = {
    click: () => tone(660, 0, 0.08, 'triangle', 0.08),
    join: () => { tone(523, 0, 0.12, 'triangle'); tone(784, 0.09, 0.16, 'triangle'); },
    start: () => { tone(523, 0, 0.12, 'square', 0.07); tone(659, 0.1, 0.12, 'square', 0.07); tone(784, 0.2, 0.22, 'square', 0.07); },
    correct: () => { tone(784, 0, 0.12, 'triangle'); tone(1047, 0.09, 0.2, 'triangle'); },
    wrong: () => tone(196, 0, 0.28, 'sawtooth', 0.07),
    reveal: () => { tone(440, 0, 0.1, 'triangle'); tone(587, 0.08, 0.1, 'triangle'); tone(880, 0.16, 0.18, 'triangle'); },
    stop: () => { tone(880, 0, 0.09, 'square', 0.09); tone(880, 0.13, 0.09, 'square', 0.09); tone(1175, 0.26, 0.25, 'square', 0.09); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.28, 'triangle', 0.15)),
    tick: () => tone(990, 0, 0.05, 'square', 0.05),
  };
  window.FliperamaSound = {
    play(name) { try { SOUNDS[name]?.(); } catch { /* sem som, sem problema */ } },
    unlock() { ensure(); },
  };
  document.addEventListener('pointerdown', () => ensure(), { once: true });
})();
