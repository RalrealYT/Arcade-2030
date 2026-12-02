class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.06,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  move(): void {
    this.playTone(260, 0.045, 'sine', 0.03);
  }

  rotate(): void {
    this.playTone(420, 0.06, 'triangle', 0.04);
  }

  lock(): void {
    this.playTone(175, 0.08, 'triangle', 0.05);
  }

  drop(): void {
    this.playTone(140, 0.11, 'sine', 0.075);
  }

  clear(lines: number): void {
    const notes = lines >= 4 ? [523, 659, 784, 1046] : [440, 587, 740].slice(0, lines + 1);
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.14, 'triangle', 0.065, idx * 0.055);
    });
  }

  gameOver(): void {
    [330, 277, 220, 165].forEach((freq, idx) => {
      this.playTone(freq, 0.18, 'sawtooth', 0.045, idx * 0.09);
    });
  }
}

export const arcadeAudio = new ArcadeAudio();
