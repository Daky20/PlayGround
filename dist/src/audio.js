const AC = window.AudioContext || window.webkitAudioContext;

export const audio = {
  ctx: null,
  master: null,
  noiseBuf: null,
  engineGain: null,
  engineFilter: null,
  engA: null,
  engB: null,
  sirenGain: null,
  sirenOsc: null,
  sirenLfo: null,
  skidGain: null,
  muted: false,

  init() {
    if (!AC) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.62;
    this.master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 1.25);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Continuous engine hum.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 380;
    this.engineFilter.Q.value = 1.4;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engA = ctx.createOscillator();
    this.engA.type = 'sawtooth';
    this.engA.frequency.value = 48;
    this.engB = ctx.createOscillator();
    this.engB.type = 'square';
    this.engB.frequency.value = 96;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.35;
    this.engA.connect(this.engineFilter);
    this.engB.connect(bGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engA.start();
    this.engB.start();

    // Tyre skid noise.
    const skidSrc = ctx.createBufferSource();
    skidSrc.buffer = this.noiseBuf;
    skidSrc.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1450;
    skidFilter.Q.value = 0.85;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    skidSrc.connect(skidFilter).connect(this.skidGain).connect(this.master);
    skidSrc.start();

    // Distant police siren.
    this.sirenOsc = ctx.createOscillator();
    this.sirenOsc.type = 'sine';
    this.sirenOsc.frequency.value = 660;
    this.sirenLfo = ctx.createOscillator();
    this.sirenLfo.type = 'sine';
    this.sirenLfo.frequency.value = 0.62;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 150;
    this.sirenLfo.connect(lfoGain).connect(this.sirenOsc.frequency);
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain).connect(this.master);
    this.sirenOsc.start();
    this.sirenLfo.start();
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  setMuted(v) {
    this.muted = v;
    if (this.master) this.master.gain.setTargetAtTime(v ? 0 : 0.62, this.ctx.currentTime, 0.03);
  },

  engine(on, speed = 0, throttle = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = on ? 0.026 + Math.min(Math.abs(speed) / 520, 1) * 0.024 + Math.abs(throttle) * 0.006 : 0;
    this.engineGain.gain.setTargetAtTime(target, t, 0.07);
    this.engA.frequency.setTargetAtTime(38 + Math.abs(speed) * 0.15, t, 0.08);
    this.engB.frequency.setTargetAtTime(76 + Math.abs(speed) * 0.31, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(220 + Math.abs(speed) * 1.35, t, 0.1);
  },

  skid(on, amount = 0) {
    if (!this.ctx) return;
    this.skidGain.gain.setTargetAtTime(on ? Math.min(0.045, amount * 0.05) : 0, this.ctx.currentTime, 0.05);
  },

  siren(level) {
    if (!this.ctx) return;
    const target = level <= 0 ? 0 : Math.min(0.018, 0.005 + level * 0.016);
    this.sirenGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.2);
  },

  _noise(duration, frequency, gain, type = 'lowpass', q = 0.8) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(frequency, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, frequency * 0.18), t + duration);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.2);
    src.stop(t + duration + 0.02);
  },

  _tone(freq, duration, gain = 0.06, type = 'sine', endFreq = null, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.02);
  },

  shot(kind = 'pistol') {
    if (!this.ctx) return;
    if (kind === 'shotgun') {
      this._noise(0.22, 2200, 0.34, 'lowpass', 0.7);
      this._tone(105, 0.18, 0.12, 'square', 38);
    } else if (kind === 'smg') {
      this._noise(0.075, 2800, 0.15, 'bandpass', 0.7);
      this._tone(150, 0.05, 0.045, 'square', 60);
    } else {
      this._noise(0.14, 2400, 0.21, 'lowpass', 0.8);
      this._tone(130, 0.1, 0.075, 'square', 48);
    }
  },

  explosion() {
    if (!this.ctx) return;
    this._noise(0.72, 900, 0.62, 'lowpass', 0.5);
    this._tone(64, 0.55, 0.28, 'sine', 22);
    this._noise(0.28, 3000, 0.18, 'highpass', 0.3);
  },

  hit() {
    this._noise(0.08, 1200, 0.12, 'bandpass', 1.2);
  },

  hurt() {
    if (!this.ctx) return;
    this._tone(82, 0.22, 0.15, 'sawtooth', 40);
    this._noise(0.16, 700, 0.12, 'lowpass', 0.7);
  },

  pickup() {
    this._tone(660, 0.1, 0.045, 'sine', 760);
    this._tone(990, 0.14, 0.04, 'sine', 1180, 0.08);
  },

  cash() {
    this._tone(880, 0.07, 0.04, 'triangle', 1200);
    this._tone(1320, 0.12, 0.035, 'triangle', 1500, 0.06);
  },

  horn() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
    g.gain.setValueAtTime(0.05, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    g.connect(this.master);
    [294, 370].forEach((f) => {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + 0.44);
    });
  },

  click() {
    this._tone(760, 0.045, 0.025, 'sine', 900);
  },

  error() {
    this._tone(150, 0.13, 0.05, 'square', 90);
  },

  levelUp() {
    this._tone(440, 0.12, 0.04, 'triangle', 660);
    this._tone(660, 0.18, 0.04, 'triangle', 990, 0.09);
  }
};
