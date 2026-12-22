import type { MapId } from './types';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private isPlayingRun = false;
  private currentMap: MapId = 'rail';

  constructor(soundEnabled = true, musicEnabled = true) {
    this.soundEnabled = soundEnabled;
    this.musicEnabled = musicEnabled;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.soundEnabled ? 0.55 : 0;
      this.musicGain.gain.value = this.musicEnabled ? 0.22 : 0;
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.55 : 0, this.ctx.currentTime, 0.04);
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.22 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setMap(map: MapId): void {
    this.currentMap = map;
  }

  startMusic(): void {
    this.isPlayingRun = true;
    this.unlock();
    if (this.musicTimer !== null) return;
    this.stepIndex = 0;
    const stepMs = 128; // ~117 BPM 16th-note pulse
    this.musicTimer = window.setInterval(() => {
      if (!this.isPlayingRun || !this.musicEnabled || !this.ctx || !this.musicGain) return;
      if (this.ctx.state !== 'running') return;
      this.playMusicStep(this.stepIndex++);
    }, stepMs);
  }

  stopMusic(): void {
    this.isPlayingRun = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const t = this.ctx.currentTime;
    const barStep = step % 16;

    // Kick on 0, 6, 8, 14 (energetic sewer-breakbeat feel)
    if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 14) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      gain.gain.setValueAtTime(0.65, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    // Crisp offbeat hi-hat
    if (barStep % 2 === 1 || barStep === 12) {
      this.playNoiseBurst(t, 0.032, barStep === 4 || barStep === 12 ? 0.18 : 0.08, 4200, this.musicGain);
    }

    // Subtle snare clap on 4 and 12
    if (barStep === 4 || barStep === 12) {
      this.playNoiseBurst(t, 0.085, 0.25, 1600, this.musicGain);
    }

    // Driving bassline tailored per map scale
    const bassPatterns: Record<MapId, number[]> = {
      rail: [55, 0, 55, 65.4, 73.4, 0, 65.4, 0, 55, 0, 82.4, 0, 73.4, 0, 65.4, 61.7],
      bridge: [61.7, 0, 61.7, 73.4, 82.4, 0, 73.4, 0, 92.5, 0, 82.4, 0, 73.4, 0, 69.3, 61.7],
      docks: [49, 0, 49, 58.3, 65.4, 0, 49, 0, 43.7, 0, 58.3, 0, 65.4, 0, 58.3, 55],
      times: [65.4, 0, 65.4, 77.8, 87.3, 0, 77.8, 0, 98, 0, 87.3, 0, 77.8, 0, 73.4, 65.4],
      park: [43.7, 0, 43.7, 52.4, 58.3, 0, 52.4, 0, 65.4, 0, 58.3, 0, 52.4, 0, 49, 43.7],
      site: [58.3, 0, 58.3, 69.3, 77.8, 0, 69.3, 0, 87.3, 0, 77.8, 0, 69.3, 0, 65.4, 58.3],
    };
    const freq = bassPatterns[this.currentMap][barStep];
    if (freq > 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, t);
      filter.frequency.exponentialRampToValueAtTime(140, t + 0.1);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  private playNoiseBurst(
    startTime: number,
    duration: number,
    volume: number,
    filterFreq: number,
    dest: AudioNode,
  ): void {
    if (!this.ctx) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    source.start(startTime);
    source.stop(startTime + duration + 0.01);
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    }
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  playLaneSwitch(): void {
    this.unlock();
    this.tone('triangle', 260, 420, 0.065, 0.2);
  }

  playJump(superJump = false): void {
    this.unlock();
    this.tone('sine', superJump ? 240 : 200, superJump ? 760 : 540, superJump ? 0.24 : 0.16, 0.28);
    if (superJump) {
      this.tone('triangle', 420, 980, 0.18, 0.14, 0.04);
    }
  }

  playRoll(): void {
    this.unlock();
    this.tone('sawtooth', 260, 95, 0.14, 0.12);
    if (this.sfxGain && this.ctx && this.soundEnabled) {
      this.playNoiseBurst(this.ctx.currentTime, 0.1, 0.12, 900, this.sfxGain);
    }
  }

  playPizza(combo: number): void {
    this.unlock();
    const pitchBoost = Math.min(combo, 14) * 32;
    this.tone('sine', 620 + pitchBoost, 860 + pitchBoost, 0.09, 0.2);
    this.tone('triangle', 930 + pitchBoost, 1240 + pitchBoost, 0.08, 0.1, 0.025);
  }

  playOoze(): void {
    this.unlock();
    this.tone('triangle', 380, 760, 0.12, 0.24);
    this.tone('sine', 760, 1140, 0.14, 0.18, 0.06);
  }

  playPowerUp(): void {
    this.unlock();
    this.tone('triangle', 440, 554, 0.09, 0.24, 0);
    this.tone('triangle', 554, 659, 0.09, 0.24, 0.07);
    this.tone('triangle', 659, 880, 0.18, 0.26, 0.14);
  }

  playShellActivate(): void {
    this.unlock();
    this.tone('sawtooth', 180, 620, 0.18, 0.18, 0);
    this.tone('sine', 520, 1040, 0.22, 0.22, 0.05);
  }

  playShellSmash(): void {
    this.unlock();
    this.tone('square', 220, 60, 0.22, 0.22);
    this.tone('sawtooth', 480, 120, 0.16, 0.16, 0.02);
    if (this.sfxGain && this.ctx && this.soundEnabled) {
      this.playNoiseBurst(this.ctx.currentTime, 0.22, 0.32, 600, this.sfxGain);
    }
  }

  playStumble(): void {
    this.unlock();
    this.tone('sawtooth', 150, 55, 0.22, 0.28);
    if (this.sfxGain && this.ctx && this.soundEnabled) {
      this.playNoiseBurst(this.ctx.currentTime, 0.16, 0.25, 450, this.sfxGain);
    }
  }

  playBiomeShift(): void {
    this.unlock();
    this.tone('sine', 330, 495, 0.2, 0.2, 0);
    this.tone('sine', 495, 660, 0.26, 0.2, 0.12);
    this.tone('triangle', 660, 990, 0.35, 0.16, 0.24);
  }

  playGameOver(): void {
    this.unlock();
    this.tone('sawtooth', 260, 196, 0.2, 0.22, 0);
    this.tone('sawtooth', 196, 146, 0.22, 0.22, 0.16);
    this.tone('sawtooth', 146, 98, 0.45, 0.24, 0.34);
  }

  playClick(): void {
    this.unlock();
    this.tone('triangle', 520, 680, 0.05, 0.16);
  }

  dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
