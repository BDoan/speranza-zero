import * as THREE from 'three';

export class SpatialAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private windNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.75;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.startAmbientWind();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.75, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.windNode) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 310;
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.032;
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start();
    this.windNode = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  public setWeatherAmbience(weather: 'clear' | 'cold_snap' | 'hurricane', sheltered = false): void {
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const t = this.ctx.currentTime;
    const freq = weather === 'hurricane' ? 540 : weather === 'cold_snap' ? 680 : 310;
    const vol =
      weather === 'hurricane'
        ? sheltered ? 0.048 : 0.145
        : weather === 'cold_snap'
          ? sheltered ? 0.025 : 0.088
          : 0.032;
    this.windFilter.frequency.setTargetAtTime(sheltered ? freq * 0.55 : freq, t, 0.25);
    this.windGain.gain.setTargetAtTime(vol, t, 0.25);
  }

  public updateListener(pos: THREE.Vector3, forward: THREE.Vector3, up: THREE.Vector3): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = forward.x;
      l.forwardY.value = forward.y;
      l.forwardZ.value = forward.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    }
  }

  private createSpatialOut(worldPos?: THREE.Vector3): AudioNode {
    if (!this.ctx || !this.masterGain) throw new Error('Audio not unlocked');
    if (!worldPos) return this.masterGain;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 5;
    panner.maxDistance = 120;
    panner.rolloffFactor = 1.15;
    panner.positionX.value = worldPos.x;
    panner.positionY.value = worldPos.y;
    panner.positionZ.value = worldPos.z;
    panner.connect(this.masterGain);
    return panner;
  }

  public playGunshot(opts: { suppressed: boolean; caliberWeight: number; worldPos?: THREE.Vector3 }): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dest = this.createSpatialOut(opts.worldPos);

    // Transient crack (filtered noise)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = opts.suppressed ? 'lowpass' : 'bandpass';
    bp.frequency.setValueAtTime(opts.suppressed ? 950 : 1850 / opts.caliberWeight, t);
    bp.frequency.exponentialRampToValueAtTime(opts.suppressed ? 240 : 280, t + (opts.suppressed ? 0.08 : 0.19));

    const nGain = this.ctx.createGain();
    const peak = opts.suppressed ? 0.24 : 0.62;
    nGain.gain.setValueAtTime(peak, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + (opts.suppressed ? 0.095 : 0.24));

    noise.connect(bp).connect(nGain).connect(dest);
    noise.start(t);
    noise.stop(t + 0.26);

    // Sub-bass chamber punch
    const osc = this.ctx.createOscillator();
    osc.type = opts.suppressed ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(opts.suppressed ? 165 : 135 / opts.caliberWeight, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.09);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(opts.suppressed ? 0.16 : 0.42, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(oGain).connect(dest);
    osc.start(t);
    osc.stop(t + 0.11);

    // Metallic bolt clack
    const clack = this.ctx.createOscillator();
    clack.type = 'square';
    clack.frequency.setValueAtTime(2400, t + 0.015);
    clack.frequency.exponentialRampToValueAtTime(900, t + 0.045);
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(opts.suppressed ? 0.08 : 0.05, t + 0.015);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    clack.connect(cGain).connect(dest);
    clack.start(t + 0.015);
    clack.stop(t + 0.055);
  }

  public playImpact(kind: 'ricochet' | 'shield' | 'flesh' | 'crit' | 'partBreak', worldPos?: THREE.Vector3): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dest = this.createSpatialOut(worldPos);

    if (kind === 'ricochet') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2900 + Math.random() * 800, t);
      osc.frequency.exponentialRampToValueAtTime(680, t + 0.18);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.2);
    } else if (kind === 'shield') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(840, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.18);
    } else if (kind === 'crit' || kind === 'partBreak') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'partBreak' ? 520 : 1280, t);
      osc.frequency.exponentialRampToValueAtTime(kind === 'partBreak' ? 95 : 1960, t + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.17);
    } else {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  public playArcChirp(alertLevel: 'scan' | 'lock' | 'explode', worldPos?: THREE.Vector3): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dest = this.createSpatialOut(worldPos);

    if (alertLevel === 'explode') {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, t);
      lp.frequency.exponentialRampToValueAtTime(65, t + 0.65);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.65, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      n.connect(lp).connect(g).connect(dest);
      n.start(t);
      n.stop(t + 0.75);
      return;
    }

    const osc = this.ctx.createOscillator();
    osc.type = alertLevel === 'lock' ? 'sawtooth' : 'sine';
    const startFreq = alertLevel === 'lock' ? 540 : 780;
    const endFreq = alertLevel === 'lock' ? 1480 : 520;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(alertLevel === 'lock' ? 0.18 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.23);
  }

  public playUiCue(kind: 'reload' | 'magCheck' | 'med' | 'shieldUp' | 'dodge' | 'extractHorn' | 'truce'): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g).connect(this.masterGain);

    if (kind === 'extractHorn') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.linearRampToValueAtTime(195, t + 0.75);
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.start(t);
      osc.stop(t + 0.88);
    } else if (kind === 'shieldUp') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(880, t + 0.25);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.start(t);
      osc.stop(t + 0.3);
    } else if (kind === 'truce') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.setValueAtTime(680, t + 0.09);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.start(t);
      osc.stop(t + 0.25);
    } else if (kind === 'dodge') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.14);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.start(t);
      osc.stop(t + 0.16);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(kind === 'magCheck' ? 1100 : kind === 'med' ? 420 : 620, t);
      osc.frequency.exponentialRampToValueAtTime(kind === 'med' ? 660 : 320, t + 0.09);
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  public playThunder(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(280, t);
    lp.frequency.exponentialRampToValueAtTime(42, t + 1.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    n.connect(lp).connect(g).connect(this.masterGain);
    n.start(t);
    n.stop(t + 1.95);
  }

  public playBossWeapon(kind: 'gatling' | 'flame' | 'seismic', worldPos?: THREE.Vector3): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dest = this.createSpatialOut(worldPos);

    if (kind === 'gatling') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.38, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.1);
    } else if (kind === 'flame') {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, t);
      bp.Q.value = 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      n.connect(bp).connect(g).connect(dest);
      n.start(t);
      n.stop(t + 0.44);
    } else {
      // Comet seismic bass shockwave
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(24, t + 0.65);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.68, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.72);
    }
  }

  public playFlareLaunch(worldPos?: THREE.Vector3): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dest = this.createSpatialOut(worldPos);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(1650, t + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.62);
  }
}
