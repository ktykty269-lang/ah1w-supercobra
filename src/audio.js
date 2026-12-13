// Tactical Procedural Web Audio Engine for AH-1W SuperCobra
// Synthesizes: twin-blade rotor thump, M197 20mm gatling cannon, overheat hiss,
// Hydra 70 rocket whoosh, SAM lock warning "beep-beep-beep", flare pop, explosions, pickup chime.

export class TacticalAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.unlocked = false;

    // Continuous twin-blade rotor synth nodes
    this.rotorOsc = null;
    this.rotorLfo = null;
    this.rotorGain = null;
    this.rotorNoiseGain = null;
    this.rotorRunning = false;

    this.noiseBuffer = null;
    this.lastLockBeepAt = 0;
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
    this.master.gain.value = this.muted ? 0 : 0.42;
    this.master.connect(this.ctx.destination);

    // Prebuild 1.5s white noise buffer for cannon, rockets, flares, explosions, rotor air chop
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * 1.5);
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.unlocked = true;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startRotor() {
    if (!this.unlocked || !this.ctx || this.rotorRunning) return;
    const now = this.ctx.currentTime;

    // AH-1W iconic twin-blade low-frequency "wop-wop-wop" pulse (~11-14 Hz blade pass!)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 175;
    filter.Q.value = 2.6;

    const amp = this.ctx.createGain();
    amp.gain.value = 0.09;

    // LFO modulating rotor chop gain + filter frequency
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 11.5;

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.065;
    lfo.connect(lfoGain);
    lfoGain.connect(amp.gain);

    // Subtle turbine whine
    const turbine = this.ctx.createOscillator();
    turbine.type = 'sawtooth';
    turbine.frequency.value = 64;
    const tFilter = this.ctx.createBiquadFilter();
    tFilter.type = 'bandpass';
    tFilter.frequency.value = 128;
    const tGain = this.ctx.createGain();
    tGain.gain.value = 0.03;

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
    this.rotorLfo.frequency.setTargetAtTime(10.8 + s * 3.8, now, 0.08);
    this.rotorOsc.frequency.setTargetAtTime(58 + s * 22, now, 0.08);
    this.rotorGain.gain.setTargetAtTime(active ? 0.085 + s * 0.03 : 0.0001, now, 0.12);
    this.rotorTurbineGain.gain.setTargetAtTime(active ? 0.025 + s * 0.015 : 0.0001, now, 0.12);
  }

  // M197 20mm three-barrel gatling cannon punch
  playCannon(heatRatio = 0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Punchy low-mid mechanical thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 165 + heatRatio * 45 + (Math.random() * 18 - 9);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
    og.gain.setValueAtTime(0.18, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.065);

    // Crisp muzzle crack noise
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1400 + heatRatio * 500;
    f.Q.value = 1.1;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.master);
    n.start(now, Math.random() * 0.8, 0.05);
  }

  // Overheat steam vent + mechanical click
  playOverheat() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(2200, now);
    f.frequency.exponentialRampToValueAtTime(900, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(now, 0, 0.5);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(260, now + 0.09);
    og.gain.setValueAtTime(0.11, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  // Hydra 70 rocket ignition whoosh
  playRocket() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(520, now);
    f.frequency.exponentialRampToValueAtTime(2400, now + 0.12);
    f.frequency.exponentialRampToValueAtTime(600, now + 0.34);
    f.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.30, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    n.connect(f);
    f.connect(g);
    g.connect(this.master);
    n.start(now, Math.random() * 0.4, 0.38);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
    og.gain.setValueAtTime(0.22, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  // Thermal Flares countermeasure "POP-POP-POP" + sizzle
  playFlare() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640 + i * 90, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.05);
      g.gain.setValueAtTime(0.20, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.06);
    }
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2600;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.master);
    n.start(now, 0.2, 0.34);
  }

  // Urgent SAM radar missile lock "BEEP-BEEP-BEEP"
  playLockWarning(urgency = 0.5) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const nowMs = performance.now();
    const interval = Math.max(95, 290 - urgency * 190);
    if (nowMs - this.lastLockBeepAt < interval) return;
    this.lastLockBeepAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1480 + urgency * 360, now);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // Enemy hit metallic ping
  playHit(armored = false) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = armored ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(armored ? 880 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(armored ? 440 : 120, now + 0.04);
    g.gain.setValueAtTime(0.10, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // Explosion (scale: 0.6 small, 1.0 medium, 1.8 huge boss)
  playExplosion(scale = 1.0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = Math.min(1.1, 0.28 + scale * 0.26);

    // Sub bass boom
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 / Math.sqrt(scale), now);
    osc.frequency.exponentialRampToValueAtTime(24, now + dur * 0.75);
    og.gain.setValueAtTime(Math.min(0.45, 0.25 * scale), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + dur);

    // Filtered explosion rumble noise
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(950, now);
    f.frequency.exponentialRampToValueAtTime(140, now + dur);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.42, 0.24 * scale), now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(f);
    f.connect(ng);
    ng.connect(this.master);
    n.start(now, Math.random() * 0.3, dur + 0.05);
  }

  // Supply crate pickup or Flare Evade success chime
  playPickup(isRepair = false) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isRepair ? [523, 659, 784, 1046] : [440, 554, 659];
    notes.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  // Boss incoming low warning horn
  playBossSiren() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.42;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, t);
      osc.frequency.linearRampToValueAtTime(295, t + 0.26);
      osc.frequency.linearRampToValueAtTime(160, t + 0.38);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 620;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.39);
      osc.connect(f);
      f.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.40);
    }
  }
}
