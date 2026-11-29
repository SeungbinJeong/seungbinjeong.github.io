// Procedural Web Audio SFX for 3D Suika Game:
// - Crisp fruit drop pop & vessel-material-aware impacts (glass, brass, ceramic, wood, fruit, floor)
// - Ascending harmonic marimba/bell merge chimes (Apple -> Pear -> Melon -> Watermelon)
// - Celebratory 3D firework bursts + realistic stereo crowd applause (박수소리) on Watermelon+Watermelon!
export class SuikaAudio {
  constructor(muted = false) {
    this.muted = muted;
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.lastImpactTime = 0;
    this.hasPlayed = false;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = muted ? 0 : 0.62;
    this.master.connect(this.ctx.destination);

    // Shared 2s white noise buffer for claps, fireworks & slide whoosh
    const len = Math.floor(this.ctx.sampleRate * 2.0);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.ctx.addEventListener('statechange', () => this.syncState());
    const activate = event => {
      if (this.muted || !event.isTrusted || this.ctx.state === 'running') return;
      if (event.type === 'pointerdown' && event.pointerType !== 'mouse') return;
      if (event.type === 'keydown' && (event.ctrlKey || event.metaKey || event.altKey || event.key === 'Escape')) return;
      this.activating = true;
      setTimeout(() => { this.activating = false; }, 0);
      this.ctx.resume().then(() => this.syncState()).catch(() => this.syncState());
    };
    for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) {
      window.addEventListener(type, activate, { capture: true, passive: true });
    }
    this.syncState();
    // A browser may grant autoplay before the first interaction.
    if (!muted && this.ctx.state === 'suspended') this.ctx.resume().catch(() => this.syncState());
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.ctx) return;
    this.master.gain.setValueAtTime(muted ? 0 : 0.62, this.ctx.currentTime);
    if (!muted) this.ctx.resume().then(() => this.syncState()).catch(() => {});
  }

  syncState() {
    const running = this.ctx.state === 'running';
    if (!this.muted && running && !this.hasPlayed) {
      this.hasPlayed = true;
      this._ring(this.ctx, this.ctx.currentTime, 780, .10, .23);
    }
  }

  ensureContext() {
    // The audio clock is frozen during resume. An effect from the activating
    // gesture can be scheduled on that clock and will start when it runs.
    if (this.muted || !this.ctx || (this.ctx.state !== 'running' &&
        !(this.ctx.state === 'suspended' && this.activating))) return null;
    return this.ctx;
  }

  playDrop(tier = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.hasPlayed = true;
    const now = ctx.currentTime;
    const base = tier === 0 ? 340 : 285;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base * 0.82, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.42, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playImpact(material, speed) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastImpactTime < 0.085) return;
    if (speed < 1.1) return;
    const intensity = Math.min(1, Math.max(0.08, (speed - 1.0) / 6.5));
    if (intensity < 0.10) return;
    this.lastImpactTime = now;

    // Natural organic fruit thud
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f0 = 135 + Math.random() * 35;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f0 * 1.3, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.55, now + 0.065);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.20 * intensity, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.10);

    if (material === 'glass') {
      this._ring(ctx, now, 1920 + Math.random() * 140, 0.12 * intensity, 0.22);
      this._ring(ctx, now, 3260 + Math.random() * 160, 0.055 * intensity, 0.14);
    } else if (material === 'brass') {
      this._ring(ctx, now, 670 + Math.random() * 40, 0.14 * intensity, 0.34);
      this._ring(ctx, now, 1440 + Math.random() * 60, 0.07 * intensity, 0.22);
    } else if (material === 'ceramic') {
      this._ring(ctx, now, 1280 + Math.random() * 90, 0.14 * intensity, 0.16);
      this._ring(ctx, now, 2320 + Math.random() * 120, 0.06 * intensity, 0.10);
    } else if (material === 'wood') {
      this._ring(ctx, now, 295 + Math.random() * 40, 0.16 * intensity, 0.085, 'triangle');
    }
  }

  // Ascending joyful harmonic chime when 2 fruits merge into the next stage!
  playMerge(newTier) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Pear = C5+E5, Melon = E5+G5+B5, Watermelon = G5+B5+D6+G6!
    const chords = {
      1: [523.25, 659.25],
      2: [659.25, 783.99, 987.77],
      3: [783.99, 987.77, 1174.66, 1567.98],
    };
    const notes = chords[newTier] || [587.33, 880];
    notes.forEach((freq, i) => {
      const t = now + i * 0.045;
      this._ring(ctx, t, freq, 0.18, 0.36, 'sine');
      this._ring(ctx, t, freq * 2.0, 0.045, 0.18, 'triangle');
    });
  }

  // Celebratory multi-burst fireworks + warm stereo crowd applause (박수소리) on Watermelon + Watermelon!!
  playFireworkApplause() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Triumphant bright fanfare arpeggio
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      this._ring(ctx, now + i * 0.055, freq, 0.14, 0.55, 'sine');
    });

    // 2. Three staggered firework BOOM + sparkling crackle bursts!
    for (const delay of [0.0, 0.19, 0.40]) {
      const t = now + delay;
      // Low firework pop/boom
      const boom = ctx.createOscillator();
      const bg = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(160, t);
      boom.frequency.exponentialRampToValueAtTime(38, t + 0.24);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.32, t + 0.012);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      boom.connect(bg).connect(this.master);
      boom.start(t);
      boom.stop(t + 0.30);

      // Filtered burst sizzle + crackles
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2400, t);
      flt.frequency.exponentialRampToValueAtTime(900, t + 0.45);
      flt.Q.value = 0.85;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.24, t + 0.015);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      src.connect(flt).connect(ng).connect(this.master);
      src.start(t, Math.random() * 1.0, 0.52);
    }

    // 3. Realistic Stereo Crowd Applause (박수소리: ~56 staggered stereo hand claps over 2.6s!)
    const totalClaps = 56;
    for (let i = 0; i < totalClaps; i++) {
      const u = i / totalClaps;
      // Natural swell-in from 0.12s -> peak around 0.7..1.7s -> warm fade-out to 2.7s!
      const t = now + 0.12 + u * 2.45 + (Math.random() - 0.5) * 0.09;
      const env = Math.sin(Math.min(1, u / 0.22) * (Math.PI * 0.5)) * Math.pow(1.0 - Math.max(0, (u - 0.52) / 0.48), 1.4);
      const amp = (0.09 + Math.random() * 0.09) * Math.max(0.12, env);
      const panVal = (Math.random() * 2 - 1) * 0.85;
      const clapFreq = 950 + Math.random() * 1350;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;

      // Crisp hand-clap formant bandpass + subtle high-pass
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clapFreq;
      bp.Q.value = 1.6 + Math.random() * 1.4;

      const g = ctx.createGain();
      // Authentic crisp double-slap hand envelope!
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.003);
      g.gain.exponentialRampToValueAtTime(amp * 0.35, t + 0.014);
      g.gain.linearRampToValueAtTime(amp * 0.72, t + 0.020);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.062 + Math.random() * 0.025);

      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = panVal;
        src.connect(bp).connect(g).connect(pan).connect(this.master);
      } else {
        src.connect(bp).connect(g).connect(this.master);
      }
      src.start(t, Math.random() * 1.5, 0.11);
    }
  }

  // Playful juicy fruit splat / pop when a fruit hits the floor and bursts!
  playSplat(tier = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp descending rubbery pop
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const base = 360 - tier * 42 + (Math.random() - 0.5) * 30;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.38, now + 0.085);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);

    // Brief juicy splash burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1600, now);
    flt.frequency.exponentialRampToValueAtTime(480, now + 0.11);
    flt.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.20, now + 0.006);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    src.connect(flt).connect(ng).connect(this.master);
    src.start(now, Math.random() * 1.2, 0.14);
  }

  // Classic crisp Steam-style achievement unlock chime!
  playAchievement() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Bright gleaming two-step bell + high crystalline fifth
    this._ring(ctx, now, 659.25, 0.14, 0.35, 'sine');        // E5
    this._ring(ctx, now, 1318.51, 0.045, 0.25, 'triangle');  // E6 shimmer
    this._ring(ctx, now + 0.09, 987.77, 0.17, 0.58, 'sine'); // B5
    this._ring(ctx, now + 0.09, 1975.53, 0.055, 0.42, 'sine'); // B6 gleam
  }

  playSlide() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.hasPlayed = true;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(340, now);
    flt.frequency.exponentialRampToValueAtTime(760, now + 0.10);
    flt.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    flt.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    src.connect(flt).connect(g).connect(this.master);
    src.start(now, Math.random(), 0.24);
  }

  _ring(ctx, now, freq, amp, dur, type = 'sine') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}
