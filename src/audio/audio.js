// Procedural WebAudio: synthesized SFX, positional ambience and a generative
// medieval score (lute plucks, recorder, pads, frame drums) that follows the
// day, the night, combat and boss fights.
const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);

export class Audio {
  constructor() {
    this.ctx = null; this.ready = false;
    this.vol = { master: 0.8, sfx: 0.9, music: 0.55, amb: 0.7 };
    this.muted = false;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.mode = 'explore'; this.nextMode = 'explore';
    this.plucks = new Map();
    this.amb = {};
    this.lastPlay = {};
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(this.master); this.bus = comp;
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.music.connect(comp);
    this.ambG = ctx.createGain(); this.ambG.connect(comp);
    // reverb send
    this.verb = ctx.createConvolver(); this.verb.buffer = this._impulse(2.6, 2.2);
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 1; this.verbIn.connect(this.verb);
    const vg = ctx.createGain(); vg.gain.value = 0.55; this.verb.connect(vg); vg.connect(comp);
    // noise
    const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // music buses per layer
    this.mus = {};
    for (const k of ['explore', 'night', 'combat', 'boss', 'war', 'march']) { const g = ctx.createGain(); g.gain.value = k === this.mode ? 1 : 0; g.connect(this.music); g.connect(this.verbIn); this.mus[k] = g; }
    this.applyVolume();
    this._startAmbience();
    this.beat = 0; this.nextT = ctx.currentTime + 0.3; this.bar = 0;
    this.melody = { note: 0, rest: 0 };
    this.sched = setInterval(() => this._schedule(), 40);
    this.ready = true;
  }

  applyVolume() {
    if (!this.ctx) return;
    const m = this.muted ? 0 : this.vol.master;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.05);
    this.sfx.gain.value = this.vol.sfx;
    this.music.gain.value = this.vol.music * 0.5;
    this.ambG.gain.value = this.vol.amb;
  }
  setMuted(m) { this.muted = m; this.applyVolume(); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  _impulse(dur, decay) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }

  // ------------------------------------------------------------- primitives
  _out(vol, pos, verb = 0) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let v = vol;
    let pan = 0;
    if (pos) {
      const L = this.listener, dx = pos.x - L.x, dz = pos.z - L.z, d = Math.hypot(dx, dz);
      v *= 1 / (1 + (d / 7) ** 1.6);
      if (v < 0.01) return null;
      const ang = Math.atan2(dx, dz);
      // listener faces -z rotated by yaw; right vector = (cos yaw, -sin yaw)
      const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
      pan = d > 0.5 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) * 0.8 : 0;
    }
    g.gain.value = v;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfx); if (verb) { const s = ctx.createGain(); s.gain.value = verb; p.connect(s); s.connect(this.verbIn); } }
    else { g.connect(this.sfx); if (verb) { const s = ctx.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verbIn); } }
    return g;
  }
  _osc(dest, type, f0, f1, t, dur, a = 0.005, peak = 1, curve = 'exp') {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) { if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); else o.frequency.linearRampToValueAtTime(f1, t + dur); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  _noise(dest, t, dur, type, f0, f1, q = 1, peak = 1, a = 0.004) {
    const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = type; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  _voice(dest, t, f, dur, formants, peak = 0.5, vib = 0) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + dur);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.06; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [ff, q] of formants) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; o.connect(bp); bp.connect(g); }
    g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  _bell(dest, t, f, dur, peak = 0.3) {
    for (const [r, a] of [[1, 1], [2.0, 0.5], [2.76, 0.35], [5.4, 0.18], [8.9, 0.08]]) this._osc(dest, 'sine', f * r, f * r, t, dur / Math.sqrt(r), 0.003, peak * a);
  }
  _pluckBuf(midi) {
    if (this.plucks.has(midi)) return this.plucks.get(midi);
    const ctx = this.ctx, sr = ctx.sampleRate, f = NOTE(midi), N = Math.floor(sr * 2.4);
    const buf = ctx.createBuffer(1, N, sr), d = buf.getChannelData(0);
    const P = Math.max(2, Math.round(sr / f)), ring = new Float32Array(P);
    for (let i = 0; i < P; i++) ring[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / P * Math.PI));
    let idx = 0, last = 0;
    const damp = 0.996 - Math.min(0.012, f / 60000);
    for (let i = 0; i < N; i++) {
      const v = ring[idx]; const nv = (v + last) * 0.5 * damp; last = v; ring[idx] = nv; idx = (idx + 1) % P;
      d[i] = v * (i < 40 ? i / 40 : 1);
    }
    this.plucks.set(midi, buf);
    return buf;
  }
  _pluck(dest, t, midi, vol = 0.4, dur = 2.2) {
    const s = this.ctx.createBufferSource(); s.buffer = this._pluckBuf(midi);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0.0001, t + dur * 0.6, dur * 0.25);
    s.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.2);
  }

  // ------------------------------------------------------------- SFX
  play(name, vol = 1, pos = null) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.005;
    const now = performance.now();
    if (this.lastPlay[name] && now - this.lastPlay[name] < 30) return;
    this.lastPlay[name] = now;
    const o = this._out(vol, pos, 0);
    if (!o) return;
    const N = (...a) => this._noise(o, t, ...a), O = (...a) => this._osc(o, ...a);
    switch (name) {
      case 'swing': N(0.24, 'bandpass', 500, 2600, 1.2, 0.5, 0.06); N(0.18, 'highpass', 3000, 5000, 0.7, 0.12, 0.05); break;
      case 'heavySwing': N(0.4, 'bandpass', 300, 1800, 1.0, 0.7, 0.1); O('sine', 90, 50, t, 0.3, 0.05, 0.2); break;
      case 'charge': O('triangle', 220, 440, t, 0.7, 0.2, 0.06, 'lin'); break;
      case 'dodge': N(0.3, 'bandpass', 300, 900, 0.8, 0.45, 0.05); break;
      case 'whiff': N(0.2, 'bandpass', 700, 1600, 1, 0.25, 0.05); break;
      case 'hitFlesh': O('sine', 160, 45, t, 0.18, 0.003, 0.9); N(0.12, 'lowpass', 2400, 400, 0.8, 0.8); N(0.08, 'bandpass', 1400, 900, 2, 0.4); break;
      case 'hitBone': N(0.07, 'bandpass', 2600, 1800, 3, 0.9); N(0.12, 'bandpass', 900, 600, 4, 0.5); O('square', 600, 300, t, 0.05, 0.002, 0.15); break;
      case 'crit': O('sine', 120, 35, t, 0.35, 0.003, 1); N(0.25, 'lowpass', 3000, 300, 0.7, 0.9); break;
      case 'clang': for (const [f, a] of [[523, 0.5], [1340, 0.35], [2210, 0.25], [3170, 0.18], [4410, 0.1]]) O('sine', f, f * 0.995, t, 0.7, 0.002, a); N(0.05, 'highpass', 3000, 3000, 1, 0.6); break;
      case 'block': O('sine', 180, 90, t, 0.15, 0.002, 0.8); N(0.1, 'lowpass', 1500, 300, 1, 0.7); for (const f of [700, 1650]) O('sine', f, f, t, 0.35, 0.002, 0.15); break;
      case 'parry': for (const [f, a] of [[880, 0.5], [1760, 0.35], [2630, 0.3], [3950, 0.2], [5270, 0.1]]) O('sine', f, f, t, 1.2, 0.002, a); N(0.08, 'highpass', 2500, 2500, 1, 0.8); this._noise(this.verbIn, t, 0.6, 'bandpass', 4000, 6000, 3, 0.15); break;
      case 'shieldUp': N(0.12, 'lowpass', 900, 400, 1, 0.25); break;
      case 'jump': N(0.15, 'lowpass', 800, 300, 1, 0.25); break;
      case 'land': O('sine', 90, 40, t, 0.15, 0.003, 0.6); N(0.12, 'lowpass', 600, 200, 1, 0.5); break;
      case 'hurt': this._voice(o, t, rnd(120, 150), 0.32, [[600, 6], [1050, 8]], 0.9); O('sine', 100, 40, t, 0.2, 0.003, 0.6); break;
      case 'hitPlayer': O('sine', 120, 40, t, 0.2, 0.003, 0.9); N(0.15, 'lowpass', 1800, 300, 1, 0.7); break;
      case 'bite': N(0.06, 'bandpass', 2000, 1500, 2, 1); O('square', 300, 120, t, 0.06, 0.002, 0.2); break;
      case 'gulp': for (let i = 0; i < 3; i++) this._osc(o, 'sine', 300, 160, t + i * 0.18, 0.12, 0.01, 0.4); break;
      case 'cork': O('sine', 900, 300, t, 0.08, 0.002, 0.5); break;
      case 'coin': O('sine', 1900, 1900, t, 0.18, 0.002, 0.25); this._osc(o, 'sine', 2550, 2550, t + 0.06, 0.3, 0.002, 0.22); break;
      case 'chest': { const s = ctx.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(70, t); s.frequency.linearRampToValueAtTime(130, t + 0.5); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55); s.connect(bp); bp.connect(g); g.connect(o); s.start(t); s.stop(t + 0.6); this._osc(o, 'sine', 110, 50, t + 0.55, 0.2, 0.003, 0.7); for (let i = 0; i < 6; i++) this._osc(this.verbIn, 'sine', NOTE(76 + [0, 4, 7, 12, 16, 19][i]), NOTE(76 + [0, 4, 7, 12, 16, 19][i]), t + 0.6 + i * 0.06, 0.6, 0.003, 0.12); break; }
      case 'levelup': [62, 66, 69, 74, 78, 81].forEach((m, i) => { this._pluck(o, t + i * 0.08, m, 0.5); this._osc(this.verbIn, 'triangle', NOTE(m + 12), NOTE(m + 12), t + i * 0.08, 0.8, 0.01, 0.08); }); break;
      case 'quest': [[62, 66, 69], [64, 67, 71], [66, 69, 74]].forEach((ch, i) => ch.forEach((m) => { this._osc(o, 'sawtooth', NOTE(m), NOTE(m), t + i * 0.28, i === 2 ? 1.4 : 0.32, 0.02, 0.07); this._osc(this.verbIn, 'triangle', NOTE(m), NOTE(m), t + i * 0.28, 1.2, 0.02, 0.06); })); break;
      case 'relic': for (let i = 0; i < 14; i++) { const f = NOTE(74 + [0, 3, 7, 10, 12, 15, 19][i % 7] + (i > 6 ? 12 : 0)); this._osc(this.verbIn, 'sine', f, f, t + i * 0.05, 1.4, 0.01, 0.12); } O('sine', 70, 70, t, 2, 0.4, 0.3); break;
      case 'beacon': N(1.2, 'lowpass', 200, 3000, 0.8, 0.8, 0.3); O('sine', 60, 120, t, 1.5, 0.3, 0.4); this._bell(this.verbIn, t + 0.3, 196, 3, 0.25); break;
      case 'growl': { this._voice(o, t, rnd(85, 100), 1.0, [[400, 3], [900, 5]], 0.7, 18); break; }
      case 'snarl': this._voice(o, t, rnd(130, 160), 0.4, [[600, 3], [1400, 4]], 0.7, 25); break;
      case 'howl': { const os = ctx.createOscillator(); os.type = 'sine'; os.frequency.setValueAtTime(380, t); os.frequency.linearRampToValueAtTime(720, t + 0.6); os.frequency.linearRampToValueAtTime(560, t + 1.8); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 6; lg.gain.value = 12; l.connect(lg); lg.connect(os.frequency); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 2); os.connect(g); g.connect(o); const s2 = ctx.createGain(); s2.gain.value = 0.6; g.connect(s2); s2.connect(this.verbIn); os.start(t); l.start(t); os.stop(t + 2.1); l.stop(t + 2.1); break; }
      case 'shout': this._voice(o, t, rnd(150, 190), 0.45, [[750, 5], [1250, 6], [2600, 8]], 0.8); break;
      case 'rattle': for (let i = 0; i < 9; i++) this._noise(o, t + i * 0.045 + Math.random() * 0.02, 0.03, 'bandpass', 2400, 2000, 6, 0.6); break;
      case 'telegraph': N(0.35, 'bandpass', 2500, 5000, 6, 0.25, 0.2); break;
      case 'warn': this._osc(o, 'sawtooth', 110, 104, t, 0.7, 0.05, 0.2); this._osc(o, 'sawtooth', 165, 160, t, 0.7, 0.05, 0.15); break;
      case 'slam': O('sine', 70, 25, t, 0.9, 0.005, 1); N(0.9, 'lowpass', 800, 80, 0.7, 0.9); N(0.3, 'bandpass', 1500, 400, 1, 0.4); break;
      case 'baa': this._voice(o, t, rnd(260, 320), 0.6, [[800, 5], [1500, 6]], 0.35, 7); break;
      case 'cluck': for (let i = 0; i < 3; i++) this._osc(o, 'sine', rnd(700, 950), 500, t + i * 0.09, 0.06, 0.003, 0.25); break;
      case 'ui': O('sine', 880, 880, t, 0.06, 0.002, 0.2); break;
      case 'uiOpen': this._pluck(o, t, 69, 0.3, 1); this._pluck(o, t + 0.05, 76, 0.25, 1); break;
      case 'buy': this._pluck(o, t, 74, 0.35, 1); this._pluck(o, t + 0.07, 78, 0.3, 1); this._pluck(o, t + 0.14, 81, 0.3, 1.2); break;
      case 'denied': O('square', 160, 120, t, 0.18, 0.005, 0.12); break;
      case 'death': this._bell(this.verbIn, t, 110, 5, 0.4); O('sawtooth', 55, 50, t, 3, 0.4, 0.15); break;
      case 'bell': this._bell(this.verbIn, t, 196, 6, 0.3 * vol); break;
      case 'arrow': this._pluck(o, t, 42, 0.5, 0.4); N(0.25, 'bandpass', 1200, 3000, 1, 0.25, 0.03); break;
      case 'arrowHit': O('sine', 200, 80, t, 0.1, 0.002, 0.5); N(0.06, 'bandpass', 1500, 800, 2, 0.5); break;
      case 'toast': this._pluck(o, t, 81, 0.2, 0.8); break;
      case 'discover': [69, 74, 78, 81, 86].forEach((m, i) => this._pluck(this.verbIn, t + i * 0.12, m, 0.35, 2)); break;
      case 'splash': N(0.4, 'bandpass', 1800, 600, 1, 0.5, 0.02); break;
      case 'grunt': this._voice(o, t, rnd(100, 130), 0.25, [[500, 5], [900, 6]], 0.7); break;
      // ------------------------------------------------ war
      case 'warhorn': this._horn(o, t, 98, 2.4, 0.55, false); this._horn(this.verbIn, t, 98, 2.4, 0.18, false); break;
      case 'enemyHorn': this._horn(o, t, 73, 2.8, 0.6, true); this._horn(this.verbIn, t, 73, 2.8, 0.2, true); break;
      case 'drum': this._drum(o, t, 1); this._drum(this.verbIn, t, 0.4); break;
      case 'drumroll': for (let i = 0; i < 16; i++) { const tt = t + 2.2 * Math.pow(i / 16, 0.75); this._drum(o, tt, 0.35 + i / 16 * 0.65, i % 4 === 0 ? 1 : 1.3); } this._drum(this.verbIn, t + 2.25, 0.6); break;
      case 'crowd': this._crowd(o, t, 1.8, 0.7, false); break;
      case 'battlecry': this._crowd(o, t, 2.4, 1, true); this._crowd(this.verbIn, t, 2.4, 0.4, true); break;
      case 'capture': [[50, 57, 62, 66], [52, 59, 64, 68], [54, 61, 66, 69]].forEach((ch, i) => ch.forEach((m) => { this._brass(o, t + i * 0.22, NOTE(m), i === 2 ? 1.6 : 0.3, 0.12); })); this._bell(this.verbIn, t + 0.45, 392, 3, 0.18); break;
      case 'boom': O('sine', 70, 18, t, 1.6, 0.004, 1); N(1.8, 'lowpass', 1400, 60, 0.6, 1, 0.005); N(0.5, 'bandpass', 600, 200, 0.8, 0.6); this._noise(this.verbIn, t, 2.2, 'lowpass', 500, 80, 0.7, 0.5); break;
      case 'gateBreak': for (let i = 0; i < 7; i++) this._noise(o, t + i * 0.07 + Math.random() * 0.05, 0.18, 'bandpass', rnd(300, 900), 200, 2, 0.8); O('sine', 55, 25, t + 0.3, 1.2, 0.01, 1); N(1.2, 'lowpass', 900, 100, 0.7, 0.6, 0.05); break;
      case 'fuse': N(3, 'highpass', 4000, 6000, 1, 0.25, 0.1); for (let i = 0; i < 18; i++) this._noise(o, t + i * 0.16 + Math.random() * 0.1, 0.03, 'highpass', 5000, 5000, 1, 0.4); break;
      case 'whistle': { const os = ctx.createOscillator(); os.type = 'sine'; os.frequency.setValueAtTime(1400, t); os.frequency.exponentialRampToValueAtTime(420, t + 1.3); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35); os.connect(g); g.connect(o); os.start(t); os.stop(t + 1.4); N(1.3, 'bandpass', 2000, 700, 3, 0.15, 0.3); break; }
      case 'trebuchet': { const s = ctx.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(45, t); s.frequency.linearRampToValueAtTime(70, t + 0.5); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 5; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); s.connect(bp); bp.connect(g); g.connect(o); s.start(t); s.stop(t + 0.7); this._osc(o, 'sine', 80, 30, t + 0.55, 0.5, 0.005, 0.9); N(0.5, 'lowpass', 900, 200, 0.7, 0.5); break; }
      case 'gallop': for (let i = 0; i < 12; i++) { const tt = t + Math.floor(i / 4) * 0.42 + (i % 4) * 0.075; this._osc(o, 'sine', rnd(110, 140), 50, tt, 0.07, 0.002, 0.7); this._noise(o, tt, 0.05, 'lowpass', 900, 300, 1, 0.5); } break;
      case 'horse': { const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(700, t); os.frequency.linearRampToValueAtTime(980, t + 0.25); os.frequency.linearRampToValueAtTime(520, t + 1.1); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 26; lg.gain.value = 60; l.connect(lg); lg.connect(os.frequency); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 3; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); os.connect(bp); bp.connect(g); g.connect(o); os.start(t); l.start(t); os.stop(t + 1.25); l.stop(t + 1.25); break; }
      case 'crossbowFire': this._pluck(o, t, 38, 0.9, 0.35); N(0.05, 'highpass', 3000, 3000, 1, 0.9); O('square', 220, 60, t, 0.07, 0.001, 0.35); N(0.3, 'bandpass', 1500, 4000, 1.5, 0.3, 0.02); break;
      case 'crossbowReload': for (let i = 0; i < 6; i++) this._noise(o, t + 0.12 + i * 0.09, 0.025, 'highpass', 3500, 3500, 2, 0.5); this._osc(o, 'square', 300, 180, t + 0.75, 0.05, 0.001, 0.25); this._noise(o, t + 0.8, 0.08, 'lowpass', 1200, 400, 1, 0.5); break;
      case 'victory': [[62, 66, 69], [64, 67, 71], [66, 69, 74], [62, 66, 69, 74]].forEach((ch, i) => ch.forEach((m) => this._brass(o, t + i * 0.34, NOTE(m), i === 3 ? 2.6 : 0.36, 0.11))); for (let i = 0; i < 8; i++) this._drum(o, t + i * 0.17, 0.5); this._bell(this.verbIn, t + 1.0, 294, 4, 0.2); break;
      case 'defeat': [[50, 53, 57], [48, 52, 55], [46, 50, 53]].forEach((ch, i) => ch.forEach((m) => this._brass(o, t + i * 0.7, NOTE(m), i === 2 ? 2.8 : 0.75, 0.09))); this._drum(o, t, 0.8); this._drum(o, t + 1.4, 0.8); break;
      case 'medal': [76, 83, 88].forEach((m, i) => this._osc(o, 'triangle', NOTE(m), NOTE(m), t + i * 0.05, 0.4, 0.003, 0.16)); this._osc(this.verbIn, 'sine', NOTE(88), NOTE(88), t + 0.1, 0.8, 0.01, 0.08); break;
      case 'headshot': O('sine', 300, 60, t, 0.1, 0.001, 0.9); N(0.06, 'bandpass', 2500, 1200, 3, 0.8); this._osc(o, 'sine', 2600, 2600, t + 0.03, 0.25, 0.002, 0.15); break;
      case 'killConfirm': O('sine', 1250, 1250, t, 0.07, 0.002, 0.12); this._osc(o, 'sine', 1660, 1660, t + 0.05, 0.1, 0.002, 0.1); break;
      case 'bossRoar': this._voice(o, t, 70, 1.8, [[300, 3], [700, 4], [1400, 5]], 1.0, 9); O('sine', 45, 30, t, 1.8, 0.2, 0.6); break;
    }
  }

  // ------------------------------------------------------------- war voices
  _horn(dest, t, f, dur, peak, dark) {
    const ctx = this.ctx, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(dark ? 900 : 1500, t + 0.35); lp.frequency.setValueAtTime(dark ? 900 : 1500, t + dur * 0.7); lp.frequency.linearRampToValueAtTime(250, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.25); g.gain.setValueAtTime(peak, t + dur * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const parts = dark ? [[1, 0], [1.005, 8], [0.5, 0], [1.5, -6]] : [[1, 0], [1.004, 6], [2, 0], [1.5, 3]];
    for (const [r, det] of parts) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * r * 0.94, t); o.frequency.exponentialRampToValueAtTime(f * r, t + 0.18);
      if (!dark) o.frequency.setValueAtTime(f * r, t + dur * 0.6); if (!dark) o.frequency.exponentialRampToValueAtTime(f * r * 1.5, t + dur * 0.68);
      o.detune.value = det;
      const og = ctx.createGain(); og.gain.value = r === 1 ? 0.5 : 0.25;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
    if (dark) { const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f * 3; nf.Q.value = 4; const ng = ctx.createGain(); ng.gain.value = 0.15; n.connect(nf); nf.connect(ng); ng.connect(lp); n.start(t); n.stop(t + dur); }
    lp.connect(g); g.connect(dest);
  }
  _drum(dest, t, vol = 1, pitch = 1) {
    this._osc(dest, 'sine', 120 * pitch, 38, t, 0.45, 0.002, 0.9 * vol);
    this._noise(dest, t, 0.12, 'lowpass', 900, 200, 0.8, 0.5 * vol);
    this._noise(dest, t, 0.04, 'bandpass', 2500, 1500, 1, 0.12 * vol);
  }
  _brass(dest, t, f, dur, peak) {
    const ctx = this.ctx, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(2200, t + 0.08); lp.frequency.linearRampToValueAtTime(1200, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.04); g.gain.setValueAtTime(peak * 0.8, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    for (const det of [-5, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.15); }
    lp.connect(g); g.connect(dest);
  }
  _crowd(dest, t, dur, vol, rise) {
    // a host of voices: many detuned formant shouts and a roar of breath
    for (let i = 0; i < 14; i++) {
      const tt = t + Math.random() * 0.35, f = rnd(95, 210);
      const vow = [[[730, 6], [1090, 7]], [[570, 6], [840, 7]], [[300, 5], [870, 7]]][i % 3];
      const ctx = this.ctx, o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, tt);
      if (rise) { o.frequency.linearRampToValueAtTime(f * 1.35, tt + dur * 0.4); o.frequency.linearRampToValueAtTime(f * 1.2, tt + dur); }
      else o.frequency.linearRampToValueAtTime(f * rnd(0.85, 1.15), tt + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.05 * vol, tt + 0.2); g.gain.setValueAtTime(0.05 * vol, tt + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, tt + dur);
      for (const [ff, q] of vow) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff * rnd(0.9, 1.1); bp.Q.value = q; o.connect(bp); bp.connect(g); }
      g.connect(dest); o.start(tt); o.stop(tt + dur + 0.05);
    }
    this._noise(dest, t, dur, 'bandpass', 600, 900, 0.6, 0.35 * vol, 0.25);
  }

  step(surface, vol = 0.7) {
    if (!this.ready || this.muted) return;
    const t = this.ctx.currentTime, o = this._out(vol * 0.55, null);
    const r = rnd(0.85, 1.15);
    switch (surface) {
      case 'stone': this._noise(o, t, 0.06, 'highpass', 2500 * r, 2000, 1, 0.5); this._osc(o, 'sine', 300 * r, 120, t, 0.05, 0.002, 0.25); break;
      case 'wood': this._osc(o, 'sine', 190 * r, 90, t, 0.1, 0.002, 0.6); this._noise(o, t, 0.08, 'bandpass', 900 * r, 600, 2, 0.4); break;
      case 'water': this._noise(o, t, 0.25, 'bandpass', 1300 * r, 500, 1.2, 0.6, 0.02); break;
      case 'dirt': this._noise(o, t, 0.1, 'lowpass', 700 * r, 300, 1, 0.8); this._noise(o, t, 0.06, 'bandpass', 2200 * r, 1500, 2, 0.15); break;
      default: this._noise(o, t, 0.12, 'lowpass', 1200 * r, 400, 0.8, 0.6); this._noise(o, t + 0.02, 0.08, 'highpass', 4000 * r, 3000, 1, 0.12);
    }
  }

  // ------------------------------------------------------------- ambience
  _loopNoise(type, f, q, gain) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(fl); fl.connect(g); g.connect(this.ambG); s.start();
    return { s, f: fl, g };
  }
  _startAmbience() {
    this.amb.wind = this._loopNoise('lowpass', 420, 0.6, 0.0);
    this.amb.river = this._loopNoise('bandpass', 900, 0.4, 0.0);
    this.amb.fire = this._loopNoise('highpass', 2500, 0.5, 0.0);
    this.amb.din = this._loopNoise('bandpass', 650, 0.7, 0.0);
    this.dinT = 0;
    this.birdT = 1; this.cricketT = 0; this.crackleT = 0; this.bellT = 30;
  }
  // env: { wind 0..1, river 0..1, fire 0..1, night 0..1, height }
  updateAmbience(dt, env) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const w = 0.06 + env.wind * 0.18 + Math.max(0, Math.sin(t * 0.23) * Math.sin(t * 0.07)) * 0.08;
    this.amb.wind.g.gain.setTargetAtTime(w, t, 0.5);
    this.amb.wind.f.frequency.setTargetAtTime(300 + 400 * Math.max(0, Math.sin(t * 0.17)) + env.wind * 300, t, 0.8);
    this.amb.river.g.gain.setTargetAtTime(env.river * 0.25, t, 0.3);
    this.amb.fire.g.gain.setTargetAtTime(env.fire * 0.05, t, 0.2);
    // the din of battle: a roar of voices, steel on steel, distant cries
    const din = env.din || 0;
    this.amb.din.g.gain.setTargetAtTime(din * 0.14, t, 0.6);
    this.amb.din.f.frequency.setTargetAtTime(520 + 260 * Math.sin(t * 0.7), t, 0.4);
    this.dinT -= dt;
    if (this.dinT < 0 && din > 0.05) {
      this.dinT = rnd(0.08, 0.5) / (0.3 + din);
      const r = Math.random();
      if (r < 0.55) { const o = this._out(din * rnd(0.04, 0.12), null, 0.4); if (o) for (const [f, a] of [[523, 0.5], [1340, 0.35], [2210, 0.25]]) this._osc(o, 'sine', f * rnd(0.85, 1.2), f, t, 0.4, 0.002, a); }
      else if (r < 0.8) { const o = this._out(din * rnd(0.05, 0.12), null, 0.5); if (o) this._voice(o, t, rnd(120, 200), rnd(0.25, 0.6), [[rnd(500, 800), 5], [rnd(1000, 1400), 6]], 0.8); }
      else { const o = this._out(din * 0.08, null, 0.3); if (o) { this._osc(o, 'sine', 140, 45, t, 0.15, 0.002, 0.7); this._noise(o, t, 0.1, 'lowpass', 1200, 300, 1, 0.5); } }
    }
    // birds by day
    this.birdT -= dt;
    if (this.birdT < 0) {
      this.birdT = rnd(0.8, 4) * (env.night > 0.5 ? 99 : 1) * (env.village ? 1.6 : 1);
      if (env.night < 0.5 && env.birds) this._bird(t);
    }
    this.cricketT -= dt;
    if (this.cricketT < 0 && env.night > 0.5) {
      this.cricketT = rnd(0.25, 0.7);
      const f = rnd(4200, 4800), o = this._out(0.04 * env.night, null);
      for (let i = 0; i < 3; i++) this._osc(o, 'sine', f, f, t + i * 0.05, 0.03, 0.003, 1);
    }
    this.crackleT -= dt;
    if (this.crackleT < 0 && env.fire > 0.05) { this.crackleT = rnd(0.04, 0.25); this._noise(this._out(env.fire * 0.4, null), t, 0.02, 'highpass', 3000, 3000, 1, rnd(0.2, 0.8)); }
    this.bellT -= dt;
    if (this.bellT < 0) { this.bellT = rnd(70, 140); if (env.village) { this.play('bell', 0.6); } }
  }
  _bird(t) {
    const o = this._out(rnd(0.04, 0.1), null, 0.3);
    if (!o) return;
    const kind = Math.floor(Math.random() * 3), base = rnd(2200, 3800);
    const n = kind === 0 ? 3 + Math.floor(Math.random() * 4) : 2;
    for (let i = 0; i < n; i++) {
      const tt = t + i * (kind === 0 ? 0.09 : 0.22);
      if (kind === 2) this._osc(o, 'sine', base * 0.6, base * 1.1, tt, 0.25, 0.01, 0.8);
      else this._osc(o, 'sine', base * rnd(0.9, 1.2), base * rnd(0.6, 0.8), tt, 0.07, 0.004, 0.8);
    }
  }

  // ------------------------------------------------------------- music
  setMode(m) {
    if (!this.ready || m === this.mode) return;
    const t = this.ctx.currentTime;
    for (const k in this.mus) this.mus[k].gain.setTargetAtTime(k === m ? 1 : 0, t, k === m ? 0.6 : 1.2);
    this.mode = m;
  }
  _schedule() {
    if (!this.ready || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    while (this.nextT < ctx.currentTime + 0.25) {
      this._playStep(this.nextT, this.beat);
      const bpm = { explore: 76, night: 60, combat: 128, boss: 116, war: 104, march: 84 }[this.mode];
      this.nextT += 60 / bpm / 2; // eighth notes
      this.beat++;
      if (this.beat % 8 === 0) this.bar++;
    }
  }
  _playStep(t, beat) {
    const mode = this.mode, b8 = beat % 8, bar = this.bar;
    const D = this.mus[mode];
    if (mode === 'war' || mode === 'march') {
      // war drums and low brass: the march to the line, then the press of battle
      const war = mode === 'war';
      const prog = [[50, 57, 62], [48, 55, 60], [46, 53, 58], [45, 52, 57]];
      const ch = prog[bar % 4];
      const big = war ? [1, 0, 0, 1, 0, 0, 1, 0] : [1, 0, 0, 0, 1, 0, 0, 0];
      const snare = war ? [0, 0, 1, 0, 0, 1, 1, 1] : [0, 1, 1, 0, 0, 1, 1, 1];
      if (big[b8]) this._drum(D, t, war ? 0.8 : 0.6, 0.85);
      if (snare[b8]) { this._noise(D, t, 0.07, 'bandpass', 1800, 1200, 1.4, war ? 0.16 : 0.12); this._noise(D, t + 0.035, 0.05, 'bandpass', 1800, 1200, 1.4, war ? 0.08 : 0.07); }
      if (b8 === 0) {
        this._brass(D, t, NOTE(ch[0] - 12), (60 / (war ? 104 : 84)) * 3.8, war ? 0.06 : 0.05);
        this._brass(D, t, NOTE(ch[1] - 12), (60 / (war ? 104 : 84)) * 3.8, war ? 0.04 : 0.035);
        if (bar % 2 === 0) for (const m of ch) this._padNote(D, t, m + 12, 4.2, 0.022, true);
      }
      if (war && (b8 === 3 || b8 === 6) && bar % 4 >= 2) this._brass(D, t, NOTE(ch[2]), 0.22, 0.05);
      if (war && b8 % 2 === 0) this._pluck(D, t, ch[[0, 1, 2, 1][(b8 / 2) % 4]], 0.16, 0.5);
      return;
    }
    if (mode === 'explore' || mode === 'night') {
      const prog = mode === 'explore' ? [[50, 57, 62, 65], [48, 55, 60, 64], [43, 50, 55, 59], [45, 52, 57, 60]] : [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]];
      const ch = prog[bar % 4];
      if (b8 === 0) {
        // soft pad
        for (const m of ch.slice(0, 3)) { this._padNote(D, t, m + 12, (60 / (mode === 'explore' ? 76 : 60)) * 4.2, mode === 'explore' ? 0.035 : 0.04); }
        this._pluck(D, t, ch[0] - 12, 0.35, 3);
      }
      // arpeggio
      const pattern = mode === 'explore' ? [0, 2, 1, 3, 2, 1, 3, 2] : [0, -1, 2, -1, 1, -1, 3, -1];
      const pi = pattern[b8];
      if (pi >= 0 && Math.random() < (mode === 'explore' ? 0.85 : 0.7)) this._pluck(D, t + rnd(0, 0.012), ch[pi] + 12, mode === 'explore' ? 0.22 : 0.2, 2.2);
      // recorder melody on alternate phrases
      if (mode === 'explore' && (bar % 8) >= 4 && (b8 % 2 === 0)) {
        if (this.melody.rest > 0) this.melody.rest--;
        else if (Math.random() < 0.7) {
          const scale = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79];
          let i = this.melody.note || 4; i = Math.max(0, Math.min(scale.length - 1, i + Math.floor(rnd(-2, 3))));
          if (b8 === 0) { let best = i, bd = 99; for (let k = 0; k < scale.length; k++) if (ch.some((c) => (c - scale[k]) % 12 === 0) && Math.abs(k - i) < bd) { bd = Math.abs(k - i); best = k; } i = best; }
          this.melody.note = i;
          const len = Math.random() < 0.3 ? 4 : 2;
          this._flute(D, t, scale[i] + 12, (60 / 76) * len / 2 * 0.95, 0.05);
          this.melody.rest = len / 2 - 1;
        }
      }
      if (mode === 'night' && b8 === 4 && bar % 2 === 1 && Math.random() < 0.6) this._flute(D, t, ch[3] + 24, 2.2, 0.03);
    } else {
      const combat = mode === 'combat';
      const prog = combat ? [[50, 57, 62], [51, 58, 63], [50, 57, 62], [48, 55, 60]] : [[50, 57, 62], [46, 53, 58], [49, 56, 61], [50, 57, 62]];
      const ch = prog[bar % 4];
      // drums
      const kick = combat ? [1, 0, 0, 1, 1, 0, 0, 0] : [1, 0, 0, 0, 1, 0, 1, 0];
      const slap = combat ? [0, 0, 1, 0, 0, 0, 1, 1] : [0, 0, 1, 0, 0, 0, 1, 0];
      if (kick[b8]) { this._osc(D, 'sine', 110, 42, t, 0.3, 0.002, combat ? 0.55 : 0.75); }
      if (slap[b8]) this._noise(D, t, 0.12, 'bandpass', 1200, 700, 1.2, 0.3);
      this._noise(D, t + (60 / 128) / 4, 0.03, 'highpass', 6000, 6000, 1, 0.06);
      if (b8 === 0) { this._pluck(D, t, ch[0] - 12, 0.45, 1.6); for (const m of ch) this._padNote(D, t, m + 12, 2.2, combat ? 0.03 : 0.045, !combat); }
      const ost = [0, 1, 2, 1, 0, 1, 2, 1];
      this._pluck(D, t, ch[ost[b8]] + 12, 0.2, 0.7);
      if (!combat && b8 === 0 && bar % 2 === 0) this._osc(D, 'sawtooth', NOTE(ch[0] - 24), NOTE(ch[0] - 24), t, 4, 0.5, 0.06);
    }
  }
  _padNote(dest, t, midi, dur, vol, choir = false) {
    const ctx = this.ctx, f = NOTE(midi), g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = choir ? 'bandpass' : 'lowpass'; lp.frequency.value = choir ? 800 : 900; lp.Q.value = choir ? 2 : 0.7;
    for (const det of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.1); }
    lp.connect(g); g.connect(dest);
  }
  _flute(dest, t, midi, dur, vol) {
    const ctx = this.ctx, f = NOTE(midi), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2;
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5; lg.gain.value = f * 0.008; l.connect(lg); lg.connect(o.frequency);
    const g2 = ctx.createGain(); g2.gain.value = 0.15; o2.connect(g2); g2.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    this._noise(g, t, 0.08, 'bandpass', f * 2, f * 2, 2, 0.15);
    o.start(t); o2.start(t); l.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
  }
}
