// Suara "Lintasan Senja": semua disintesis WebAudio — deru mesin mengikuti
// kecepatan, musik chiptune ringan, dan efek tabrakan, selip, serta pickup.
// Tidak ada file audio; semuanya lahir dari osilator dan noise.
import { AUDIO } from './config.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let musicTimer = null;
  let step = 0;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = AUDIO.engineBaseHz;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  // Melodi balapan: bass berjalan + lead pentatonik, 16 langkah per putaran.
  const bassLine = [110, 0, 110, 0, 130.8, 0, 110, 0, 98, 0, 98, 0, 146.8, 0, 130.8, 0];
  const leadLine = [440, 0, 523.25, 659.25, 0, 523.25, 440, 0, 392, 0, 440, 523.25, 587.33, 0, 523.25, 0];
  function musicStep() {
    if (!ctx || muted) return;
    const i = step % 16;
    const bass = bassLine[i];
    const lead = leadLine[i];
    if (bass) tone(bass, 0.22, 'triangle', 0.16);
    if (lead) tone(lead, 0.2, 'square', 0.05);
    step += 1;
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    startMusic() {
      if (!ensure() || musicTimer) return;
      musicTimer = setInterval(musicStep, (60 / AUDIO.musicTempo / 4) * 1000);
    },
    stopMusic() {
      if (musicTimer) clearInterval(musicTimer);
      musicTimer = null;
    },
    setEngine(speedRatio, racing) {
      if (!ctx || !engineOsc || !Number.isFinite(speedRatio)) return;
      const target = racing && !muted
        ? AUDIO.engineBaseHz + (AUDIO.engineTopHz - AUDIO.engineBaseHz) * speedRatio
        : AUDIO.engineBaseHz * 0.7;
      engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(racing && !muted ? 0.05 + speedRatio * 0.05 : 0, ctx.currentTime, 0.1);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1800, ctx.currentTime, 0.1);
    },
    setSkid(on) {
      if (!ctx) return;
      if (on && !this._skid) {
        const len = ctx.sampleRate;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 2400;
        const g = ctx.createGain();
        g.gain.value = 0.05;
        src.connect(f);
        f.connect(g);
        g.connect(master);
        src.start();
        this._skid = { src, g };
      } else if (!on && this._skid) {
        try { this._skid.src.stop(); } catch { /* sudah berhenti */ }
        this._skid = null;
      }
    },
    beep(final) {
      tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12);
    },
    pickup() {
      tone(660, 0.1, 'sine', 0.16);
      tone(880, 0.14, 'sine', 0.16, 0.08);
      tone(1320, 0.2, 'sine', 0.12, 0.16);
    },
    crash(hard) {
      noise(0.25, hard ? 0.5 : 0.25, 300);
      tone(90, 0.3, 'sine', 0.3, 0, 40);
    },
    overtake() {
      tone(523.25, 0.09, 'triangle', 0.12);
      tone(783.99, 0.12, 'triangle', 0.12, 0.07);
    },
    lap() {
      tone(523.25, 0.12, 'square', 0.1);
      tone(659.25, 0.12, 'square', 0.1, 0.1);
      tone(783.99, 0.22, 'square', 0.12, 0.2);
    },
    finish() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.3, 'square', 0.12, i * 0.13));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    get ready() { return started; },
  };
}
