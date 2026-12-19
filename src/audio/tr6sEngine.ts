import { MasterFxParams, MotionLock, TrackId, TrackParams } from '../types/synth';

/**
 * Circuit-informed 6-track drum synthesis engine for the browser simulator.
 * Distinct physical-inspired models for:
 *  - TR-606 Drumatix (dry woody kick, thin snappy snare, sizzling 6-osc metal hats)
 *  - TR-808 Rhythm Composer (deep bridged-T sub kick, dual-sine snare, 3-burst clap, exact 808 hat bank)
 *  - TR-909 Rhythm Composer (2-stage pitch sweep kick + beater click, triangle+noise snare, 4-burst clap, bright cymbal hats)
 *  - FM-6S (modern 4-op FM percussion & metallic cowbell)
 * Mirrors tr6s_fm_engine.c 1-to-1.
 */

// Exact classic Roland TR-808 / TR-606 6-oscillator Schmitt-trigger square frequencies (Hz)
const TR808_HAT_FREQS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
// Brighter metallic cluster for TR-909 / FM hi-hats
const TR909_HAT_FREQS = [296.0, 412.0, 518.0, 698.0, 742.0, 1086.0];

export class Tr6sAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private driveNode: WaveShaperNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayGain: GainNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private openHatGainNodes: Set<GainNode> = new Set();
  private waveformData = new Uint8Array(256);

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private setupGraph(ctx: AudioContext) {
    this.driveNode = ctx.createWaveShaper();
    this.driveNode.oversample = '2x';
    this.driveNode.curve = this.makeDistortionCurve(0);

    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = 20000;
    this.filterNode.Q.value = 0.7;

    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createReverbImpulse(ctx, 1.5, 3.0);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0;

    this.delayNode = ctx.createDelay(1.5);
    this.delayNode.delayTime.value = 0.28;
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 3400;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0;
    this.delayGain = ctx.createGain();
    this.delayGain.gain.value = 0;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -9;
    this.compressor.knee.value = 10;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.12;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.84;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.7;
    this.waveformData = new Uint8Array(this.analyser.frequencyBinCount);

    this.driveNode.connect(this.filterNode);
    this.filterNode.connect(this.compressor);

    this.reverbNode.connect(this.reverbGain);
    this.reverbGain.connect(this.filterNode);

    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayGain);
    this.delayGain.connect(this.filterNode);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    const length = Math.floor(ctx.sampleRate * 1.5);
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const k = Math.max(0, amount) * 0.9;
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] =
        k < 0.5 ? x : Math.tanh(x * (1 + k * 0.065)) / Math.tanh(1 + k * 0.065);
    }
    return curve;
  }

  private createReverbImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const chan = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        chan[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    return impulse;
  }

  public updateMasterFx(fx: MasterFxParams, bpm: number) {
    if (!this.ctx || !this.masterGain || !this.driveNode || !this.filterNode) return;
    const now = this.ctx.currentTime;

    this.masterGain.gain.setTargetAtTime(fx.masterVolume / 100, now, 0.015);
    this.driveNode.curve = this.makeDistortionCurve(fx.drive * 0.65);

    if (this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime((fx.reverbMix / 100) * 0.78, now, 0.02);
    }
    if (this.delayGain && this.delayFeedback && this.delayNode) {
      this.delayGain.gain.setTargetAtTime((fx.delayMix / 100) * 0.7, now, 0.02);
      this.delayFeedback.gain.setTargetAtTime(
        Math.min(0.84, (fx.delayFeedback / 100) * 0.84),
        now,
        0.02
      );
      const quarterSec = 60 / Math.max(40, bpm);
      const mults = [0.25, 0.375, 0.5, 0.75, 1.0];
      const idx = Math.min(mults.length - 1, Math.floor((fx.delayTime / 101) * mults.length));
      this.delayNode.delayTime.setTargetAtTime(quarterSec * mults[idx], now, 0.04);
    }

    if (fx.filterCutoff < -2) {
      this.filterNode.type = 'lowpass';
      const norm = 1 - Math.abs(fx.filterCutoff) / 50;
      const freq = 140 * Math.pow(130, norm);
      this.filterNode.frequency.setTargetAtTime(Math.min(20000, freq), now, 0.018);
      this.filterNode.Q.setTargetAtTime(1.8, now, 0.02);
    } else if (fx.filterCutoff > 2) {
      this.filterNode.type = 'highpass';
      const norm = fx.filterCutoff / 50;
      const freq = 35 * Math.pow(110, norm);
      this.filterNode.frequency.setTargetAtTime(Math.min(7500, freq), now, 0.018);
      this.filterNode.Q.setTargetAtTime(1.5, now, 0.02);
    } else {
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.setTargetAtTime(20000, now, 0.02);
      this.filterNode.Q.setTargetAtTime(0.7, now, 0.02);
    }
  }

  public getWaveform(out?: Uint8Array): Uint8Array {
    if (!this.analyser) return out ?? this.waveformData;
    const target = out ?? this.waveformData;
    this.analyser.getByteTimeDomainData(target as Uint8Array<ArrayBuffer>);
    return target;
  }

  private chokeOpenHat(time: number) {
    this.openHatGainNodes.forEach((g) => {
      try {
        g.gain.cancelScheduledValues(time);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), time);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
      } catch {
        // already stopped
      }
    });
  }

  public triggerTrack(
    track: TrackParams,
    timeOverride?: number,
    velocity = 0.85,
    accent = false,
    motion?: MotionLock
  ) {
    const ctx = this.ensureContext();
    if (!this.driveNode) return;
    const t = timeOverride ?? ctx.currentTime;

    let tune = motion?.tune ?? track.tune;
    let decay = motion?.decay ?? track.decay;
    let color = motion?.color ?? track.color;
    const drive = motion?.drive ?? track.drive;

    if (track.lfoDepth > 0) {
      const hz = 0.25 + (track.lfoRate / 100) * 11.75;
      const lfoVal = Math.sin(t * Math.PI * 2 * hz) * (track.lfoDepth / 100) * 45;
      if (track.lfoTarget === 'tune') tune = Math.max(0, Math.min(100, tune + lfoVal));
      else if (track.lfoTarget === 'color') color = Math.max(0, Math.min(100, color + lfoVal));
      else if (track.lfoTarget === 'decay') decay = Math.max(0, Math.min(100, decay + lfoVal));
    }

    const velGain = Math.max(0.08, Math.min(1.32, velocity * (accent ? 1.24 : 1.0)));

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime((track.level / 100) * velGain * 0.92, t);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(track.pan / 50, t);

    voiceGain.connect(panner);
    panner.connect(this.driveNode);

    if (this.reverbNode && track.reverbSend > 0) {
      const rSend = ctx.createGain();
      rSend.gain.setValueAtTime((track.reverbSend / 100) * 0.62, t);
      voiceGain.connect(rSend);
      rSend.connect(this.reverbNode);
    }

    if (this.delayNode && track.delaySend > 0) {
      const dSend = ctx.createGain();
      dSend.gain.setValueAtTime((track.delaySend / 100) * 0.56, t);
      voiceGain.connect(dSend);
      dSend.connect(this.delayNode);
    }

    const id: TrackId = track.id;
    switch (id) {
      case 'BD':
        this.synthKick(ctx, t, voiceGain, track, tune, decay, color, drive);
        break;
      case 'SD':
        this.synthSnare(ctx, t, voiceGain, track, tune, decay, color, drive);
        break;
      case 'LT':
        this.synthTom(ctx, t, voiceGain, track, tune, decay, color, drive);
        break;
      case 'HC':
        this.synthClapOrRim(ctx, t, voiceGain, track, tune, decay, color, drive);
        break;
      case 'CH':
        this.chokeOpenHat(t);
        this.synthHat(ctx, t, voiceGain, track, tune, decay, color, drive, false);
        break;
      case 'OH':
        this.openHatGainNodes.add(voiceGain);
        this.synthHat(ctx, t, voiceGain, track, tune, decay, color, drive, true);
        setTimeout(() => this.openHatGainNodes.delete(voiceGain), 1600);
        break;
    }
  }

  private addClick(
    ctx: AudioContext,
    t: number,
    out: AudioNode,
    freq: number,
    q: number,
    gain: number,
    dur: number
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.Q.setValueAtTime(q, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(out);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  private synthKick(
    ctx: AudioContext,
    t: number,
    out: GainNode,
    track: TrackParams,
    tune: number,
    decay: number,
    color: number,
    drive: number
  ) {
    const eng = track.engine;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.makeDistortionCurve(drive * 0.45);
    shaper.connect(out);

    if (eng === 'tr-808') {
      // Classic TR-808 bridged-T booming sub kick (~45–68 Hz)
      const f0 = 38 + (tune / 100) * 34; // ~51 Hz at tune 38
      const dur = 0.28 + (decay / 100) * 1.15;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0 * 2.55, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.18, t + 0.022);
      osc.frequency.exponentialRampToValueAtTime(f0, t + 0.095);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(1.18, t + 0.0025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env).connect(shaper);
      osc.start(t);
      osc.stop(t + dur + 0.03);

      // Subtle 808 trigger spike click (Tone)
      this.addClick(ctx, t, shaper, 1400 + color * 22, 1.2, 0.14 + (color / 100) * 0.2, 0.012);
      return;
    }

    if (eng === 'tr-909') {
      // Classic TR-909 punchy kick (fast two-stage sweep + beater click)
      const f0 = 42 + (tune / 100) * 28; // ~55 Hz at tune 46
      const dur = 0.16 + (decay / 100) * 0.52;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const lp = ctx.createBiquadFilter();

      // Triangle softened slightly by LPF gives that iconic warm 909 low-mid weight
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175 + (tune / 100) * 70, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.028);
      osc.frequency.exponentialRampToValueAtTime(f0, t + 0.088);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(190 + color * 5.2, t);
      lp.Q.setValueAtTime(0.9, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(1.24, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp).connect(env).connect(shaper);
      osc.start(t);
      osc.stop(t + dur + 0.03);

      // Iconic 909 beater attack click
      const beatOsc = ctx.createOscillator();
      const beatEnv = ctx.createGain();
      beatOsc.type = 'square';
      beatOsc.frequency.setValueAtTime(420, t);
      beatOsc.frequency.exponentialRampToValueAtTime(90, t + 0.015);
      beatEnv.gain.setValueAtTime(0.18 + (drive / 100) * 0.22, t);
      beatEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
      beatOsc.connect(beatEnv).connect(shaper);
      beatOsc.start(t);
      beatOsc.stop(t + 0.025);

      this.addClick(ctx, t, shaper, 2300 + color * 25, 1.5, 0.22 + (drive / 100) * 0.28, 0.014);
      return;
    }

    if (eng === 'tr-606') {
      // Authentic TR-606 Drumatix tight dry woody kick (~58–74 Hz, short decay)
      const f0 = 48 + (tune / 100) * 28;
      const dur = 0.1 + (decay / 100) * 0.24;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const lp = ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(195 + (tune / 100) * 60, t);
      osc.frequency.exponentialRampToValueAtTime(f0, t + 0.038);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480 + color * 4, t);
      lp.Q.setValueAtTime(1.4, t); // woody mid-bump

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(1.12, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp).connect(env).connect(shaper);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      this.addClick(ctx, t, shaper, 1050 + color * 14, 1.6, 0.24, 0.009);
      return;
    }

    // Modern FM-6S Kick (4-op style pitch + FM index punch)
    const baseFreq = 36 + (tune / 100) * 44;
    const dur = 0.14 + (decay / 100) * 0.78;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(baseFreq * (2.0 + (track.pitchEnvAmt / 100) * 3.8), t);
    carrier.frequency.exponentialRampToValueAtTime(baseFreq, t + 0.055);

    mod.type = 'triangle';
    const ratio = 1.5 + (track.opRatio / 100) * 4.5;
    mod.frequency.setValueAtTime(baseFreq * ratio * 1.3, t);
    mod.frequency.exponentialRampToValueAtTime(baseFreq * ratio, t + 0.05);
    modGain.gain.setValueAtTime((color / 100) * baseFreq * 6.0, t);
    modGain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(1.15, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    mod.connect(modGain).connect(carrier.frequency);
    carrier.connect(env).connect(shaper);
    carrier.start(t);
    mod.start(t);
    carrier.stop(t + dur + 0.03);
    mod.stop(t + dur + 0.03);
  }

  private synthSnare(
    ctx: AudioContext,
    t: number,
    out: GainNode,
    track: TrackParams,
    tune: number,
    decay: number,
    color: number,
    drive: number
  ) {
    const eng = track.engine;
    const tuneMult = 0.72 + (tune / 100) * 0.62;
    const snappy = color / 100;

    if (eng === 'tr-808') {
      // Real TR-808 dual-resonator snare: pure 180 Hz + 330 Hz sines + crisp HPF noise
      const dur = 0.1 + (decay / 100) * 0.34;
      [180, 330].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * tuneMult * 1.08, t);
        osc.frequency.exponentialRampToValueAtTime(freq * tuneMult, t + 0.025);
        g.gain.setValueAtTime(idx === 0 ? 0.62 : 0.42, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.095 + (idx === 0 ? 0.04 : 0));
        osc.connect(g).connect(out);
        osc.start(t);
        osc.stop(t + 0.18);
      });

      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1600 + (drive / 100) * 1800, t);
        hp.Q.setValueAtTime(0.7, t);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.18 + snappy * 0.82, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        n.connect(hp).connect(ng).connect(out);
        n.start(t);
        n.stop(t + dur + 0.02);
      }
      return;
    }

    if (eng === 'tr-909') {
      // Real TR-909 snare: dual triangle shells with downward pitch snap + bright white noise
      const dur = 0.1 + (decay / 100) * 0.36;
      [185, 334].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * tuneMult * 1.5, t);
        osc.frequency.exponentialRampToValueAtTime(freq * tuneMult, t + 0.03);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(950 + drive * 6, t);
        g.gain.setValueAtTime(idx === 0 ? 0.68 : 0.44, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        osc.connect(lp).connect(g).connect(out);
        osc.start(t);
        osc.stop(t + 0.16);
      });

      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1150 + drive * 16, t);
        const peak = ctx.createBiquadFilter();
        peak.type = 'peaking';
        peak.frequency.setValueAtTime(4200, t);
        peak.gain.setValueAtTime(4.5, t);

        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.28 + snappy * 0.85, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        n.connect(hp).connect(peak).connect(ng).connect(out);
        n.start(t);
        n.stop(t + dur + 0.02);
      }
      return;
    }

    if (eng === 'tr-606') {
      // Real TR-606 thin dry lo-fi snare (~188 / 348 Hz + crisp tight 2.4 kHz snap)
      const dur = 0.065 + (decay / 100) * 0.18;
      [188, 348].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * tuneMult * 1.18, t);
        osc.frequency.exponentialRampToValueAtTime(freq * tuneMult, t + 0.018);
        g.gain.setValueAtTime(idx === 0 ? 0.52 : 0.36, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
        osc.connect(g).connect(out);
        osc.start(t);
        osc.stop(t + 0.09);
      });

      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400 + tune * 14, t);
        bp.Q.setValueAtTime(0.95, t);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.24 + snappy * 0.72, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        n.connect(bp).connect(ng).connect(out);
        n.start(t);
        n.stop(t + dur + 0.02);
      }
      return;
    }

    // FM-6S metallic snare
    const bodyFreq = 155 * tuneMult;
    const dur = 0.09 + (decay / 100) * 0.4;
    const osc = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const bodyEnv = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(bodyFreq * 1.8, t);
    osc.frequency.exponentialRampToValueAtTime(bodyFreq, t + 0.032);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(bodyFreq * (1.7 + (track.opRatio / 100) * 2.5), t);
    modGain.gain.setValueAtTime(snappy * 360 + 60, t);
    modGain.gain.exponentialRampToValueAtTime(0.1, t + 0.085);
    bodyEnv.gain.setValueAtTime(0.85, t);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.65);
    mod.connect(modGain).connect(osc.frequency);
    osc.connect(bodyEnv).connect(out);
    osc.start(t);
    mod.start(t);
    osc.stop(t + dur + 0.02);
    mod.stop(t + dur + 0.02);

    this.addClick(ctx, t, out, 2200 + snappy * 3400, 1.4, 0.55 + snappy * 0.35, dur);
  }

  private synthTom(
    ctx: AudioContext,
    t: number,
    out: GainNode,
    track: TrackParams,
    tune: number,
    decay: number,
    color: number,
    drive: number
  ) {
    const eng = track.engine;
    const baseFreq =
      eng === 'tr-808'
        ? 68 + (tune / 100) * 65
        : eng === 'tr-909'
        ? 82 + (tune / 100) * 85
        : eng === 'tr-606'
        ? 92 + (tune / 100) * 90
        : 80 + (tune / 100) * 260;

    const dur =
      eng === 'tr-606'
        ? 0.09 + (decay / 100) * 0.24
        : 0.14 + (decay / 100) * 0.46;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = eng === 'tr-909' ? 'triangle' : 'sine';
    const sweepMult = eng === 'tr-909' ? 1.85 : eng === 'tr-808' ? 1.38 : 1.55;
    osc.frequency.setValueAtTime(baseFreq * sweepMult, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, t + (eng === 'tr-909' ? 0.055 : 0.072));

    if (eng === 'fm-perc') {
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      mod.type = 'square';
      mod.frequency.setValueAtTime(baseFreq * (2.41 + (track.opRatio / 100) * 1.4), t);
      modGain.gain.setValueAtTime((color / 100) * baseFreq * 3.8, t);
      modGain.gain.exponentialRampToValueAtTime(0.01, t + dur * 0.65);
      mod.connect(modGain).connect(osc.frequency);
      mod.start(t);
      mod.stop(t + dur + 0.02);
    }

    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.95, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.03);

    // 909 & 606 tom stick attack
    if (eng === 'tr-909' || eng === 'tr-606') {
      this.addClick(
        ctx,
        t,
        out,
        eng === 'tr-909' ? 950 + color * 12 : 1200 + color * 10,
        1.4,
        0.16 + (drive / 100) * 0.18,
        0.014
      );
    }
  }

  private synthClapOrRim(
    ctx: AudioContext,
    t: number,
    out: GainNode,
    track: TrackParams,
    tune: number,
    decay: number,
    color: number,
    drive: number
  ) {
    const eng = track.engine;

    // TR-606 has no clap — authentic crisp dry twin-triangle rim/wood percussion
    if (eng === 'tr-606') {
      const dur = 0.035 + (decay / 100) * 0.095;
      const root = 390 + (tune / 100) * 280;
      [root, root * 1.52].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(idx === 0 ? 0.58 : 0.36, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g).connect(out);
        osc.start(t);
        osc.stop(t + dur + 0.01);
      });
      this.addClick(ctx, t, out, 2100 + color * 18, 2.2, 0.25 + (drive / 100) * 0.15, 0.008);
      return;
    }

    // FM-6S metallic cowbell / chime
    if (eng === 'fm-perc') {
      const dur = 0.14 + (decay / 100) * 0.55;
      const f1 = 440 + (tune / 100) * 320;
      const f2 = f1 * (1.47 + (track.opRatio / 100) * 0.18);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f1 * (1.1 + (color / 100) * 1.1), t);
      bp.Q.setValueAtTime(3.0, t);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.68, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      bp.connect(env).connect(out);
      [f1, f2].forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        osc.connect(bp);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
      return;
    }

    // Authentic TR-808 (3×10ms bursts, ~1.1 kHz) & TR-909 (4×10ms tighter brighter bursts, ~1.35 kHz) Hand Clap
    if (!this.noiseBuffer) return;
    const is909 = eng === 'tr-909';
    const offsets = is909 ? [0, 0.009, 0.019, 0.03] : [0, 0.011, 0.022];
    const dur = (is909 ? 0.13 : 0.18) + (decay / 100) * (is909 ? 0.34 : 0.52);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((is909 ? 1320 : 1080) + (tune - 50) * 12, t);
    bp.Q.setValueAtTime((is909 ? 1.8 : 2.3) + (color / 100) * 1.4, t);
    bp.connect(out);

    offsets.forEach((offset, idx) => {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const g = ctx.createGain();
      const isTail = idx === offsets.length - 1;
      g.gain.setValueAtTime(isTail ? 0.85 : 0.72, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + (isTail ? dur : 0.013));
      noise.connect(g).connect(bp);
      noise.start(t + offset);
      noise.stop(t + offset + (isTail ? dur + 0.02 : 0.018));
    });

    // Subtle bright air slap for 909 clap
    if (is909) {
      this.addClick(ctx, t + 0.03, out, 3800, 0.9, 0.22 + (drive / 100) * 0.18, dur * 0.55);
    }
  }

  private synthHat(
    ctx: AudioContext,
    t: number,
    out: GainNode,
    track: TrackParams,
    tune: number,
    decay: number,
    color: number,
    drive: number,
    open: boolean
  ) {
    const eng = track.engine;
    const tuneScale = 0.78 + (tune / 100) * 0.44;
    const freqs = eng === 'tr-909' || eng === 'fm-perc' ? TR909_HAT_FREQS : TR808_HAT_FREQS;

    const dur = open
      ? (eng === 'tr-606' ? 0.16 : 0.18) + (decay / 100) * (eng === 'tr-606' ? 0.48 : 0.68)
      : 0.024 + (decay / 100) * (eng === 'tr-606' ? 0.08 : 0.12);

    // Classic dual filter stack: Bandpass shimmer + steep Highpass (real 808/606/909 circuit!)
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(
      (eng === 'tr-606' ? 8400 : eng === 'tr-808' ? 9800 : 10400) + (color - 50) * 40,
      t
    );
    bp.Q.setValueAtTime(eng === 'tr-606' ? 1.55 : eng === 'tr-808' ? 1.3 : 1.0, t);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(
      (eng === 'tr-606' ? 7600 : eng === 'tr-808' ? 6800 : 7200) + (drive / 100) * 1600,
      t
    );
    hp.Q.setValueAtTime(0.85, t);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.62, t + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    bp.connect(hp).connect(env).connect(out);

    // 6 Schmitt-trigger square oscillators (exact Roland 808/606 bank)
    freqs.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f * tuneScale, t);
      const og = ctx.createGain();
      og.gain.value = 0.16;
      osc.connect(og).connect(bp);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });

    // Air noise layer stronger on 909/FM cymbals, pure metallic sizzle on 606/808
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const ng = ctx.createGain();
      ng.gain.value =
        eng === 'tr-909' ? 0.42 : eng === 'fm-perc' ? 0.36 : eng === 'tr-606' ? 0.18 : 0.14;
      n.connect(ng).connect(hp);
      n.start(t);
      n.stop(t + dur + 0.02);
    }
  }
}

export const sharedAudioEngine = new Tr6sAudioEngine();
