// Tactical Procedural Web Audio Engine v2 for AH-1W SuperCobra (First-Person Cockpit)
// Synthesizes: Twin-blade rotor chop, M197 20mm rotary cannon, overheat steam vent,
// Hydra 70 rocket whoosh, AGM-114 Hellfire lock & roar, AIM-9 Sidewinder IR seeker growl,
// RWR SAM lock warning, thermal flares, terrain PULL UP alert, explosions, wingman flyby & radio squelch.

export class TacticalAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.unlocked = false;

    this.rotorOsc = null;
    this.rotorLfo = null;
    this.rotorGain = null;
    this.rotorTurbineGain = null;
    this.rotorRunning = false;

    // Continuous AIM-9 Sidewinder IR seeker growl nodes
    this.seekerOsc = null;
    this.seekerGain = null;

    this.noiseBuffer = null;
    this.lastLockBeepAt = 0;
    this.lastHellfireBeepAt = 0;
    this.lastTerrainWarnAt = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.44;
    this.master.connect(this.ctx.destination);

    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * 2.0);
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Build Sidewinder IR seeker oscillator (starts silent)
    this.seekerOsc = this.ctx.createOscillator();
    this.seekerOsc.type = 'sawtooth';
    this.seekerOsc.frequency.value = 340;
    const sFilter = this.ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.value = 1100;
    sFilter.Q.value = 2.4;
    this.seekerGain = this.ctx.createGain();
    this.seekerGain.gain.value = 0.0001;
    this.seekerOsc.connect(sFilter);
    sFilter.connect(this.seekerGain);
    this.seekerGain.connect(this.master);
    this.seekerOsc.start();

    this.unlocked = true;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.44, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startRotor() {
    if (!this.unlocked || !this.ctx || this.rotorRunning) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 168;
    filter.Q.value = 2.8;

    const amp = this.ctx.createGain();
    amp.gain.value = 0.09;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 11.2;

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.068;
    lfo.connect(lfoGain);
    lfoGain.connect(amp.gain);

    const turbine = this.ctx.createOscillator();
    turbine.type = 'sawtooth';
    turbine.frequency.value = 66;
    const tFilter = this.ctx.createBiquadFilter();
    tFilter.type = 'bandpass';
    tFilter.frequency.value = 135;
    const tGain = this.ctx.createGain();
    tGain.gain.value = 0.028;

    noise.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);

    turbine.connect(tFilter);
    tFilter.connect(tGain);
    tGain.connect(this.master);

    noise.start(now);
    lfo.start(now);
    turbine.start(now);

    this.rotorNoise = noise;
    this.rotorLfo = lfo;
    this.rotorOsc = turbine;
    this.rotorGain = amp;
    this.rotorTurbineGain = tGain;
    this.rotorRunning = true;
  }

  updateRotor(speedNorm, active = true) {
    if (!this.rotorRunning || !this.ctx) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1, speedNorm));
    this.rotorLfo.frequency.setTargetAtTime(10.5 + s * 4.2, now, 0.08);
    this.rotorOsc.frequency.setTargetAtTime(58 + s * 28, now, 0.08);
    this.rotorGain.gain.setTargetAtTime(active ? 0.08 + s * 0.038 : 0.0001, now, 0.12);
    this.rotorTurbineGain.gain.setTargetAtTime(active ? 0.022 + s * 0.018 : 0.0001, now, 0.12);
  }

  // Authentic AIM-9 Sidewinder IR seeker tone (mode: 'off' | 'search' | 'locked')
  updateSidewinderTone(mode) {
    if (!this.unlocked || !this.ctx || !this.seekerGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || mode === 'off') {
      this.seekerGain.gain.setTargetAtTime(0.0001, now, 0.04);
    } else if (mode === 'search') {
      this.seekerOsc.frequency.setTargetAtTime(340, now, 0.04);
      this.seekerGain.gain.setTargetAtTime(0.032, now, 0.05);
    } else if (mode === 'locked') {
      this.seekerOsc.frequency.setTargetAtTime(1180, now, 0.025);
      this.seekerGain.gain.setTargetAtTime(0.065, now, 0.03);
    }
  }

  // Hellfire laser lock confirmation chirp
  playHellfireLock(locked = false) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const nowMs = performance.now();
    const interval = locked ? 260 : 140;
    if (nowMs - this.lastHellfireBeepAt < interval) return;
    this.lastHellfireBeepAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(locked ? 1640 : 920, now);
    g.gain.setValueAtTime(locked ? 0.07 : 0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playCannon(heatRatio = 0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 160 + heatRatio * 48 + (Math.random() * 16 - 8);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.055);
    og.gain.setValueAtTime(0.17, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.065);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1450 + heatRatio * 550;
    f.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.15, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.master);
    n.start(now, Math.random() * 1.0, 0.05);
  }

  // Authentic AH-64E M230 30mm Chain Gun heavy deep "THUMP-THUMP" punch!
  playM230ChainGun(heatRatio = 0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 112 + heatRatio * 28 + (Math.random() * 10 - 5);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.085);
    og.gain.setValueAtTime(0.24, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.095);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 920 + heatRatio * 350;
    f.Q.value = 0.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.21, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.master);
    n.start(now, Math.random() * 1.0, 0.08);
  }

  playOverheat() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(2200, now);
    f.frequency.exponentialRampToValueAtTime(850, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(now, 0, 0.5);
  }

  playRocket() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(480, now);
    f.frequency.exponentialRampToValueAtTime(2500, now + 0.12);
    f.frequency.exponentialRampToValueAtTime(550, now + 0.36);
    f.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(now, Math.random() * 0.6, 0.4);
  }

  playMissileLaunch(heavy = true) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(heavy ? 320 : 900, now);
    f.frequency.exponentialRampToValueAtTime(heavy ? 1800 : 3200, now + 0.2);
    f.frequency.exponentialRampToValueAtTime(360, now + 0.65);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(now, Math.random() * 0.4, 0.7);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 120 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.32);
    og.gain.setValueAtTime(0.2, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  playFlare() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640 + i * 110, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.05);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  }

  playLockWarning(urgency = 0.5) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const nowMs = performance.now();
    const interval = Math.max(90, 280 - urgency * 185);
    if (nowMs - this.lastLockBeepAt < interval) return;
    this.lastLockBeepAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1450 + urgency * 420, now);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playTerrainWarn() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTerrainWarnAt < 480) return;
    this.lastTerrainWarnAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(840, now + 0.16);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playHit(armored = false) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = armored ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(armored ? 920 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(armored ? 440 : 140, now + 0.045);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playExplosion(scale = 1.0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = Math.min(1.6, 0.35 + scale * 0.42);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420 + scale * 180, now);
    f.frequency.exponentialRampToValueAtTime(65, now + dur);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.45, 0.22 * scale), now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.master);
    n.start(now, Math.random() * 0.4, dur + 0.05);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + dur * 0.8);
    og.gain.setValueAtTime(Math.min(0.42, 0.26 * scale), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + dur * 0.9);
  }

  playPlayerDamage() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    this.playExplosion(0.75);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.18);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playRadioBeep() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1020, now);
    osc.frequency.setValueAtTime(1320, now + 0.05);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playPickup() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [587, 880, 1174].forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  playWingmanFlyby() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(180, now);
    f.frequency.exponentialRampToValueAtTime(920, now + 0.65);
    f.frequency.exponentialRampToValueAtTime(160, now + 1.5);
    f.Q.value = 1.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.65);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(now, 0, 1.6);
  }
}
