import type { GameSettings } from './game-model';

// The user gesture that deploys or resumes a squad also unlocks Web Audio
// on iOS. Sound stays in the parent document across engine restarts.
class FieldAudio {
  private context?: AudioContext;
  private noise?: AudioBuffer;
  private music?: HTMLAudioElement;
  private musicGain?: GainNode;
  private volume = 0;
  private playing = false;

  configure(settings: GameSettings) {
    this.volume = settings.muted ? 0 : settings.soundVolume;
    if (this.music) {
      this.music.muted = settings.muted || settings.musicVolume === 0;
      if (this.musicGain) this.musicGain.gain.value = settings.muted ? 0 : settings.musicVolume;
      else this.music.volume = settings.musicVolume;
    }
  }

  start(settings: GameSettings) {
    this.playing = true;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        const ctx = this.context;
        this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.music = new Audio('./game-assets/pulse.mp3');
        this.music.loop = true;
        // Web Audio gain also works where the device controls media volume.
        if (ctx.createMediaElementSource) {
          this.musicGain = ctx.createGain();
          ctx.createMediaElementSource(this.music).connect(this.musicGain).connect(ctx.destination);
        }
      }
      this.configure(settings);
      void this.context.resume().catch(() => undefined);
      void this.music?.play().catch(() => undefined);
    } catch {
      /* A restricted web view can still play silently. */
    }
  }

  stop() {
    this.playing = false;
    this.music?.pause();
  }

  cue(id: string) {
    const ctx = this.context;
    if (!ctx || !this.noise || !this.volume || !this.playing || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const blast = ['blast', 'rocket', 'sniper', 'shotgun'].includes(id);
    const beep = ['secure', 'deploy', 'pickup', 'windup', 'alarm', 'disintegrator'].includes(id);
    const duration = blast ? 0.48 : beep ? 0.28 : id === 'hit' ? 0.21 : 0.113;
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(this.volume * (beep ? 0.085 : 0.38), now);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    volume.connect(ctx.destination);
    if (!beep) {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = blast ? 1200 : id === 'hit' ? 475 : 5300;
      filter.frequency.exponentialRampToValueAtTime(136, now + duration);
      source.connect(filter).connect(volume);
      source.start(now, Math.random() * 0.1, duration);
    }
    const tone = ctx.createOscillator();
    tone.type = beep ? 'triangle' : 'sine';
    tone.frequency.value = beep ? (id === 'alarm' ? 290 : 740) : blast ? 106 : 187;
    tone.frequency.exponentialRampToValueAtTime(
      beep ? (id === 'pickup' ? 1260 : 226) : 33,
      now + duration,
    );
    tone.connect(volume);
    tone.start(now);
    tone.stop(now + duration);
  }
}

export const fieldAudio = new FieldAudio();
