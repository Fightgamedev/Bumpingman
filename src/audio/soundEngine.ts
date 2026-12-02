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
    // Heavy metal cart + cardboard crash crunch
    this.playImpactNoise(0.24, 950, 0.28);
    [155, 115, 78].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const box = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      box.type = 'square';
      const t = now + i * 0.045;
      box.frequency.setValueAtTime(freq, t);
      box.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      box.connect(gain);
      gain.connect(this.sfxGain);
      box.start(t);
      box.stop(t + 0.17);
    });
  }

  private playImpactNoise(duration: number, cutoffHz: number, level: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  public playFeverBlast(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    this.playImpactNoise(0.32, 2200, 0.25);

    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(180, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.42);
    bGain.gain.setValueAtTime(0.58, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    boom.connect(bGain);
    bGain.connect(this.sfxGain);
    boom.start(now);
    boom.stop(now + 0.46);

    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
      const t = now + i * 0.04;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playShieldBreak(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    [1318.5, 987.77, 783.99, 1567.98].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.035;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.14);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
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
    this.playImpactNoise(0.2, 820, 0.26);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.24);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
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

  public playKatanaSlash(combo = 1): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Sharp steel slice noise transient
    this.playImpactNoise(0.14, 2400, 0.24);

    // Metallic katana ring harmonic
    const blade = this.ctx.createOscillator();
    const bladeGain = this.ctx.createGain();
    blade.type = 'triangle';
    const baseFreq = Math.min(2600, 1480 + combo * 55);
    blade.frequency.setValueAtTime(baseFreq, now);
    blade.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, now + 0.07);
    blade.frequency.exponentialRampToValueAtTime(baseFreq * 0.85, now + 0.22);
    bladeGain.gain.setValueAtTime(0.001, now);
    bladeGain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    bladeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    blade.connect(bladeGain);
    bladeGain.connect(this.sfxGain);
    blade.start(now);
    blade.stop(now + 0.25);

    // Deep impact thud for split
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, now + 0.02);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    thudGain.gain.setValueAtTime(0.28, now + 0.02);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now + 0.02);
    thud.stop(now + 0.18);
  }

  public playSamuraiShingClash(combo = 1, isHeavy = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const pitchBoost = Math.min(1.26, 1 + Math.max(0, combo - 1) * 0.025);

    // 1) Crisp "shhh-" steel scrape noise transient through sweeping highpass filter
    const noiseDur = isHeavy ? 0.17 : 0.13;
    const noiseLen = Math.max(1, Math.floor(this.ctx.sampleRate * noiseDur));
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const noiseData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      noiseData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / noiseLen, 1.4);
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const hpFilter = this.ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.Q.value = 2.4;
    hpFilter.frequency.setValueAtTime(3200, now);
    hpFilter.frequency.exponentialRampToValueAtTime(7400, now + 0.09);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(isHeavy ? 0.3 : 0.23, now + 0.006);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + noiseDur);
    noiseSrc.connect(hpFilter);
    hpFilter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noiseSrc.start(now);
    noiseSrc.stop(now + noiseDur + 0.01);

    // 2) Sharp metallic clash bite via bandpass-filtered sawtooth
    const bite = this.ctx.createOscillator();
    const biteFilter = this.ctx.createBiquadFilter();
    const biteGain = this.ctx.createGain();
    bite.type = 'sawtooth';
    bite.frequency.setValueAtTime(1960 * pitchBoost, now);
    bite.frequency.exponentialRampToValueAtTime(1420 * pitchBoost, now + 0.075);
    biteFilter.type = 'bandpass';
    biteFilter.frequency.setValueAtTime(2250 * pitchBoost, now);
    biteFilter.Q.value = 5.2;
    biteGain.gain.setValueAtTime(0.001, now);
    biteGain.gain.linearRampToValueAtTime(isHeavy ? 0.24 : 0.19, now + 0.005);
    biteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    bite.connect(biteFilter);
    biteFilter.connect(biteGain);
    biteGain.connect(this.sfxGain);
    bite.start(now);
    bite.stop(now + 0.12);

    // 3) Layered inharmonic steel partials for unmistakable "SHING!" ring
    const ringDur = isHeavy ? 0.42 : 0.34;
    const partials: Array<{ freq: number; amp: number; type: OscillatorType }> = [
      { freq: 2420, amp: 0.14, type: 'triangle' },
      { freq: 2444, amp: 0.12, type: 'sine' },
      { freq: 3690, amp: 0.11, type: 'sine' },
      { freq: 4930, amp: 0.085, type: 'sine' },
      { freq: 6260, amp: 0.06, type: 'sine' },
    ];
    partials.forEach((p) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const f = p.freq * pitchBoost;
      osc.type = p.type;
      osc.frequency.setValueAtTime(f * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, now + 0.024);
      osc.frequency.exponentialRampToValueAtTime(f * 0.985, now + ringDur);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(p.amp * (isHeavy ? 1.15 : 1), now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + ringDur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + ringDur + 0.02);
    });

    // 4) Grounded impact thump so physical collisions feel weighty
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(isHeavy ? 155 : 138, now + 0.01);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    thudGain.gain.setValueAtTime(isHeavy ? 0.32 : 0.24, now + 0.01);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now + 0.01);
    thud.stop(now + 0.18);
  }

  public playShurikenThrow(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Crisp "shhh-zing!" spinning star whip
    this.playImpactNoise(0.11, 4200, 0.15);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.13);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPoliceGunshot(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Comical arcade Koban blaster pew-pop!
    this.playImpactNoise(0.09, 2600, 0.2);
    const pew = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    pew.type = 'sawtooth';
    pew.frequency.setValueAtTime(980, now);
    pew.frequency.exponentialRampToValueAtTime(190, now + 0.14);
    gain.gain.setValueAtTime(0.19, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    pew.connect(gain);
    gain.connect(this.sfxGain);
    pew.start(now);
    pew.stop(now + 0.16);
  }

  public playKatanaDeflect(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Bright metallic anime parry KANG!
    [1980, 2960, 3950].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.24);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16 / (i + 1), now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  public playKawaiiBump(combo = 1): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const notes = [880, 1174.66, 1567.98];
    const pitchBoost = Math.min(1.4, 1 + combo * 0.03);
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.032;
      osc.frequency.setValueAtTime(f * pitchBoost, t);
      osc.frequency.exponentialRampToValueAtTime(f * pitchBoost * 1.15, t + 0.09);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  public playSakePickup(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Crisp glass bottle clink + bubbly gulp arpeggio
    [783.99, 1046.5, 1318.51].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.09);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playDrunkSpin(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(520, now + 0.28);
    osc.frequency.linearRampToValueAtTime(280, now + 0.56);
    lfo.frequency.setValueAtTime(14, now);
    lfoGain.gain.setValueAtTime(75, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.6);
    osc.stop(now + 0.6);
  }

  public playTrainStrikeCrash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Blaring two-tone midnight express warning horn + heavy metal impact
    [261.63, 329.63].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.92, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.19, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.64);
    });
    this.playImpactNoise(0.36, 520, 0.35);
    const thud = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now + 0.14);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    tGain.gain.setValueAtTime(0.36, now + 0.14);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    thud.connect(tGain);
    tGain.connect(this.sfxGain);
    thud.start(now + 0.14);
    thud.stop(now + 0.5);
  }

  public playDrunkVomit(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Comedic bubbly gurgle & retch downward sweep
    const gurgle = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    gurgle.type = 'sawtooth';
    gurgle.frequency.setValueAtTime(240, now);
    gurgle.frequency.linearRampToValueAtTime(115, now + 0.45);
    gurgle.frequency.linearRampToValueAtTime(165, now + 0.65);
    gurgle.frequency.exponentialRampToValueAtTime(72, now + 0.92);

    lfo.frequency.setValueAtTime(22, now);
    lfoGain.gain.setValueAtTime(55, now);
    lfo.connect(lfoGain);
    lfoGain.connect(gurgle.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.value = 3.0;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.05);
    gain.gain.setValueAtTime(0.22, now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.94);

    gurgle.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    lfo.start(now);
    gurgle.start(now);
    lfo.stop(now + 0.96);
    gurgle.stop(now + 0.96);

    // Wet splat noise burst
    this.playImpactNoise(0.35, 1100, 0.22);
  }

  public playSlapstickFall(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Cartoon slide-whistle tumble + comical boing
    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(980, now);
    whistle.frequency.exponentialRampToValueAtTime(240, now + 0.36);
    whistle.frequency.exponentialRampToValueAtTime(620, now + 0.46);
    whistle.frequency.exponentialRampToValueAtTime(140, now + 0.62);
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.22, now + 0.03);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
    whistle.connect(wGain);
    wGain.connect(this.sfxGain);
    whistle.start(now);
    whistle.stop(now + 0.66);
  }

  public playGearBreak(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Heavy plastic/pad armor crack + metallic helmet clank
    this.playImpactNoise(0.22, 1600, 0.34);
    [220, 330, 145].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 2 ? 'sine' : 'triangle';
      const t = now + idx * 0.035;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, t + 0.22);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playBeerPop(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Fizzy bottle cap pop + power-up brass chord
    this.playImpactNoise(0.08, 3200, 0.22);
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      const t = now + idx * 0.038;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playWeedInhale(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Soft airy puff + dreamy slow-mo downward shimmer
    this.playImpactNoise(0.32, 900, 0.16);
    [440, 329.63, 261.63].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, t + 0.34);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playCrossingBell(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Classic Japanese Fumikiri railway crossing "kan-kan" bell
    [0, 0.22].forEach((offset) => {
      [1396.91, 2093.0].forEach((freq) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + offset;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.21);
      });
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
