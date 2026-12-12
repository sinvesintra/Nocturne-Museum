/**
 * Procedural Nocturnal Gallery Soundscapes using the Web Audio API.
 * Synthesizes selectable atmospheric environments natively without external audio assets.
 */

export type SoundscapeId = 'drone' | 'vinyl' | 'subterranean' | 'rain';

export interface SoundscapePreset {
  id: SoundscapeId;
  name: string;
  subtitle: string;
}

export const SOUNDSCAPE_PRESETS: SoundscapePreset[] = [
  {
    id: 'drone',
    name: 'Architectural Drone',
    subtitle: 'Harmonic vault resonance & quiet room air',
  },
  {
    id: 'vinyl',
    name: 'Vinyl Crackle',
    subtitle: 'Aged wax surface dust & warm stylus hum',
  },
  {
    id: 'subterranean',
    name: 'Subterranean Echo',
    subtitle: 'Cavernous water drops & damped stone delay',
  },
  {
    id: 'rain',
    name: 'Midnight Rain',
    subtitle: 'Nocturnal downpour against distant glass',
  },
];

export function isValidSoundscapeId(value: string | null): value is SoundscapeId {
  return (
    value === 'drone' ||
    value === 'vinyl' ||
    value === 'subterranean' ||
    value === 'rain'
  );
}

interface SessionCleanupHandle {
  master: GainNode;
  stopables: Array<OscillatorNode | AudioBufferSourceNode>;
  nodes: AudioNode[];
  timers: number[];
}

class NocturnalSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private currentPreset: SoundscapeId = 'drone';
  private volume = 0.75; // Normalized 0..1 user preference
  private isPlaying = false;
  private activeSession: SessionCleanupHandle | null = null;

  public getPreset(): SoundscapeId {
    return this.currentPreset;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.max(0.05, Math.min(1, nextVolume));
    this.volume = clamped;
    if (this.ctx && this.activeSession && this.isPlaying) {
      const now = this.ctx.currentTime;
      const targetGain = this.getTargetGainForPreset(this.currentPreset);
      try {
        this.activeSession.master.gain.cancelScheduledValues(now);
        this.activeSession.master.gain.setTargetAtTime(targetGain, now, 0.08);
      } catch {
        // Ignore automation curve issues
      }
    }
  }

  public setPreset(preset: SoundscapeId): boolean {
    const changed = this.currentPreset !== preset;
    this.currentPreset = preset;

    if (this.isPlaying && changed) {
      this.stop();
      return this.start(preset);
    }
    return this.isPlaying;
  }

  public start(preset?: SoundscapeId): boolean {
    if (preset) {
      if (this.isPlaying && preset !== this.currentPreset) {
        this.currentPreset = preset;
        this.stop();
      } else {
        this.currentPreset = preset;
      }
    }

    if (this.isPlaying) return true;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const ctx = this.ctx;
      const now = ctx.currentTime;

      const master = ctx.createGain();
      const targetGain = this.getTargetGainForPreset(this.currentPreset);
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(targetGain, now + 1.8);
      master.connect(ctx.destination);

      const session: SessionCleanupHandle = {
        master,
        stopables: [],
        nodes: [master],
        timers: [],
      };

      switch (this.currentPreset) {
        case 'vinyl':
          this.buildVinylCrackle(ctx, session, now);
          break;
        case 'subterranean':
          this.buildSubterraneanEcho(ctx, session, now);
          break;
        case 'rain':
          this.buildMidnightRain(ctx, session, now);
          break;
        case 'drone':
        default:
          this.buildArchitecturalDrone(ctx, session, now);
          break;
      }

      this.activeSession = session;
      this.isPlaying = true;
      return true;
    } catch {
      return false;
    }
  }

  public stop(): void {
    if (!this.isPlaying || !this.ctx || !this.activeSession) {
      this.isPlaying = false;
      return;
    }

    const session = this.activeSession;
    this.activeSession = null;
    this.isPlaying = false;

    // Stop any procedural timers immediately so no new impulses fire during fade-out
    session.timers.forEach((timerId) => {
      window.clearTimeout(timerId);
      window.clearInterval(timerId);
    });
    session.timers.length = 0;

    const now = this.ctx.currentTime;
    try {
      session.master.gain.cancelScheduledValues(now);
      session.master.gain.setValueAtTime(Math.max(session.master.gain.value, 0.0001), now);
      session.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    } catch {
      // Ignore fade errors
    }

    window.setTimeout(() => {
      session.stopables.forEach((src) => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Already stopped
        }
      });
      session.nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      });
    }, 820);
  }

  private getTargetGainForPreset(preset: SoundscapeId): number {
    const baseGain: Record<SoundscapeId, number> = {
      drone: 0.22,
      vinyl: 0.26,
      subterranean: 0.24,
      rain: 0.24,
    };
    return Math.max(0.01, baseGain[preset] * this.volume);
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds: number, channels = 2): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(channels, length, ctx.sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.8;
      }
      this.crossfadeLoopEdges(data, Math.floor(ctx.sampleRate * 0.15));
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number, channels = 2): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(channels, length, ctx.sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
        b6 = white * 0.115926;
      }
      this.crossfadeLoopEdges(data, Math.floor(ctx.sampleRate * 0.15));
    }
    return buffer;
  }

  private crossfadeLoopEdges(data: Float32Array, fadeSamples: number): void {
    const len = data.length;
    const count = Math.min(fadeSamples, Math.floor(len / 4));
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const tailIdx = len - count + i;
      const blended = data[i] * t + data[tailIdx] * (1 - t);
      data[i] = blended;
      data[tailIdx] = blended;
    }
  }

  /**
   * 1. Architectural Drone — Deep harmonic chord + breathing air floor
   */
  private buildArchitecturalDrone(
    ctx: AudioContext,
    session: SessionCleanupHandle,
    now: number
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(0.8, now);
    filter.connect(session.master);
    session.nodes.push(filter);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.06, now);
    lfoGain.gain.setValueAtTime(75, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    session.stopables.push(lfo);
    session.nodes.push(lfoGain);

    const freqs = [73.42, 110.0, 146.83, 185.0];
    const gains = [0.32, 0.24, 0.14, 0.08];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1.5) * 3.5, now);
      oscGain.gain.setValueAtTime(gains[idx], now);
      osc.connect(oscGain);
      oscGain.connect(filter);
      osc.start(now);
      session.stopables.push(osc);
      session.nodes.push(oscGain);
    });

    const noiseBuffer = this.createBrownNoiseBuffer(ctx, 4, 2);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.setValueAtTime(160, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.14, now);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(session.master);
    noise.start(now);

    session.stopables.push(noise);
    session.nodes.push(noiseFilter, noiseGain);
  }

  /**
   * 2. Vinyl Crackle — Turntable motor rumble, warm wax hiss, stochastic dust crackles
   */
  private buildVinylCrackle(
    ctx: AudioContext,
    session: SessionCleanupHandle,
    now: number
  ): void {
    // Low turntable motor hum (55Hz + quiet 110Hz overtone)
    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.setValueAtTime(55, now);
    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.06, now);
    humOsc.connect(humGain);
    humGain.connect(session.master);
    humOsc.start(now);
    session.stopables.push(humOsc);
    session.nodes.push(humGain);

    // Subtle faint warm ambient harmonic bed (gives nocturnal room feel behind the wax)
    const bedOsc = ctx.createOscillator();
    bedOsc.type = 'sine';
    bedOsc.frequency.setValueAtTime(146.83, now);
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.025, now);
    bedOsc.connect(bedGain);
    bedGain.connect(session.master);
    bedOsc.start(now);
    session.stopables.push(bedOsc);
    session.nodes.push(bedGain);

    // Continuous warm analog groove hiss (filtered pink noise)
    const hissBuffer = this.createPinkNoiseBuffer(ctx, 4, 2);
    const hissSource = ctx.createBufferSource();
    hissSource.buffer = hissBuffer;
    hissSource.loop = true;

    const hissBand = ctx.createBiquadFilter();
    hissBand.type = 'bandpass';
    hissBand.frequency.setValueAtTime(920, now);
    hissBand.Q.setValueAtTime(0.55, now);

    const hissWarmth = ctx.createBiquadFilter();
    hissWarmth.type = 'lowpass';
    hissWarmth.frequency.setValueAtTime(2400, now);

    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.24, now);

    hissSource.connect(hissBand);
    hissBand.connect(hissWarmth);
    hissWarmth.connect(hissGain);
    hissGain.connect(session.master);
    hissSource.start(now);
    session.stopables.push(hissSource);
    session.nodes.push(hissBand, hissWarmth, hissGain);

    // Stochastic vinyl dust & warm resonant pops buffer (6-second loop)
    const crackleDuration = 6;
    const length = Math.floor(ctx.sampleRate * crackleDuration);
    const crackleBuffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = crackleBuffer.getChannelData(ch);
      let i = 0;
      while (i < length) {
        const r = Math.random();
        if (r < 0.0028) {
          // Micro dust speck
          const amp = (Math.random() * 0.45 + 0.15) * (Math.random() < 0.5 ? 1 : -1);
          const decayLen = Math.floor(ctx.sampleRate * (0.0012 + Math.random() * 0.002));
          for (let d = 0; d < decayLen && i + d < length; d++) {
            data[i + d] += amp * Math.exp(-d / (decayLen * 0.28));
          }
          i += Math.floor(ctx.sampleRate * 0.008);
        } else if (r < 0.00315) {
          // Deeper warm wax pop
          const amp = (Math.random() * 0.75 + 0.25) * (Math.random() < 0.5 ? 1 : -1);
          const decayLen = Math.floor(ctx.sampleRate * (0.004 + Math.random() * 0.006));
          for (let d = 0; d < decayLen && i + d < length; d++) {
            const wobble = Math.sin(d * 0.45);
            data[i + d] += amp * Math.exp(-d / (decayLen * 0.35)) * (0.7 + 0.3 * wobble);
          }
          i += Math.floor(ctx.sampleRate * 0.03);
        } else {
          i++;
        }
      }
      this.crossfadeLoopEdges(data, Math.floor(ctx.sampleRate * 0.05));
    }

    const crackleSource = ctx.createBufferSource();
    crackleSource.buffer = crackleBuffer;
    crackleSource.loop = true;

    const crackleTone = ctx.createBiquadFilter();
    crackleTone.type = 'lowpass';
    crackleTone.frequency.setValueAtTime(3400, now);
    crackleTone.Q.setValueAtTime(0.7, now);

    const crackleHighpass = ctx.createBiquadFilter();
    crackleHighpass.type = 'highpass';
    crackleHighpass.frequency.setValueAtTime(280, now);

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.32, now);

    // Subtle 33.3 RPM cyclic dust swell (~0.55Hz)
    const rpmLfo = ctx.createOscillator();
    rpmLfo.type = 'sine';
    rpmLfo.frequency.setValueAtTime(0.555, now);
    const rpmGain = ctx.createGain();
    rpmGain.gain.setValueAtTime(0.06, now);
    rpmLfo.connect(rpmGain);
    rpmGain.connect(crackleGain.gain);
    rpmLfo.start(now);

    crackleSource.connect(crackleHighpass);
    crackleHighpass.connect(crackleTone);
    crackleTone.connect(crackleGain);
    crackleGain.connect(session.master);
    crackleSource.start(now);

    session.stopables.push(crackleSource, rpmLfo);
    session.nodes.push(crackleHighpass, crackleTone, crackleGain, rpmGain);
  }

  /**
   * 3. Subterranean Echo — Cavernous draft, vault sub-resonance, echoing water drops
   */
  private buildSubterraneanEcho(
    ctx: AudioContext,
    session: SessionCleanupHandle,
    now: number
  ): void {
    // Deep cold cavern wind draft
    const draftBuffer = this.createBrownNoiseBuffer(ctx, 5, 2);
    const draftSource = ctx.createBufferSource();
    draftSource.buffer = draftBuffer;
    draftSource.loop = true;

    const draftBand = ctx.createBiquadFilter();
    draftBand.type = 'bandpass';
    draftBand.frequency.setValueAtTime(125, now);
    draftBand.Q.setValueAtTime(2.4, now);

    const draftLfo = ctx.createOscillator();
    draftLfo.type = 'sine';
    draftLfo.frequency.setValueAtTime(0.045, now);
    const draftLfoGain = ctx.createGain();
    draftLfoGain.gain.setValueAtTime(38, now);
    draftLfo.connect(draftLfoGain);
    draftLfoGain.connect(draftBand.frequency);
    draftLfo.start(now);

    const draftGain = ctx.createGain();
    draftGain.gain.setValueAtTime(0.42, now);

    draftSource.connect(draftBand);
    draftBand.connect(draftGain);
    draftGain.connect(session.master);
    draftSource.start(now);

    session.stopables.push(draftSource, draftLfo);
    session.nodes.push(draftBand, draftLfoGain, draftGain);

    // Sub-vault resonant drone (A1 55Hz + E2 82.41Hz)
    [55.0, 82.41].forEach((freq, idx) => {
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(freq, now);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(idx === 0 ? 0.18 : 0.09, now);
      subOsc.connect(subGain);
      subGain.connect(session.master);
      subOsc.start(now);
      session.stopables.push(subOsc);
      session.nodes.push(subGain);
    });

    // Multi-tap stereo damped feedback delay network for cavernous echoes
    const echoInput = ctx.createGain();
    echoInput.gain.setValueAtTime(1.0, now);

    const delayL = ctx.createDelay(2.0);
    delayL.delayTime.setValueAtTime(0.37, now);

    const delayR = ctx.createDelay(2.0);
    delayR.delayTime.setValueAtTime(0.53, now);

    const dampL = ctx.createBiquadFilter();
    dampL.type = 'lowpass';
    dampL.frequency.setValueAtTime(1350, now);

    const dampR = ctx.createBiquadFilter();
    dampR.type = 'lowpass';
    dampR.frequency.setValueAtTime(1150, now);

    const fbL = ctx.createGain();
    fbL.gain.setValueAtTime(0.54, now);

    const fbR = ctx.createGain();
    fbR.gain.setValueAtTime(0.52, now);

    const panL = ctx.createStereoPanner();
    panL.pan.setValueAtTime(-0.55, now);

    const panR = ctx.createStereoPanner();
    panR.pan.setValueAtTime(0.55, now);

    const echoWetGain = ctx.createGain();
    echoWetGain.gain.setValueAtTime(0.55, now);

    // Dry + ping-pong cross feedback
    echoInput.connect(delayL);
    echoInput.connect(delayR);

    delayL.connect(dampL);
    dampL.connect(fbL);
    fbL.connect(delayR);
    dampL.connect(panL);
    panL.connect(echoWetGain);

    delayR.connect(dampR);
    dampR.connect(fbR);
    fbR.connect(delayL);
    dampR.connect(panR);
    panR.connect(echoWetGain);

    echoInput.connect(session.master);
    echoWetGain.connect(session.master);

    session.nodes.push(
      echoInput,
      delayL,
      delayR,
      dampL,
      dampR,
      fbL,
      fbR,
      panL,
      panR,
      echoWetGain
    );

    // Procedural echoing water droplets
    const scheduleNextDrop = () => {
      if (!this.isPlaying || this.activeSession !== session || !this.ctx) return;

      const t = this.ctx.currentTime;
      const dropOsc = this.ctx.createOscillator();
      const dropGain = this.ctx.createGain();
      const dropPan = this.ctx.createStereoPanner();

      const baseFreq = 680 + Math.random() * 620;
      dropOsc.type = 'sine';
      dropOsc.frequency.setValueAtTime(baseFreq, t);
      dropOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, t + 0.048);

      const peak = 0.05 + Math.random() * 0.055;
      dropGain.gain.setValueAtTime(0.0001, t);
      dropGain.gain.linearRampToValueAtTime(peak, t + 0.004);
      dropGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);

      dropPan.pan.setValueAtTime((Math.random() * 2 - 1) * 0.65, t);

      dropOsc.connect(dropGain);
      dropGain.connect(dropPan);
      dropPan.connect(echoInput);

      dropOsc.start(t);
      dropOsc.stop(t + 0.1);

      const nextDelayMs = 1500 + Math.random() * 2600;
      const timerId = window.setTimeout(scheduleNextDrop, nextDelayMs);
      session.timers.push(timerId);
    };

    const initialTimer = window.setTimeout(scheduleNextDrop, 650);
    session.timers.push(initialTimer);
  }

  /**
   * 4. Midnight Rain — Layered nocturnal downpour, distant rumble, delicate droplet patter
   */
  private buildMidnightRain(
    ctx: AudioContext,
    session: SessionCleanupHandle,
    now: number
  ): void {
    // Main rainfall body (pink noise shaped to sound like rain outside stone walls)
    const rainBuffer = this.createPinkNoiseBuffer(ctx, 5, 2);
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = rainBuffer;
    rainSource.loop = true;

    const rainHighpass = ctx.createBiquadFilter();
    rainHighpass.type = 'highpass';
    rainHighpass.frequency.setValueAtTime(220, now);

    const rainLowpass = ctx.createBiquadFilter();
    rainLowpass.type = 'lowpass';
    rainLowpass.frequency.setValueAtTime(1650, now);
    rainLowpass.Q.setValueAtTime(0.6, now);

    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.46, now);

    // Slow gusting rain intensity LFO
    const gustLfo = ctx.createOscillator();
    gustLfo.type = 'sine';
    gustLfo.frequency.setValueAtTime(0.085, now);
    const gustFilterGain = ctx.createGain();
    gustFilterGain.gain.setValueAtTime(380, now);
    gustLfo.connect(gustFilterGain);
    gustFilterGain.connect(rainLowpass.frequency);
    gustLfo.start(now);

    rainSource.connect(rainHighpass);
    rainHighpass.connect(rainLowpass);
    rainLowpass.connect(rainGain);
    rainGain.connect(session.master);
    rainSource.start(now);

    session.stopables.push(rainSource, gustLfo);
    session.nodes.push(rainHighpass, rainLowpass, rainGain, gustFilterGain);

    // Deep atmospheric low rumble (distant storm weight)
    const rumbleBuffer = this.createBrownNoiseBuffer(ctx, 5, 2);
    const rumbleSource = ctx.createBufferSource();
    rumbleSource.buffer = rumbleBuffer;
    rumbleSource.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(145, now);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.28, now);

    rumbleSource.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(session.master);
    rumbleSource.start(now);

    session.stopables.push(rumbleSource);
    session.nodes.push(rumbleFilter, rumbleGain);

    // Delicate raindrop patter texture on glass/stone courtyard
    const patterDuration = 4;
    const pLength = Math.floor(ctx.sampleRate * patterDuration);
    const patterBuffer = ctx.createBuffer(2, pLength, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = patterBuffer.getChannelData(ch);
      for (let i = 0; i < pLength; i++) {
        if (Math.random() < 0.0085) {
          const amp = (Math.random() * 0.4 + 0.1) * (Math.random() < 0.5 ? 1 : -1);
          const len = Math.floor(ctx.sampleRate * (0.0015 + Math.random() * 0.0025));
          for (let d = 0; d < len && i + d < pLength; d++) {
            data[i + d] += amp * Math.exp(-d / (len * 0.3));
          }
        }
      }
      this.crossfadeLoopEdges(data, Math.floor(ctx.sampleRate * 0.05));
    }

    const patterSource = ctx.createBufferSource();
    patterSource.buffer = patterBuffer;
    patterSource.loop = true;

    const patterBand = ctx.createBiquadFilter();
    patterBand.type = 'bandpass';
    patterBand.frequency.setValueAtTime(2200, now);
    patterBand.Q.setValueAtTime(0.85, now);

    const patterGain = ctx.createGain();
    patterGain.gain.setValueAtTime(0.22, now);

    patterSource.connect(patterBand);
    patterBand.connect(patterGain);
    patterGain.connect(session.master);
    patterSource.start(now);

    session.stopables.push(patterSource);
    session.nodes.push(patterBand, patterGain);
  }
}

export const soundscapeEngine = new NocturnalSoundscapeEngine();
