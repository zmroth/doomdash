/**
 * Procedural audio using Web Audio API.
 * No sound files needed - everything is synthesized.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Engine sound
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  // Ambient drone
  private ambientOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;

  // Wind noise
  private windNoise: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;

  private initialized = false;

  init(): void {
    if (this.initialized) return;

    try {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.5;
      this.masterGain.connect(this.ctx.destination);

      this.initEngine();
      this.initAmbient();
      this.initWind();
      this.initialized = true;
    } catch {
      // Web Audio not available - silent mode
    }
  }

  private initEngine(): void {
    if (!this.ctx || !this.masterGain) return;

    // Engine = low sawtooth + filter for that growling car sound
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 40;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 200;
    this.engineFilter.Q.value = 2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
  }

  private initAmbient(): void {
    if (!this.ctx || !this.masterGain) return;

    // Low ominous drone
    this.ambientOsc = this.ctx.createOscillator();
    this.ambientOsc.type = 'sine';
    this.ambientOsc.frequency.value = 55; // low A

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.04;

    this.ambientOsc.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    this.ambientOsc.start();
  }

  private initWind(): void {
    if (!this.ctx || !this.masterGain) return;

    // White noise → bandpass filter = wind
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.windNoise = this.ctx.createBufferSource();
    this.windNoise.buffer = buffer;
    this.windNoise.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 800;
    windFilter.Q.value = 0.5;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    this.windNoise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windNoise.start();
  }

  updateEngine(speed: number): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;

    const absSpeed = Math.abs(speed);
    const speedRatio = absSpeed / 45; // MAX_SPEED

    // Engine pitch: 40Hz idle → 120Hz at max
    this.engineOsc.frequency.value = 40 + speedRatio * 80;

    // Engine volume: quiet at idle, louder with speed
    this.engineGain.gain.value = 0.03 + speedRatio * 0.12;

    // Filter opens up with speed (more harmonics = rawer sound)
    this.engineFilter.frequency.value = 200 + speedRatio * 600;

    // Wind gets louder with speed
    if (this.windGain) {
      this.windGain.gain.value = speedRatio * 0.08;
    }
  }

  playHorn(): void {
    if (!this.ctx || !this.masterGain) return;

    // Dual-tone horn (classic car horn is two notes)
    const now = this.ctx.currentTime;

    for (const freq of [340, 420]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.6);
    }
  }

  playCollision(): void {
    if (!this.ctx || !this.masterGain) return;

    // Noise burst + low thud
    const now = this.ctx.currentTime;

    // Thud
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(100, now);
    thud.frequency.exponentialRampToValueAtTime(30, now + 0.2);

    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.3, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.3);

    // Crunch (filtered noise)
    const bufferSize = this.ctx.sampleRate * 0.15;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.12, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noise.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
  }

  playZombieGroan(): void {
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Filtered oscillator that sweeps down = zombie groan
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.6);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    filter.Q.value = 4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  playNotification(): void {
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Two-tone ascending ding (like a phone notification)
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = i === 0 ? 880 : 1100;

      const gain = this.ctx.createGain();
      const start = now + i * 0.12;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  }

  playPickup(): void {
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Ascending three-note chime
    const notes = [523, 659, 784]; // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;

      const gain = this.ctx!.createGain();
      const start = now + i * 0.1;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.35);
    });
  }

  playDelivery(): void {
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Triumphant ascending arpeggio
    const notes = [523, 659, 784, 1047]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;

      const gain = this.ctx!.createGain();
      const start = now + i * 0.08;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.55);
    });
  }

  playFail(): void {
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Descending sad tones
    const notes = [440, 370, 311]; // A4, F#4, Eb4
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;

      const gain = this.ctx!.createGain();
      const start = now + i * 0.2;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  playDeathSting(): void {
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Dissonant low drone + noise burst
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.linearRampToValueAtTime(40, now + 2);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.5);
  }

  // Tire screech - continuous noise that scales with drift amount
  private screechNode: OscillatorNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechActive = false;

  updateDrift(driftAmount: number): void {
    if (!this.ctx || !this.masterGain) return;

    if (driftAmount > 0.15 && !this.screechActive) {
      // Start screech
      this.screechNode = this.ctx.createOscillator();
      this.screechNode.type = 'sawtooth';
      this.screechNode.frequency.value = 800;

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 2000;
      this.screechFilter.Q.value = 3;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;

      this.screechNode.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      this.screechNode.start();
      this.screechActive = true;
    }

    if (this.screechActive && this.screechGain && this.screechFilter) {
      if (driftAmount > 0.15) {
        const intensity = (driftAmount - 0.15) / 0.85;
        this.screechGain.gain.value = intensity * 0.06;
        this.screechFilter.frequency.value = 1500 + intensity * 2000;
      } else {
        // Stop screech
        this.screechGain.gain.value = 0;
        try {
          this.screechNode?.stop();
        } catch {}
        this.screechActive = false;
        this.screechNode = null;
        this.screechGain = null;
        this.screechFilter = null;
      }
    }
  }

  setAmbientVolume(vol: number): void {
    if (this.ambientGain) {
      this.ambientGain.gain.value = vol * 0.04;
    }
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume();
    }
  }
}
