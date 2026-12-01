class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceRunning = false;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private announcementTimer: number | null = null;
  private musicTimer: number | null = null;
  private musicRunning = false;
  private musicStep = 0;
  private urgency = 0; // 0 (calm) -> 1 (frantic final sprint)
  private sfxVolume = 0.85;
  private ambienceVolume = 0.55;
  private lastFootstepAt = 0;
  private lastGateBeepAt = 0;
  private lastWhistleAt = 0;
  private duckTimer: number | null = null;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVolume * 0.25;
      this.ambienceGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.ambienceVolume * 0.22;
      this.musicGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolumes(sfx: number, ambience: number): void {
    this.sfxVolume = sfx;
    this.ambienceVolume = ambience;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
    }
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(
        ambience * 0.25,
        this.ctx.currentTime,
        0.08
      );
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        ambience * 0.22,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public setUrgency(ratio: number): void {
    this.urgency = Math.max(0, Math.min(1, ratio));
  }

  public getVoiceAudioTarget(): {
    ctx: AudioContext;
    gain: GainNode;
    volume: number;
  } | null {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return null;
    return { ctx: this.ctx, gain: this.sfxGain, volume: this.sfxVolume };
  }

  public duckForVoiceOver(durationSec = 1.0): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(
        this.ambienceVolume * 0.08,
        now,
        0.04
      );
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        this.ambienceVolume * 0.07,
        now,
        0.04
      );
    }
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
    }
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (this.ambienceGain) {
        this.ambienceGain.gain.setTargetAtTime(
          this.ambienceVolume * 0.25,
          t,
          0.16
        );
      }
      if (this.musicGain) {
        this.musicGain.gain.setTargetAtTime(
          this.ambienceVolume * 0.22,
          t,
          0.16
        );
      }
    }, Math.round(durationSec * 1000));
  }

  public startStationAmbience(): void {
    this.unlock();
    if (!this.ctx || !this.ambienceGain) return;

    if (!this.ambienceRunning) {
      this.ambienceRunning = true;

      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
        data[i] *= 2.4;
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      source.connect(filter);
      filter.connect(this.ambienceGain);
      source.start();
      this.ambienceSource = source;

      this.scheduleNextAnnouncement();
    }

    this.startMusic();
  }

  private startMusic(): void {
    if (this.musicRunning || !this.ctx || !this.musicGain) return;
    this.musicRunning = true;
    this.musicStep = 0;

    const scheduleStep = () => {
      if (!this.musicRunning || !this.ctx || !this.musicGain) return;

      // Tempo accelerates smoothly from 124 BPM to 180 BPM as countdown runs down
      const bpm = 124 + this.urgency * 56;
      const stepMs = (60 / bpm / 2) * 1000; // 8th-note grid

      if (this.ambienceVolume > 0.01) {
        this.playMusicBeat(this.musicStep);
      }
      this.musicStep = (this.musicStep + 1) % 16;

      this.musicTimer = window.setTimeout(scheduleStep, stepMs);
    };

    scheduleStep();
  }

  private playMusicBeat(step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    // Key shifts up +2 semitones during intense final sprint
    const pitchShift = this.urgency > 0.65 ? Math.pow(2, 2 / 12) : 1;

    // Driving arcade bassline (C minor / Tokyo rush groove)
    const bassPattern = [
      130.81, 0, 130.81, 155.56,
      174.61, 0, 196.0, 155.56,
      116.54, 0, 116.54, 130.81,
      146.83, 155.56, 196.0, 174.61,
    ];
    const bassFreq = bassPattern[step];
    if (bassFreq > 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 580 + this.urgency * 340;
      osc.frequency.setValueAtTime(bassFreq * pitchShift, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    // Punchy kick on 0, 4, 8, 12 + snare/hat ticks
    if (step % 4 === 0) {
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(125, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.08);
      kGain.gain.setValueAtTime(0.32, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      kick.connect(kGain);
      kGain.connect(this.musicGain);
      kick.start(now);
      kick.stop(now + 0.11);
    } else if (step % 2 === 1) {
      const hat = this.ctx.createOscillator();
      const hGain = this.ctx.createGain();
      hat.type = 'square';
      hat.frequency.setValueAtTime(3200 + (step % 4) * 500, now);
      hGain.gain.setValueAtTime(0.025 + this.urgency * 0.025, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      hat.connect(hGain);
      hGain.connect(this.musicGain);
      hat.start(now);
      hat.stop(now + 0.035);
    }

    // Urgent staccato synth lead
    const leadPattern = [
      523.25, 0, 622.25, 0,
      783.99, 622.25, 587.33, 0,
      466.16, 0, 523.25, 587.33,
      622.25, 0, 783.99, 932.33,
    ];
    const leadFreq = leadPattern[step];
    if (leadFreq > 0 && (step % 2 === 0 || this.urgency > 0.35)) {
      const lead = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(leadFreq * pitchShift, now);
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.11 + this.urgency * 0.06, now + 0.01);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      lead.connect(lGain);
      lGain.connect(this.musicGain);
      lead.start(now);
      lead.stop(now + 0.13);
    }
  }

  private scheduleNextAnnouncement(): void {
    if (this.announcementTimer !== null) {
      window.clearTimeout(this.announcementTimer);
    }
    if (!this.ambienceRunning) return;
    const baseDelay = this.urgency > 0.6 ? 7000 : 12000;
    this.announcementTimer = window.setTimeout(() => {
      if (this.ambienceRunning) {
        this.playStationArrivalJingle();
        this.scheduleNextAnnouncement();
      }
    }, baseDelay + Math.random() * 4500);
  }

  public stopStationAmbience(): void {
    this.ambienceRunning = false;
    this.musicRunning = false;
    if (this.announcementTimer !== null) {
      window.clearTimeout(this.announcementTimer);
      this.announcementTimer = null;
    }
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ambienceSource) {
      try {
        this.ambienceSource.stop();
        this.ambienceSource.disconnect();
      } catch {
        // ignore already stopped
      }
      this.ambienceSource = null;
    }
  }

  public playStationArrivalJingle(): void {
    if (!this.ctx || !this.ambienceGain || this.ambienceVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Classic upbeat Tokyo JR platform departure melody motif
    const notes =
      this.urgency > 0.65
        ? [880, 1046.5, 1318.51, 1567.98, 1318.51, 1046.5]
        : [659.25, 830.61, 987.77, 1318.51, 987.77, 830.61];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.ambienceGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain);
      gain.connect(this.ambienceGain);
      osc.start(t);
      osc.stop(t + 0.32);
    });

    // Synthesized Japanese station PA cadence ("Mamonaku 14-bansen kara hassha shimasu!")
    const paStart = now + 0.95;
    [330, 390, 350, 310, 370].forEach((freq, idx) => {
      if (!this.ctx || !this.ambienceGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, paStart + idx * 0.15);
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 3.5;
      gain.gain.setValueAtTime(0.001, paStart + idx * 0.15);
      gain.gain.linearRampToValueAtTime(0.07, paStart + idx * 0.15 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, paStart + idx * 0.15 + 0.14);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ambienceGain);
      osc.start(paStart + idx * 0.15);
      osc.stop(paStart + idx * 0.15 + 0.16);
    });
  }

  public playTicketGateBeep(): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastGateBeepAt < 600) return;
    this.lastGateBeepAt = nowMs;

    const now = this.ctx.currentTime;
    [0, 0.085].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2150, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.11, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const nowMs = performance.now();
    const minInterval = sprinting ? 190 : 280;
    if (nowMs - this.lastFootstepAt < minInterval) return;
    this.lastFootstepAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprinting ? 140 : 110, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.04);
    gain.gain.setValueAtTime(sprinting ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playLaneSwitch(): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playJump(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSlide(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.22);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playDashWhoosh(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playCartoonBump(combo: number, isPerfect: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(210, now);
    thump.frequency.exponentialRampToValueAtTime(55, now + 0.14);
    thumpGain.gain.setValueAtTime(0.45, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thump.connect(thumpGain);
    thumpGain.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.17);

    const boing = this.ctx.createOscillator();
    const boingGain = this.ctx.createGain();
    boing.type = 'triangle';
    boing.frequency.setValueAtTime(320, now + 0.02);
    boing.frequency.exponentialRampToValueAtTime(640, now + 0.12);
    boing.frequency.exponentialRampToValueAtTime(420, now + 0.24);
    boingGain.gain.setValueAtTime(0.24, now + 0.02);
    boingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    boing.connect(boingGain);
    boingGain.connect(this.sfxGain);
    boing.start(now + 0.02);
    boing.stop(now + 0.27);

    const voice = this.ctx.createOscillator();
    const voiceGain = this.ctx.createGain();
    voice.type = 'sawtooth';
    const vFilter = this.ctx.createBiquadFilter();
    vFilter.type = 'bandpass';
    vFilter.frequency.value = 950;
    vFilter.Q.value = 2.5;
    voice.frequency.setValueAtTime(290 + Math.random() * 90, now + 0.04);
    voice.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    voiceGain.gain.setValueAtTime(0.001, now + 0.04);
    voiceGain.gain.linearRampToValueAtTime(0.15, now + 0.07);
    voiceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    voice.connect(vFilter);
    vFilter.connect(voiceGain);
    voiceGain.connect(this.sfxGain);
    voice.start(now + 0.04);
    voice.stop(now + 0.26);

    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const baseFreq = scale[Math.min(Math.max(0, combo - 1), scale.length - 1)] || 523.25;
    const notes = isPerfect ? [baseFreq, baseFreq * 1.25, baseFreq * 1.5] : [baseFreq, baseFreq * 1.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const t = now + 0.07 + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playSumoSmash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Deep Taiko Drum boom + shockwave sweep
    const taiko = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    taiko.type = 'sine';
    taiko.frequency.setValueAtTime(145, now);
    taiko.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    tGain.gain.setValueAtTime(0.6, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    taiko.connect(tGain);
    tGain.connect(this.sfxGain);
    taiko.start(now);
    taiko.stop(now + 0.48);

    // Metallic gong shimmer
    [220, 330, 554.37, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const gong = this.ctx.createOscillator();
      const gGain = this.ctx.createGain();
      gong.type = i % 2 === 0 ? 'triangle' : 'square';
      gong.frequency.setValueAtTime(freq, now + 0.02);
      gGain.gain.setValueAtTime(0.11, now + 0.02);
      gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      gong.connect(gGain);
      gGain.connect(this.sfxGain);
      gong.start(now + 0.02);
      gong.stop(now + 0.57);
    });
  }

  public playExtraLife(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Classic bright arcade 1-UP arpeggio (E5-G5-E6-C6-D6-G6)
    const notes = [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playRamenSplash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Ceramic bowl clink + liquid splash sweep
    [1380, 1740].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const clink = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      clink.type = 'sine';
      clink.frequency.setValueAtTime(freq, now + i * 0.045);
      cGain.gain.setValueAtTime(0.15, now + i * 0.045);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.14);
      clink.connect(cGain);
      cGain.connect(this.sfxGain);
      clink.start(now + i * 0.045);
      clink.stop(now + i * 0.045 + 0.15);
    });
    const splash = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    splash.type = 'sawtooth';
    splash.frequency.setValueAtTime(620, now + 0.02);
    splash.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    sGain.gain.setValueAtTime(0.12, now + 0.02);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    splash.connect(sGain);
    sGain.connect(this.sfxGain);
    splash.start(now + 0.02);
    splash.stop(now + 0.25);
  }

  public playDeliveryCrash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    [155, 115, 88].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const box = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      box.type = 'square';
      const t = now + i * 0.055;
      box.frequency.setValueAtTime(freq, t);
      box.frequency.exponentialRampToValueAtTime(52, t + 0.12);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      box.connect(gain);
      gain.connect(this.sfxGain);
      box.start(t);
      box.stop(t + 0.14);
    });
  }

  public playComboMilestone(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    arp.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.17, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  public playSecurityWhistle(): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWhistleAt < 2500) return;
    this.lastWhistleAt = nowMs;

    const now = this.ctx.currentTime;
    const whistle = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(2750, now);
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(140, now);
    lfo.connect(lfoGain);
    lfoGain.connect(whistle.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    whistle.connect(gain);
    gain.connect(this.sfxGain);
    lfo.start(now);
    whistle.start(now);
    lfo.stop(now + 0.29);
    whistle.stop(now + 0.29);
  }

  public playDodgeBonus(): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  public playObstacleStumble(): void {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(85, now + 0.22);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playPoliceWhistleGameOver(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    const whistle = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const wGain = this.ctx.createGain();

    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(2850, now);
    lfo.frequency.setValueAtTime(36, now);
    lfoGain.gain.setValueAtTime(160, now);
    lfo.connect(lfoGain);
    lfoGain.connect(whistle.frequency);

    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.24, now + 0.03);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    whistle.connect(wGain);
    wGain.connect(this.sfxGain);
    lfo.start(now);
    whistle.start(now);
    lfo.stop(now + 0.56);
    whistle.stop(now + 0.56);

    const sadNotes = [392.0, 369.99, 349.23, 311.13];
    sadNotes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + 0.38 + idx * 0.24;
      osc.frequency.setValueAtTime(freq, t);
      if (idx === sadNotes.length - 1) {
        osc.frequency.linearRampToValueAtTime(freq * 0.86, t + 0.45);
      }
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (idx === 3 ? 0.52 : 0.22));
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.54);
    });
  }

  public playTrainHornVictory(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Two-tone Shinkansen horn chord
    [311.13, 392.0].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.67);
    });

    // Triumphant arcade victory fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + 0.35 + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (idx === 4 ? 0.65 : 0.18));
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  public playTrainMissedSad(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Door closing buzzer chime
    [880, 698.46].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const t = now + idx * 0.15;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });

    // Sad wah-wah-wah-waaaah trombone
    const sad = [392.0, 369.99, 349.23, 329.63];
    sad.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + 0.38 + idx * 0.25;
      osc.frequency.setValueAtTime(freq, t);
      if (idx === 3) {
        osc.frequency.linearRampToValueAtTime(freq * 0.82, t + 0.55);
      }
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (idx === 3 ? 0.6 : 0.22));
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.62);
    });
  }

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }
}

export const soundEngine = new SoundEngine();
