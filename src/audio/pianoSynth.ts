import type { InstrumentId } from '../types/piano';

// Polyphonic Multi-Instrument Web Audio Synthesizer with Hall Reverb & Real-Time FFT Analyser

interface ActiveVoice {
  midi: number;
  gainNode: GainNode;
  oscillators: OscillatorNode[];
  auxNodes: AudioNode[];
  filter: BiquadFilterNode;
  released: boolean;
  sustained: boolean;
  releaseDuration: number;
  stopTimer?: number;
}

class PianoSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private analyser: AnalyserNode | null = null;

  private activeVoices: Map<number, ActiveVoice[]> = new Map();
  private sustainActive = false;
  private volume = 0.82;
  private muted = false;
  private instrument: InstrumentId = 'grand';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.22;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128; // 64 frequency bins, lightweight for 60fps aurora
      this.analyser.smoothingTimeConstant = 0.82;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.82;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0.30;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createHallImpulse(this.ctx, 2.2, 2.7);

      this.dryGain.connect(this.compressor);
      this.wetGain.connect(this.reverbNode);
      this.reverbNode.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private createHallImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const envelope = Math.pow(1 - t, decay);
        const white = (Math.random() * 2 - 1) * envelope;
        lastOut = lastOut * 0.65 + white * 0.35;
        channelData[i] = lastOut;
      }
    }
    return impulse;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setInstrument(id: InstrumentId): void {
    this.instrument = id;
    if (this.wetGain && this.ctx) {
      const wetLevel = id === 'synth' ? 0.45 : id === 'musicbox' ? 0.38 : 0.28;
      this.wetGain.gain.setTargetAtTime(wetLevel, this.ctx.currentTime, 0.05);
    }
  }

  public getInstrument(): InstrumentId {
    return this.instrument;
  }

  public getFrequencyData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setSustain(active: boolean): void {
    this.sustainActive = active;
    if (!active) {
      this.activeVoices.forEach((voices, midi) => {
        voices.forEach((voice) => {
          if (voice.sustained && !voice.released) {
            this.fadeOutVoice(voice, midi, voice.releaseDuration);
          }
        });
      });
    }
  }

  public isSustain(): boolean {
    return this.sustainActive;
  }

  public midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  public noteOn(midi: number, velocity = 0.8): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain || !this.wetGain) return;

    const now = ctx.currentTime;
    const freq = this.midiToFreq(midi);
    const vel = Math.max(0.12, Math.min(1, velocity));
    const pitchNorm = Math.max(0, Math.min(1, (midi - 21) / 87));
    const registerBalance = 1.08 - pitchNorm * 0.32;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const gainNode = ctx.createGain();
    const oscillators: OscillatorNode[] = [];
    const auxNodes: AudioNode[] = [];

    let decayTime = 3.2;
    let releaseDuration = 0.28;

    if (this.instrument === 'grand') {
      decayTime = 4.2 - pitchNorm * 2.7;
      releaseDuration = 0.28;

      const maxCutoff = Math.min(14000, freq * (3.2 + vel * 6.5));
      const sustainCutoff = Math.min(8000, freq * (1.8 + vel * 1.6));
      filter.frequency.setValueAtTime(maxCutoff, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, sustainCutoff), now + 0.38);
      filter.Q.value = 0.85;

      const peakGain = 0.24 * vel * registerBalance;
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(peakGain, now + 0.006);
      gainNode.gain.exponentialRampToValueAtTime(peakGain * 0.56, now + 0.14);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, now + decayTime);

      const osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.0012, now);
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.28 + vel * 0.18;

      const osc3 = ctx.createOscillator();
      osc3.type = 'sawtooth';
      osc3.frequency.setValueAtTime(freq * 0.9994, now);
      const osc3Gain = ctx.createGain();
      osc3Gain.gain.value = 0.14 * vel;

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      osc3.connect(osc3Gain);
      osc3Gain.connect(filter);

      oscillators.push(osc1, osc2, osc3);
      auxNodes.push(osc2Gain, osc3Gain);
    } else if (this.instrument === 'epiano') {
      // Vintage Rhodes Electric Piano: warm sine body + metallic tine bell + subtle tremolo
      decayTime = 3.6 - pitchNorm * 1.8;
      releaseDuration = 0.36;

      filter.frequency.setValueAtTime(Math.min(9500, freq * (4.0 + vel * 4.5)), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 2.2), now + 0.45);
      filter.Q.value = 1.1;

      const peakGain = 0.25 * vel * registerBalance;
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(peakGain, now + 0.005);
      gainNode.gain.exponentialRampToValueAtTime(peakGain * 0.68, now + 0.18);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, now + decayTime);

      // Warm fundamental sine
      const oscBody = ctx.createOscillator();
      oscBody.type = 'sine';
      oscBody.frequency.setValueAtTime(freq, now);

      // Tine metallic ping (4th / 7th partial fading quickly)
      const oscTine = ctx.createOscillator();
      oscTine.type = 'sine';
      oscTine.frequency.setValueAtTime(freq * 4.0, now);
      const tineGain = ctx.createGain();
      tineGain.gain.setValueAtTime(0.32 * vel, now);
      tineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

      // Gentle chorus triangle
      const oscWarm = ctx.createOscillator();
      oscWarm.type = 'triangle';
      oscWarm.frequency.setValueAtTime(freq * 1.0025, now);
      const warmGain = ctx.createGain();
      warmGain.gain.value = 0.22;

      oscBody.connect(filter);
      oscTine.connect(tineGain);
      tineGain.connect(filter);
      oscWarm.connect(warmGain);
      warmGain.connect(filter);

      oscillators.push(oscBody, oscTine, oscWarm);
      auxNodes.push(tineGain, warmGain);
    } else if (this.instrument === 'musicbox') {
      // Crystal Music Box / Celesta
      decayTime = 2.4 - pitchNorm * 0.8;
      releaseDuration = 0.55;

      filter.frequency.setValueAtTime(14000, now);
      filter.Q.value = 0.7;

      const peakGain = 0.22 * vel * (0.95 - pitchNorm * 0.2);
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(peakGain, now + 0.003);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, now + decayTime);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, now);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.998, now);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.28 * vel, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      const osc3 = ctx.createOscillator();
      osc3.type = 'triangle';
      osc3.frequency.setValueAtTime(freq * 2.0, now);
      const g3 = ctx.createGain();
      g3.gain.value = 0.16;

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      osc3.connect(g3);
      g3.connect(filter);

      oscillators.push(osc1, osc2, osc3);
      auxNodes.push(g2, g3);
    } else {
      // Ethereal Analog Synth Pad
      decayTime = 5.5;
      releaseDuration = 0.65;

      filter.frequency.setValueAtTime(Math.max(400, freq * 1.4), now);
      filter.frequency.exponentialRampToValueAtTime(Math.min(7200, freq * (3.5 + vel * 3)), now + 0.26);
      filter.Q.value = 1.6;

      const peakGain = 0.17 * vel * registerBalance;
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(peakGain, now + 0.045);
      gainNode.gain.exponentialRampToValueAtTime(peakGain * 0.78, now + 0.45);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, now + decayTime);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq * 0.996, now);

      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 1.004, now);

      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.setValueAtTime(freq * 0.5, now);
      const subGain = ctx.createGain();
      subGain.gain.value = 0.35;

      osc1.connect(filter);
      osc2.connect(filter);
      oscSub.connect(subGain);
      subGain.connect(filter);

      oscillators.push(osc1, osc2, oscSub);
      auxNodes.push(subGain);
    }

    filter.connect(gainNode);
    gainNode.connect(this.dryGain);
    gainNode.connect(this.wetGain);

    oscillators.forEach((o) => o.start(now));

    const voice: ActiveVoice = {
      midi,
      gainNode,
      oscillators,
      auxNodes,
      filter,
      released: false,
      sustained: false,
      releaseDuration,
    };

    const existing = this.activeVoices.get(midi) ?? [];
    if (existing.length >= 2) {
      const oldest = existing.shift();
      if (oldest) this.fadeOutVoice(oldest, midi, 0.06);
    }
    existing.push(voice);
    this.activeVoices.set(midi, existing);

    voice.stopTimer = window.setTimeout(() => {
      this.cleanupVoice(voice, midi);
    }, (decayTime + 0.15) * 1000);
  }

  public noteOff(midi: number): void {
    const voices = this.activeVoices.get(midi);
    if (!voices || voices.length === 0) return;

    voices.forEach((voice) => {
      if (voice.released) return;
      if (this.sustainActive) {
        voice.sustained = true;
      } else {
        this.fadeOutVoice(voice, midi, voice.releaseDuration);
      }
    });
  }

  private fadeOutVoice(voice: ActiveVoice, midi: number, releaseSec: number): void {
    if (voice.released) return;
    voice.released = true;

    if (voice.stopTimer) {
      window.clearTimeout(voice.stopTimer);
      voice.stopTimer = undefined;
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      voice.gainNode.gain.cancelScheduledValues(now);
      const currentVal = Math.max(0.0001, voice.gainNode.gain.value);
      voice.gainNode.gain.setValueAtTime(currentVal, now);
      voice.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + releaseSec);

      const stopAt = now + releaseSec + 0.04;
      voice.oscillators.forEach((o) => o.stop(stopAt));
    } catch {
      // Ignore already stopped oscillators
    }

    window.setTimeout(() => {
      this.cleanupVoice(voice, midi);
    }, (releaseSec + 0.08) * 1000);
  }

  private cleanupVoice(voice: ActiveVoice, midi: number): void {
    if (voice.stopTimer) {
      window.clearTimeout(voice.stopTimer);
      voice.stopTimer = undefined;
    }
    try {
      voice.oscillators.forEach((o) => o.disconnect());
      voice.auxNodes.forEach((n) => n.disconnect());
      voice.filter.disconnect();
      voice.gainNode.disconnect();
    } catch {
      // Already disconnected
    }
    const list = this.activeVoices.get(midi);
    if (list) {
      const idx = list.indexOf(voice);
      if (idx !== -1) list.splice(idx, 1);
      if (list.length === 0) this.activeVoices.delete(midi);
    }
  }

  public stopAll(): void {
    this.activeVoices.forEach((voices, midi) => {
      [...voices].forEach((voice) => {
        this.fadeOutVoice(voice, midi, 0.08);
      });
    });
  }
}

export const pianoSynth = new PianoSynth();
