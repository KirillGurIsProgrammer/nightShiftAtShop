export class HorrorAudio {
  private context: AudioContext | null = null;

  async unlock(): Promise<void> {
    if (typeof window.AudioContext === 'undefined') return;

    this.context ??= new window.AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
  }

  playStinger(volume: number): void {
    this.playTone(184, 48, 0.62, volume, 'sawtooth');
    this.playTone(510, 116, 0.48, volume * 0.45, 'triangle');
  }

  playWindowThud(volume: number): void {
    this.playTone(86, 35, 0.3, volume, 'sine');

    const context = this.context;
    if (!context || context.state !== 'running' || volume <= 0) return;

    const duration = 0.18;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length);
    }

    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const now = context.currentTime;
    noise.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, now);
    gain.gain.setValueAtTime(Math.max(0.0001, volume * 0.24), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    noise.start(now);
    noise.stop(now + duration);
  }

  private playTone(
    startFrequency: number,
    endFrequency: number,
    duration: number,
    volume: number,
    type: OscillatorType,
  ): void {
    const context = this.context;
    if (!context || context.state !== 'running' || volume <= 0) return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const end = now + duration;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFrequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, end);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.28), now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(end);
  }
}
