import { RADIO_STATIONS, RadioStationId } from '../types/game';
import {
  AUDIO_RESOURCE_MANIFEST,
  ResourceManifestItemResult,
} from '../game/resourceManifest';

export type PropAudioClipKind =
  | 'stone_crack'
  | 'glass_shatter'
  | 'metallic_bend'
  | 'gate_crush'
  | 'wood_splinter'
  | 'luggage_burst';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicBus: DynamicsCompressorNode | null = null;
  private voiceGain: GainNode | null = null;
  private voiceBus: DynamicsCompressorNode | null = null;
  private ambienceRunning = false;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private announcementTimer: number | null = null;
  private musicTimer: number | null = null;
  private musicRunning = false;
  private musicStep = 0;
  private nextMusicNoteTime = 0;
  private urgency = 0; // 0 (calm) -> 1 (frantic final sprint)
  private crowdDensityMultiplier = 1.0; // 1.0 (normal) -> 2.35 (rush surge)
  private crowdDensitySurge = 0; // 0 -> 1 normalized crowd intensity
  private radioStation: RadioStationId = 'city-pop';
  private currentMusicBpm = 128;
  private percNoiseBuffer: AudioBuffer | null = null;
  private silentAudioBuffer: AudioBuffer | null = null;
  private silentFallbackMode = false;
  private sfxVolume = 0.85;
  private ambienceVolume = 0.55;
  private voiceVolume = 1.0;
  private lastFootstepAt = 0;
  private lastGateBeepAt = 0;
  private lastWhistleAt = 0;
  private duckTimer: number | null = null;
  private gestureListenersBound = false;
  private listenerPos = { x: 0, y: 4.4, z: 7.2 };

  constructor() {
    this.bindGestureUnlock();
  }

  private bindGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureListenersBound) return;
    this.gestureListenersBound = true;
    const handleGesture = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });
  }

  public unlock(): void {
    if (typeof window === 'undefined' || this.silentFallbackMode) return;
    this.bindGestureUnlock();
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) {
          this.silentFallbackMode = true;
          return;
        }
        this.ctx = new AudioCtx();

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVolume;
        this.sfxGain.connect(this.ctx.destination);

        this.ambienceGain = this.ctx.createGain();
        this.ambienceGain.gain.value = this.ambienceVolume * 0.14;
        this.ambienceGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.ambienceVolume * 0.78;
        this.musicGain.connect(this.ctx.destination);

        this.musicBus = this.ctx.createDynamicsCompressor();
        this.musicBus.threshold.value = -14;
        this.musicBus.knee.value = 12;
        this.musicBus.ratio.value = 4;
        this.musicBus.attack.value = 0.004;
        this.musicBus.release.value = 0.14;
        this.musicBus.connect(this.musicGain);

        this.voiceGain = this.ctx.createGain();
        this.voiceGain.gain.value = this.voiceVolume * 1.4;
        this.voiceGain.connect(this.ctx.destination);

        this.voiceBus = this.ctx.createDynamicsCompressor();
        this.voiceBus.threshold.value = -18;
        this.voiceBus.knee.value = 10;
        this.voiceBus.ratio.value = 6;
        this.voiceBus.attack.value = 0.003;
        this.voiceBus.release.value = 0.1;
        this.voiceBus.connect(this.voiceGain);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      this.silentFallbackMode = true;
      this.ctx = null;
    }
  }

  public isSilentFallbackActive(): boolean {
    return this.silentFallbackMode;
  }

  public createSilentAudioBuffer(durationSec = 0.25): AudioBuffer | null {
    if (!this.ctx) return null;
    try {
      const sampleRate = this.ctx.sampleRate || 44100;
      const length = Math.max(1, Math.floor(sampleRate * Math.max(0.05, durationSec)));
      return this.ctx.createBuffer(1, length, sampleRate);
    } catch {
      return null;
    }
  }

  public async loadAudioBufferWithFallback(url: string): Promise<AudioBuffer | null> {
    if (this.silentFallbackMode || !this.ctx || !url) {
      return this.silentAudioBuffer ?? this.createSilentAudioBuffer(0.25);
    }
    try {
      const res = await fetch(url);
      if (!res.ok) {
        return this.silentAudioBuffer ?? this.createSilentAudioBuffer(0.25);
      }
      const arr = await res.arrayBuffer();
      return await this.ctx.decodeAudioData(arr);
    } catch {
      return this.silentAudioBuffer ?? this.createSilentAudioBuffer(0.25);
    }
  }

  public verifyAudioManifest(): ResourceManifestItemResult[] {
    const results: ResourceManifestItemResult[] = [];
    const hasAudioCtxApi =
      typeof window !== 'undefined' &&
      Boolean(
        window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
      );

    if (!hasAudioCtxApi) {
      this.silentFallbackMode = true;
      for (const entry of AUDIO_RESOURCE_MANIFEST) {
        results.push({
          id: `audio:${entry.id}`,
          category: 'audio',
          status: 'silent',
          detail: 'Web Audio API unavailable; silent track fallback enabled',
        });
      }
      return results;
    }

    // Attempt safe context init if not yet created; never throw if autoplay/browser blocks
    if (!this.ctx) {
      this.unlock();
    }

    if (this.silentFallbackMode || !this.ctx) {
      this.silentFallbackMode = true;
      for (const entry of AUDIO_RESOURCE_MANIFEST) {
        results.push({
          id: `audio:${entry.id}`,
          category: 'audio',
          status: 'silent',
          detail: 'AudioContext failed to initialize; using silent track fallback',
        });
      }
      return results;
    }

    // Pre-verify silent fallback buffer & percussion noise buffer
    this.silentAudioBuffer = this.createSilentAudioBuffer(0.25);
    const percOk = Boolean(this.getPercNoiseBuffer());
    const pannerOk = typeof this.ctx.createPanner === 'function';

    for (const entry of AUDIO_RESOURCE_MANIFEST) {
      if (entry.id === 'percussion_noise_buffer' && !percOk) {
        results.push({
          id: `audio:${entry.id}`,
          category: 'audio',
          status: 'silent',
          detail: 'Noise buffer allocation failed; substituted silent buffer',
        });
      } else if (entry.id === 'spatial_prop_destruction_3d' && !pannerOk) {
        results.push({
          id: `audio:${entry.id}`,
          category: 'audio',
          status: 'fallback',
          detail: 'HRTF PannerNode unavailable; using stereo panner fallback',
        });
      } else {
        results.push({
          id: `audio:${entry.id}`,
          category: 'audio',
          status: 'verified',
        });
      }
    }

    return results;
  }

  public updateAudioListener(
    pos: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
    up: { x: number; y: number; z: number } = { x: 0, y: 1, z: 0 }
  ): void {
    const px = Number.isFinite(pos.x) ? pos.x : 0;
    const py = Number.isFinite(pos.y) ? pos.y : 4.4;
    const pz = Number.isFinite(pos.z) ? pos.z : 7.2;
    this.listenerPos.x = px;
    this.listenerPos.y = py;
    this.listenerPos.z = pz;

    if (!this.ctx || this.silentFallbackMode) return;
    const fx = Number.isFinite(forward.x) ? forward.x : 0;
    const fy = Number.isFinite(forward.y) ? forward.y : 0;
    const fz = Number.isFinite(forward.z) ? forward.z : -1;
    const ux = Number.isFinite(up.x) ? up.x : 0;
    const uy = Number.isFinite(up.y) ? up.y : 1;
    const uz = Number.isFinite(up.z) ? up.z : 0;

    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    try {
      if (listener.positionX && listener.forwardX && listener.upX) {
        listener.positionX.setValueAtTime(px, now);
        listener.positionY.setValueAtTime(py, now);
        listener.positionZ.setValueAtTime(pz, now);
        listener.forwardX.setValueAtTime(fx, now);
        listener.forwardY.setValueAtTime(fy, now);
        listener.forwardZ.setValueAtTime(fz, now);
        listener.upX.setValueAtTime(ux, now);
        listener.upY.setValueAtTime(uy, now);
        listener.upZ.setValueAtTime(uz, now);
      } else if (
        typeof (listener as unknown as { setPosition?: (...args: number[]) => void })
          .setPosition === 'function'
      ) {
        (
          listener as unknown as {
            setPosition: (x: number, y: number, z: number) => void;
            setOrientation: (
              fx: number,
              fy: number,
              fz: number,
              ux: number,
              uy: number,
              uz: number
            ) => void;
          }
        ).setPosition(px, py, pz);
        (
          listener as unknown as {
            setOrientation: (
              fx: number,
              fy: number,
              fz: number,
              ux: number,
              uy: number,
              uz: number
            ) => void;
          }
        ).setOrientation(fx, fy, fz, ux, uy, uz);
      }
    } catch {
      // Ignore browser-specific AudioListener quirks gracefully
    }
  }

  private createSpatialTarget(
    pos: { x: number; y: number; z: number },
    durationSec = 0.75
  ): AudioNode | null {
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01 || this.silentFallbackMode) {
      return null;
    }
    const sx = Number.isFinite(pos.x) ? pos.x : this.listenerPos.x;
    const sy = Number.isFinite(pos.y) ? pos.y : this.listenerPos.y;
    const sz = Number.isFinite(pos.z) ? pos.z : this.listenerPos.z;
    const now = this.ctx.currentTime;
    const cleanupMs = Math.max(250, Math.ceil((durationSec + 0.2) * 1000));

    if (typeof this.ctx.createPanner === 'function') {
      try {
        const panner = this.ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 3.2;
        panner.maxDistance = 48;
        panner.rolloffFactor = 1.25;
        panner.coneInnerAngle = 360;
        panner.coneOuterAngle = 360;
        panner.coneOuterGain = 1;

        if (panner.positionX) {
          panner.positionX.setValueAtTime(sx, now);
          panner.positionY.setValueAtTime(sy, now);
          panner.positionZ.setValueAtTime(sz, now);
        } else if (
          typeof (panner as unknown as { setPosition?: (...args: number[]) => void })
            .setPosition === 'function'
        ) {
          (
            panner as unknown as {
              setPosition: (x: number, y: number, z: number) => void;
            }
          ).setPosition(sx, sy, sz);
        }

        panner.connect(this.sfxGain);
        window.setTimeout(() => {
          try {
            panner.disconnect();
          } catch {
            // ignore already disconnected
          }
        }, cleanupMs);
        return panner;
      } catch {
        // Fall through to stereo panner fallback
      }
    }

    if (typeof this.ctx.createStereoPanner === 'function') {
      try {
        const pan = this.ctx.createStereoPanner();
        const dx = sx - this.listenerPos.x;
        const dist = Math.hypot(
          dx,
          sy - this.listenerPos.y,
          sz - this.listenerPos.z
        );
        pan.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, dx / 7.5)), now);
        const atten = this.ctx.createGain();
        const gainVal = 3.2 / Math.max(3.2, dist);
        atten.gain.setValueAtTime(Math.max(0.18, Math.min(1.0, gainVal)), now);
        atten.connect(pan);
        pan.connect(this.sfxGain);
        window.setTimeout(() => {
          try {
            atten.disconnect();
            pan.disconnect();
          } catch {
            // ignore
          }
        }, cleanupMs);
        return atten;
      } catch {
        return this.sfxGain;
      }
    }

    return this.sfxGain;
  }

  public setVolumes(sfx: number, ambience: number, voice?: number): void {
    const safeSfx = Number.isFinite(sfx) ? Math.max(0, Math.min(1, sfx)) : 0.85;
    const safeAmbience = Number.isFinite(ambience)
      ? Math.max(0, Math.min(1, ambience))
      : 0.55;
    const safeVoice =
      voice !== undefined && Number.isFinite(voice)
        ? Math.max(0, Math.min(1, voice))
        : this.voiceVolume;
    this.sfxVolume = safeSfx;
    this.ambienceVolume = safeAmbience;
    this.voiceVolume = safeVoice;
    if (this.sfxGain && this.ctx && this.duckTimer === null) {
      this.sfxGain.gain.setTargetAtTime(safeSfx, this.ctx.currentTime, 0.05);
    }
    if (this.ambienceGain && this.ctx && this.duckTimer === null) {
      this.ambienceGain.gain.setTargetAtTime(
        safeAmbience * 0.14,
        this.ctx.currentTime,
        0.08
      );
    }
    if (this.musicGain && this.ctx && this.duckTimer === null) {
      this.musicGain.gain.setTargetAtTime(
        safeAmbience * 0.72,
        this.ctx.currentTime,
        0.08
      );
    }
    if (this.voiceGain && this.ctx) {
      this.voiceGain.gain.setTargetAtTime(
        safeVoice * 1.4,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setUrgency(ratio: number): void {
    if (!Number.isFinite(ratio)) return;
    this.urgency = Math.max(0, Math.min(1, ratio));
  }

  public setCrowdDensity(densityMultiplier: number, surgeRatio?: number): void {
    const safeMult = Number.isFinite(densityMultiplier) ? densityMultiplier : 1.0;
    const clampedMult = Math.max(1.0, Math.min(2.35, safeMult));
    const rawSurge =
      surgeRatio !== undefined && Number.isFinite(surgeRatio)
        ? surgeRatio
        : (clampedMult - 1.0) / 1.35;
    const normalized = Math.max(0, Math.min(1, rawSurge));
    this.crowdDensityMultiplier = clampedMult;
    this.crowdDensitySurge = normalized;
  }

  public getRadioStation(): RadioStationId {
    return this.radioStation;
  }

  public isRadioOnAir(): boolean {
    return this.musicRunning && this.ambienceVolume > 0.01;
  }

  public getCurrentMusicBpm(): number {
    return Math.round(this.currentMusicBpm);
  }

  public setRadioStation(
    station: RadioStationId,
    playSwitchFx = true
  ): void {
    if (this.radioStation === station) return;
    this.radioStation = station;
    this.musicStep = 0;
    this.currentMusicBpm = this.computeTargetBpm();
    if (this.ctx) {
      this.nextMusicNoteTime = this.ctx.currentTime + 0.035;
    }
    if (playSwitchFx) {
      this.playRadioTunerStaticFx();
    }
  }

  public cycleRadioStation(): RadioStationId {
    const idx = RADIO_STATIONS.findIndex((s) => s.id === this.radioStation);
    const next = RADIO_STATIONS[(idx + 1) % RADIO_STATIONS.length];
    this.setRadioStation(next.id, true);
    return next.id;
  }

  private playRadioTunerStaticFx(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Tactile FM dial click
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1450, now);
    clickOsc.frequency.exponentialRampToValueAtTime(340, now + 0.024);
    clickGain.gain.setValueAtTime(0.24, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    clickOsc.connect(clickGain);
    clickGain.connect(this.sfxGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.03);

    // Quick FM frequency sweep static burst
    const noiseBuf = this.getPercNoiseBuffer();
    if (noiseBuf) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, now);
      bp.frequency.exponentialRampToValueAtTime(3600, now + 0.08);
      bp.Q.setValueAtTime(2.4, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.18, now + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.1);
    }
  }

  private computeTargetBpm(): number {
    const excess = Math.max(0, this.crowdDensityMultiplier - 1.0);
    if (this.radioStation === 'lofi-station') {
      return Math.min(116, 86 + this.urgency * 14 + excess * 12);
    }
    if (this.radioStation === 'city-pop') {
      return Math.min(168, 128 + this.urgency * 20 + excess * 18);
    }
    return Math.min(212, 134 + this.urgency * 42 + excess * 32);
  }

  private getPercNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.percNoiseBuffer) return this.percNoiseBuffer;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * 0.3));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.percNoiseBuffer = buffer;
    return buffer;
  }

  public getVoiceAudioTarget(): {
    ctx: AudioContext;
    gain: AudioNode;
    volume: number;
  } | null {
    this.unlock();
    if (!this.ctx) return null;
    const targetNode = this.voiceBus ?? this.voiceGain ?? this.sfxGain;
    if (!targetNode) return null;
    return { ctx: this.ctx, gain: targetNode, volume: this.voiceVolume };
  }

  public duckForVoiceOver(durationSec = 1.0, isHero = true): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(
        this.ambienceVolume * (isHero ? 0.04 : 0.08),
        now,
        0.03
      );
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        this.ambienceVolume * (isHero ? 0.18 : 0.36),
        now,
        0.04
      );
    }
    if (this.sfxGain && isHero) {
      this.sfxGain.gain.setTargetAtTime(
        this.sfxVolume * 0.76,
        now,
        0.03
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
          this.ambienceVolume * 0.14,
          t,
          0.16
        );
      }
      if (this.musicGain) {
        this.musicGain.gain.setTargetAtTime(
          this.ambienceVolume * 0.72,
          t,
          0.18
        );
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(this.sfxVolume, t, 0.12);
      }
    }, Math.round(Math.max(0.45, durationSec) * 1000));
  }

  public startStationAmbience(): void {
    this.unlock();
    if (this.silentFallbackMode || !this.ctx || !this.ambienceGain) return;

    try {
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
          data[i] *= 1.8;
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
    } catch {
      // Fall back to silent track cleanly rather than throwing
      this.ambienceRunning = false;
      this.musicRunning = false;
    }
  }

  private getMusicTarget(): AudioNode | null {
    return this.musicBus ?? this.musicGain;
  }

  private startMusic(): void {
    if (this.silentFallbackMode || this.musicRunning || !this.ctx || !this.musicGain) {
      return;
    }
    this.musicRunning = true;
    this.musicStep = 0;
    this.nextMusicNoteTime = this.ctx.currentTime + 0.04;

    const lookaheadSec = 0.11;
    const schedulerTick = () => {
      if (!this.musicRunning || this.silentFallbackMode || !this.ctx || !this.musicGain) {
        return;
      }

      try {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
          this.nextMusicNoteTime = this.ctx.currentTime + 0.04;
          return;
        }

        if (this.nextMusicNoteTime < this.ctx.currentTime - 0.25) {
          this.nextMusicNoteTime = this.ctx.currentTime + 0.02;
        }

        while (this.nextMusicNoteTime < this.ctx.currentTime + lookaheadSec) {
          const bpm = this.computeTargetBpm();
          this.currentMusicBpm = bpm;
          const stepSec = 60 / bpm / 2; // 8th-note grid

          if (this.ambienceVolume > 0.01) {
            this.playMusicBeat(this.musicStep, this.nextMusicNoteTime, stepSec);
          }

          this.nextMusicNoteTime += stepSec;
          this.musicStep = (this.musicStep + 1) % 32;
        }
      } catch {
        // Degrade safely to silent playback if Web Audio fails mid-step
        this.nextMusicNoteTime = this.ctx.currentTime + 0.06;
      }
    };

    schedulerTick();
    this.musicTimer = window.setInterval(schedulerTick, 25);
  }

  // Tsugaru Shamisen plucked lead (sharp bachi pick click + resonant string twang)
  private triggerShamisen(
    time: number,
    freq: number,
    durationSec: number,
    level: number
  ): void {
    const target = this.getMusicTarget();
    if (
      !this.ctx ||
      !target ||
      !Number.isFinite(time) ||
      !Number.isFinite(freq) ||
      freq <= 0 ||
      !Number.isFinite(durationSec) ||
      durationSec <= 0 ||
      !Number.isFinite(level) ||
      level <= 0
    ) {
      return;
    }

    const oscMain = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(freq, time);
    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(freq * 2.004, time);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.2, time);
    filter.frequency.setValueAtTime(Math.min(5200, freq * 7.5), time);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(480, freq * 1.35),
      time + durationSec
    );

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    oscMain.connect(filter);
    oscHarm.connect(filter);
    filter.connect(gain);
    gain.connect(target);

    oscMain.start(time);
    oscHarm.start(time);
    oscMain.stop(time + durationSec + 0.02);
    oscHarm.stop(time + durationSec + 0.02);

    // Bachi wooden plectrum snap transient
    const noiseBuf = this.getPercNoiseBuffer();
    if (noiseBuf) {
      const pick = this.ctx.createBufferSource();
      pick.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2450, time);
      bp.Q.setValueAtTime(2.2, time);
      const pGain = this.ctx.createGain();
      pGain.gain.setValueAtTime(level * 0.45, time);
      pGain.gain.exponentialRampToValueAtTime(0.001, time + 0.014);
      pick.connect(bp);
      bp.connect(pGain);
      pGain.connect(target);
      pick.start(time);
      pick.stop(time + 0.018);
    }
  }

  // Koto shimmering harp-like Japanese pluck
  private triggerKotoPluck(time: number, freq: number, level: number): void {
    const target = this.getMusicTarget();
    if (
      !this.ctx ||
      !target ||
      !Number.isFinite(time) ||
      !Number.isFinite(freq) ||
      freq <= 0 ||
      !Number.isFinite(level) ||
      level <= 0
    ) {
      return;
    }

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(target);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.24);
    osc2.stop(time + 0.24);
  }

  // Shinobue Japanese bamboo flute breathy phrase accent
  private triggerShinobue(
    time: number,
    freq: number,
    durationSec: number,
    level: number
  ): void {
    const target = this.getMusicTarget();
    if (
      !this.ctx ||
      !target ||
      !Number.isFinite(time) ||
      !Number.isFinite(freq) ||
      freq <= 0 ||
      !Number.isFinite(durationSec) ||
      durationSec <= 0 ||
      !Number.isFinite(level) ||
      level <= 0
    ) {
      return;
    }

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.96, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.04);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.5, time);
    lfoGain.gain.setValueAtTime(freq * 0.014, time);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    osc.connect(gain);
    gain.connect(target);

    osc.start(time);
    lfo.start(time);
    osc.stop(time + durationSec + 0.02);
    lfo.stop(time + durationSec + 0.02);
  }

  // O-Daiko big Japanese festival drum (warm chest boom + skin slap)
  private triggerOdaiko(time: number, level: number, startHz = 142): void {
    const target = this.getMusicTarget();
    if (
      !this.ctx ||
      !target ||
      !Number.isFinite(time) ||
      !Number.isFinite(level) ||
      level <= 0 ||
      !Number.isFinite(startHz) ||
      startHz <= 0
    ) {
      return;
    }

    const osc = this.ctx.createOscillator();
    const kGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.13);
    kGain.gain.setValueAtTime(0.001, time);
    kGain.gain.linearRampToValueAtTime(level, time + 0.004);
    kGain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
    osc.connect(kGain);
    kGain.connect(target);
    osc.start(time);
    osc.stop(time + 0.21);

    const noiseBuf = this.getPercNoiseBuffer();
    if (noiseBuf) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(290, time);
      lp.Q.setValueAtTime(1.1, time);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(level * 0.38, time);
      sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
      slap.connect(lp);
      lp.connect(sGain);
      sGain.connect(target);
      slap.start(time);
      slap.stop(time + 0.06);
    }
  }

  // Shime-Daiko tight high-tension snare drum
  private triggerShimeDaiko(time: number, intensity: number): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;
    const noiseBuf = this.getPercNoiseBuffer();
    if (noiseBuf) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, time);
      bp.Q.setValueAtTime(1.5, time);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, time);
      nGain.gain.linearRampToValueAtTime(0.22 * intensity, time + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(target);
      noise.start(time);
      noise.stop(time + 0.095);
    }

    const body = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(265, time);
    body.frequency.exponentialRampToValueAtTime(132, time + 0.055);
    bGain.gain.setValueAtTime(0.18 * intensity, time);
    bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
    body.connect(bGain);
    bGain.connect(target);
    body.start(time);
    body.stop(time + 0.07);
  }

  // Hyoshigi iconic Japanese wooden clappers ("kat-kat!")
  private triggerHyoshigi(time: number, level: number): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'square';
    osc1.frequency.setValueAtTime(1920, time);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(2680, time);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, time);
    bp.Q.setValueAtTime(4.2, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.038);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(gain);
    gain.connect(target);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.042);
    osc2.stop(time + 0.042);
  }

  private triggerShakerTick(time: number, gainLevel: number): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;
    const noiseBuf = this.getPercNoiseBuffer();
    if (!noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5600, time);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, time);
    sGain.gain.linearRampToValueAtTime(gainLevel, time + 0.003);
    sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.032);
    src.connect(hp);
    hp.connect(sGain);
    sGain.connect(target);
    src.start(time);
    src.stop(time + 0.036);
  }

  // Atarigane / Kane Japanese matsuri festival bronze bell chime
  private triggerKaneBell(time: number, level: number): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;
    const partials = [1180, 1790, 2940];
    partials.forEach((hz, idx) => {
      if (!this.ctx || !target) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(hz, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(level / (idx + 1.1), time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
      osc.connect(gain);
      gain.connect(target);
      osc.start(time);
      osc.stop(time + 0.18);
    });
  }

  // Warm Lo-Fi Electric Piano chord pad for Station 1 (Eki Lo-Fi)
  private triggerLofiChord(
    time: number,
    freqs: number[],
    durationSec: number,
    level: number
  ): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1450, time);
    lp.frequency.exponentialRampToValueAtTime(760, time + durationSec);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    lp.connect(g);
    g.connect(target);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      // Slight lo-fi tape wow detune
      osc.frequency.setValueAtTime(f * 0.998, time);
      osc.frequency.linearRampToValueAtTime(f * 1.002, time + durationSec * 0.6);
      osc.connect(lp);
      osc.start(time);
      osc.stop(time + durationSec + 0.02);
    }
  }

  // Bright 1980s FM/Poly-Synth brass chord stab for Station 2 (City Pop)
  private triggerCityPopChord(
    time: number,
    freqs: number[],
    durationSec: number,
    level: number
  ): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.2, time);
    filter.frequency.setValueAtTime(4200, time);
    filter.frequency.exponentialRampToValueAtTime(1250, time + durationSec);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.007);
    g.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    filter.connect(g);
    g.connect(target);

    for (const f of freqs) {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(f, time);
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(f * 1.004, time);
      o1.connect(filter);
      o2.connect(filter);
      o1.start(time);
      o2.start(time);
      o1.stop(time + durationSec + 0.02);
      o2.stop(time + durationSec + 0.02);
    }
  }

  // Sparkling FM Electric Bell / Synth Lead for Station 2 (City Pop)
  private triggerCityPopLead(
    time: number,
    freq: number,
    durationSec: number,
    level: number
  ): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(freq, time);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2, time);
    modGain.gain.setValueAtTime(freq * 0.45, time);
    modGain.gain.exponentialRampToValueAtTime(8, time + 0.08);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);

    carrier.connect(gain);
    gain.connect(target);

    carrier.start(time);
    mod.start(time);
    carrier.stop(time + durationSec + 0.02);
    mod.stop(time + durationSec + 0.02);
  }

  private playMusicBeat(step: number, time: number, stepSec: number): void {
    if (this.radioStation === 'lofi-station') {
      this.playLofiStationBeat(step, time, stepSec);
    } else if (this.radioStation === 'city-pop') {
      this.playCityPopBeat(step, time, stepSec);
    } else {
      this.playFestivalDrumsBeat(step, time, stepSec);
    }
  }

  // STATION 1: 88.4 FM Eki Midnight Lo-Fi (Lo-Fi Train Station Beats)
  private playLofiStationBeat(step: number, time: number, stepSec: number): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;
    const mult = this.crowdDensityMultiplier;
    const surge = this.crowdDensitySurge;

    // Warm Rhodes Jazz-Pentatonic Progression: Fmaj9 -> Em7 -> Dm9 -> Cmaj9
    const chords: Record<number, number[]> = {
      0: [349.23, 440.0, 523.25, 659.25], // Fmaj7
      8: [329.63, 392.0, 493.88, 587.33], // Em7
      16: [293.66, 349.23, 440.0, 523.25], // Dm7
      24: [261.63, 329.63, 392.0, 493.88], // Cmaj7
    };
    if (chords[step]) {
      this.triggerLofiChord(time, chords[step], stepSec * 6.5, 0.14 + surge * 0.04);
    } else if (mult >= 1.9 && step % 8 === 6) {
      // Peak density jazz turnaround chord stab
      const chordIdx = Math.floor(step / 8) * 8;
      this.triggerLofiChord(time, chords[chordIdx], stepSec * 1.6, 0.11);
    }

    // Mellow warm lo-fi sub bass
    const bassNotes = [
      87.31, 0, 0, 87.31, 0, 0, 98.0, 0,
      82.41, 0, 0, 82.41, 0, 0, 98.0, 110.0,
      73.42, 0, 0, 73.42, 0, 0, 82.41, 0,
      65.41, 0, 0, 73.42, 82.41, 0, 98.0, 0,
    ];
    const bFreq = bassNotes[step];
    if (bFreq > 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bFreq, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.32, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 1.6);
      osc.connect(gain);
      gain.connect(target);
      osc.start(time);
      osc.stop(time + stepSec * 1.7);
    }

    // Boom-bap dusty kick
    if (step % 8 === 0 || step % 16 === 6 || step % 16 === 10) {
      this.triggerOdaiko(time, 0.34, 102);
    }

    // Swung lo-fi brush hat
    if (step % 2 === 1) {
      const swingTime = time + stepSec * 0.14;
      this.triggerShakerTick(swingTime, 0.045 + surge * 0.03);
    }

    // Sparse Japanese Yo-pentatonic Koto/Chime melody (C5, D5, E5, G5, A5)
    const ekiMelody = [
      523.25, 0, 659.25, 0, 783.99, 0, 659.25, 587.33,
      523.25, 0, 0, 587.33, 659.25, 0, 0, 0,
      587.33, 0, 659.25, 0, 880.0, 0, 783.99, 659.25,
      523.25, 0, 587.33, 0, 659.25, 0, 523.25, 0,
    ];
    const mFreq = ekiMelody[step];
    if (mFreq > 0) {
      this.triggerKotoPluck(time, mFreq, 0.16 + surge * 0.04);
    }

    // LAYER 1 (mult >= 1.2): Snappy lo-fi rim/brush snare on 4, 12, 20, 28
    if (mult >= 1.2 && step % 8 === 4) {
      this.triggerShimeDaiko(time, 0.58 + surge * 0.25);
    }

    // LAYER 2 (mult >= 1.52): Swung 16th-note shaker + JR station chime koto echo
    if (mult >= 1.52) {
      this.triggerShakerTick(time + stepSec * 0.56, 0.055);
      if (step % 4 === 2) {
        this.triggerKotoPluck(time, mFreq > 0 ? mFreq * 1.5 : 783.99, 0.09);
      }
    }

    // LAYER 3 (mult >= 1.9): Soulful Shinobue flute sustain & double kick
    if (mult >= 1.9) {
      if (step === 0 || step === 16) {
        this.triggerShinobue(
          time,
          step === 0 ? 783.99 : 880.0,
          stepSec * 4.0,
          0.12
        );
      }
      if (step === 15 || step === 31) {
        this.triggerShimeDaiko(time + stepSec * 0.5, 0.55);
      }
    }
  }

  // STATION 2: 92.8 FM Shibuya 1984 City Pop (High-Tempo City Pop)
  private playCityPopBeat(step: number, time: number, stepSec: number): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;
    const mult = this.crowdDensityMultiplier;
    const surge = this.crowdDensitySurge;
    const pitchShift =
      this.urgency > 0.7 || surge > 0.78 ? Math.pow(2, 2 / 12) : 1;

    // 1980s Japanese City Pop Slap-Octave Synth Bass (F#m7 -> B13 -> Emaj7 -> C#m7)
    const bassPattern = [
      92.5, 185.0, 92.5, 185.0, 123.47, 246.94, 123.47, 246.94,
      82.41, 164.81, 82.41, 164.81, 138.59, 277.18, 110.0, 123.47,
      92.5, 185.0, 92.5, 185.0, 123.47, 246.94, 123.47, 246.94,
      110.0, 220.0, 103.83, 207.65, 138.59, 123.47, 110.0, 138.59,
    ];
    const bFreq = bassPattern[step];
    if (bFreq > 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bFreq * pitchShift, time);
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(2.6, time);
      filter.frequency.setValueAtTime(1600 + surge * 900, time);
      filter.frequency.exponentialRampToValueAtTime(420, time + stepSec * 0.9);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.28 + surge * 0.05, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 0.95);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(target);
      osc.start(time);
      osc.stop(time + stepSec);
    }

    // Punchy four-on-the-floor 80s Linndrum kick
    if (step % 4 === 0 || (mult >= 1.75 && step % 16 === 14)) {
      this.triggerOdaiko(time, 0.36, step % 4 === 0 ? 128 : 112);
    }

    // Crisp disco off-beat hi-hat
    if (step % 2 === 1) {
      this.triggerShakerTick(time, 0.07 + surge * 0.03);
    }

    // Syncopated 80s Poly-Synth Brass Stabs
    const chordMap: Record<number, number[]> = {
      0: [369.99, 440.0, 554.37, 659.25], // F#m7
      3: [369.99, 440.0, 554.37, 659.25],
      6: [415.3, 493.88, 622.25, 739.99], // B13 color
      8: [329.63, 415.3, 493.88, 622.25], // Emaj7
      11: [329.63, 415.3, 493.88, 622.25],
      14: [277.18, 329.63, 415.3, 493.88], // C#m7
      16: [369.99, 440.0, 554.37, 659.25],
      19: [369.99, 440.0, 554.37, 659.25],
      22: [415.3, 493.88, 622.25, 739.99],
      24: [329.63, 415.3, 493.88, 622.25],
      27: [277.18, 329.63, 415.3, 493.88],
      30: [369.99, 493.88, 622.25, 739.99],
    };
    if (chordMap[step]) {
      this.triggerCityPopChord(
        time,
        chordMap[step].map((f) => f * pitchShift),
        stepSec * 1.4,
        0.11 + surge * 0.04
      );
    }

    // Catchy City Pop FM Bell/Synth Melody
    const leadMelody = [
      554.37, 0, 659.25, 739.99, 830.61, 0, 739.99, 659.25,
      622.25, 0, 659.25, 739.99, 987.77, 0, 830.61, 739.99,
      554.37, 659.25, 739.99, 0, 830.61, 987.77, 1108.73, 0,
      987.77, 830.61, 739.99, 659.25, 554.37, 659.25, 739.99, 830.61,
    ];
    const leadFreq = leadMelody[step];
    if (leadFreq > 0 && (step % 2 === 0 || this.urgency > 0.2 || surge > 0.25)) {
      this.triggerCityPopLead(
        time,
        leadFreq * pitchShift,
        stepSec * 1.3,
        0.16 + surge * 0.05
      );
    }

    // LAYER 1 (mult >= 1.2): Bright gated 80s snare/clap on 4, 12, 20, 28
    if (mult >= 1.2 && (step % 8 === 4 || (mult >= 1.6 && step % 16 === 15))) {
      this.triggerShimeDaiko(time, 0.85 + surge * 0.35);
    }

    // LAYER 2 (mult >= 1.52): 16th-note disco tambourine shaker + FM koto sparkle
    if (mult >= 1.52) {
      this.triggerShakerTick(time + stepSec * 0.5, 0.075 + surge * 0.04);
      if (step % 4 === 2) {
        const bellNotes = [1108.73, 1318.51, 1479.98, 1661.22];
        const noteIdx = Math.floor(step / 4) % bellNotes.length;
        this.triggerKotoPluck(time, bellNotes[noteIdx] * pitchShift, 0.11);
      }
    }

    // LAYER 3 (mult >= 1.9): 80s Simmons-style tom fills & bright brass crash
    if (mult >= 1.9) {
      if (step % 16 === 0) {
        this.triggerKaneBell(time, 0.12);
      }
      if (step === 28 || step === 29 || step === 30 || step === 31) {
        const tomHz = [220, 190, 165, 140][step - 28];
        this.triggerOdaiko(time, 0.3, tomHz);
        if (step >= 30) {
          this.triggerOdaiko(time + stepSec * 0.5, 0.25, tomHz - 18);
        }
      }
    }
  }

  // STATION 3: 104.2 FM Matsuri Taiko Rush (Chaotic Festival Drums)
  private playFestivalDrumsBeat(
    step: number,
    time: number,
    stepSec: number
  ): void {
    const target = this.getMusicTarget();
    if (!this.ctx || !target) return;
    const mult = this.crowdDensityMultiplier;
    const surge = this.crowdDensitySurge;

    // Key shifts up +2 semitones during intense final sprint or high crowd surge
    const pitchShift =
      this.urgency > 0.65 || surge > 0.72 ? Math.pow(2, 2 / 12) : 1;

    // 32-step (2-bar) A Hirajoshi Japanese scale: A, B, C, E, F
    const bassPattern = [
      110.0, 0, 110.0, 130.81, 164.81, 0, 174.61, 164.81,
      110.0, 0, 123.47, 130.81, 174.61, 164.81, 130.81, 123.47,
      110.0, 0, 110.0, 130.81, 164.81, 0, 174.61, 196.0,
      174.61, 0, 164.81, 130.81, 123.47, 130.81, 164.81, 174.61,
    ];
    const bassFreq = bassPattern[step];
    if (bassFreq > 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 1.8;
      filter.frequency.value = 680 + this.urgency * 280 + surge * 340;
      osc.frequency.setValueAtTime(bassFreq * pitchShift, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.32 + surge * 0.06, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(target);
      osc.start(time);
      osc.stop(time + 0.17);
    }

    // Relentless O-Daiko Taiko festival drum groove (Don! .. Don-Don-Dokodon!)
    if (
      step % 8 === 0 ||
      step % 8 === 3 ||
      step % 8 === 6 ||
      step % 16 === 14 ||
      (mult >= 1.55 && step % 8 === 4)
    ) {
      const isDownbeat = step % 8 === 0;
      this.triggerOdaiko(
        time,
        isDownbeat ? 0.44 : 0.3,
        isDownbeat ? 146 : 122
      );
    }

    // Iconic Japanese Hyoshigi wooden clappers ("kat-kat!")
    if (step % 8 === 2 || step % 8 === 7 || step % 16 === 13) {
      this.triggerHyoshigi(time, 0.14 + surge * 0.08);
    }

    // PERCUSSIVE LAYER 1 (mult >= 1.2 / BUSY+): Shime-Daiko tight snare + double Hyoshigi clack
    if (mult >= 1.2) {
      if (step % 8 === 4 || (mult >= 1.55 && step % 16 === 15)) {
        const snareIntensity =
          (step % 16 === 15 ? 0.72 : 1.0) *
          (0.7 + Math.min(1, (mult - 1.2) / 0.8) * 0.55);
        this.triggerShimeDaiko(time, snareIntensity);
      }
      if (step % 16 === 10) {
        this.triggerHyoshigi(time, 0.17);
        this.triggerHyoshigi(time + stepSec * 0.5, 0.14);
      }
    }

    // PERCUSSIVE LAYER 2 (mult >= 1.52 / CROWDED+): 16th-note Chappa/Sasara shaker + Koto rapid plucks
    if (mult >= 1.52) {
      const shakerGain = 0.075 + Math.min(1, (mult - 1.52) / 0.8) * 0.06;
      this.triggerShakerTick(time, shakerGain);
      this.triggerShakerTick(time + stepSec * 0.5, shakerGain * 0.78);

      const kotoScale = [440.0, 493.88, 523.25, 659.25, 698.46, 880.0];
      if (step % 2 === 1) {
        const kotoNote = kotoScale[(step * 3) % kotoScale.length] * pitchShift;
        this.triggerKotoPluck(time, kotoNote, 0.12 + surge * 0.05);
      }
    }

    // PERCUSSIVE LAYER 3 (mult >= 1.9 / RUSH SURGE): Chaotic Matsuri Taiko rolls + Atarigane bell
    if (mult >= 1.9) {
      if (step % 16 === 0) {
        this.triggerKaneBell(time, 0.18);
      }
      if (step >= 24) {
        const tomPitches = [195, 175, 185, 165, 162, 148, 142, 124];
        const pitch = tomPitches[step - 24] ?? 140;
        this.triggerOdaiko(time, 0.34, pitch);
        if (step >= 28) {
          this.triggerOdaiko(time + stepSec * 0.5, 0.28, pitch - 14);
        }
      }
    }

    // Tsugaru Shamisen main Japanese melody
    const shamisenPattern = [
      440.0, 0, 523.25, 493.88, 659.25, 0, 698.46, 659.25,
      523.25, 493.88, 440.0, 0, 659.25, 523.25, 493.88, 440.0,
      440.0, 523.25, 659.25, 0, 698.46, 659.25, 880.0, 0,
      698.46, 659.25, 523.25, 493.88, 440.0, 493.88, 523.25, 659.25,
    ];
    const shamisenFreq = shamisenPattern[step];
    if (
      shamisenFreq > 0 &&
      (step % 2 === 0 || this.urgency > 0.25 || surge > 0.2)
    ) {
      const level = 0.22 + this.urgency * 0.06 + surge * 0.06;
      this.triggerShamisen(time, shamisenFreq * pitchShift, 0.16, level);
    }

    // Soaring Shinobue Japanese flute accent on phrase peaks
    if (step === 4 || step === 22) {
      const fluteFreq = (step === 22 ? 880.0 : 659.25) * pitchShift;
      if (this.urgency > 0.35 || mult >= 1.52 || step === 4) {
        this.triggerShinobue(
          time,
          fluteFreq,
          stepSec * 2.2,
          0.11 + surge * 0.06
        );
      }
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
    this.crowdDensityMultiplier = 1.0;
    this.crowdDensitySurge = 0;
    if (this.announcementTimer !== null) {
      window.clearTimeout(this.announcementTimer);
      this.announcementTimer = null;
    }
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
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

  private playImpactNoise(
    duration: number,
    cutoffHz: number,
    level: number,
    target?: AudioNode,
    startTime?: number,
    filterType: BiquadFilterType = 'lowpass',
    endCutoffHz = 180
  ): void {
    const dest = target ?? this.sfxGain;
    if (!this.ctx || !dest) return;
    const now = startTime ?? this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, cutoffHz), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, endCutoffHz),
      now + duration
    );
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, level), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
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
    const pitchBoost = Math.min(1.18, 1 + Math.max(0, combo - 1) * 0.018);

    // 1) Razor air-slice wind whoosh: fast resonant bandpass sweep + crisp edge hiss
    const sliceDur = 0.135;
    const noiseLen = Math.max(1, Math.floor(this.ctx.sampleRate * sliceDur));
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const noiseData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      const env = Math.sin(Math.PI * Math.min(1, i / (noiseLen * 0.88)));
      noiseData[i] = (Math.random() * 2 - 1) * env;
    }

    const airSrc = this.ctx.createBufferSource();
    airSrc.buffer = noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(3100 * pitchBoost, now + 0.042);
    bp.frequency.exponentialRampToValueAtTime(880, now + sliceDur);

    const airGain = this.ctx.createGain();
    airGain.gain.setValueAtTime(0.001, now);
    airGain.gain.linearRampToValueAtTime(0.32, now + 0.016);
    airGain.gain.exponentialRampToValueAtTime(0.001, now + sliceDur);

    airSrc.connect(bp);
    bp.connect(airGain);
    airGain.connect(this.sfxGain);
    airSrc.start(now);
    airSrc.stop(now + sliceDur + 0.01);

    // High blade-edge air hiss
    const edgeSrc = this.ctx.createBufferSource();
    edgeSrc.buffer = noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3400, now);
    hp.frequency.exponentialRampToValueAtTime(6200, now + 0.06);
    const edgeGain = this.ctx.createGain();
    edgeGain.gain.setValueAtTime(0.001, now);
    edgeGain.gain.linearRampToValueAtTime(0.18, now + 0.012);
    edgeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    edgeSrc.connect(hp);
    hp.connect(edgeGain);
    edgeGain.connect(this.sfxGain);
    edgeSrc.start(now);
    edgeSrc.stop(now + 0.11);

    // 2) Brief cold-steel FM scabbard/edge whisper (short 90ms decay, no lingering bell tone)
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const steelFilter = this.ctx.createBiquadFilter();
    const steelGain = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(3150 * pitchBoost, now);
    carrier.frequency.exponentialRampToValueAtTime(2200 * pitchBoost, now + 0.085);

    mod.type = 'triangle';
    mod.frequency.setValueAtTime(1140, now);
    modGain.gain.setValueAtTime(920, now);
    modGain.gain.exponentialRampToValueAtTime(35, now + 0.065);

    steelFilter.type = 'bandpass';
    steelFilter.frequency.setValueAtTime(2800 * pitchBoost, now);
    steelFilter.Q.value = 3.2;

    steelGain.gain.setValueAtTime(0.001, now);
    steelGain.gain.linearRampToValueAtTime(0.12, now + 0.006);
    steelGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(steelFilter);
    steelFilter.connect(steelGain);
    steelGain.connect(this.sfxGain);

    mod.start(now);
    carrier.start(now);
    mod.stop(now + 0.095);
    carrier.stop(now + 0.095);

    // 3) Subtle wrist-snap kinetic low push (lightweight swing feel)
    const snap = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snap.type = 'sine';
    snap.frequency.setValueAtTime(175, now);
    snap.frequency.exponentialRampToValueAtTime(56, now + 0.055);
    snapGain.gain.setValueAtTime(0.14, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    snap.connect(snapGain);
    snapGain.connect(this.sfxGain);
    snap.start(now);
    snap.stop(now + 0.065);
  }

  public playSamuraiShingClash(combo = 1, isHeavy = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const pitchBoost = Math.min(1.2, 1 + Math.max(0, combo - 1) * 0.02);

    // 1) Crisp "ZAN!" razor shear burst (split mid-snap + high-speed steel slice)
    const shearDur = isHeavy ? 0.155 : 0.12;
    const shearLen = Math.max(1, Math.floor(this.ctx.sampleRate * shearDur));
    const shearBuf = this.ctx.createBuffer(1, shearLen, this.ctx.sampleRate);
    const shearData = shearBuf.getChannelData(0);
    for (let i = 0; i < shearLen; i++) {
      shearData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / shearLen, 1.55);
    }

    // Sharp mid-range cut snap
    const cutSnapSrc = this.ctx.createBufferSource();
    cutSnapSrc.buffer = shearBuf;
    const snapBp = this.ctx.createBiquadFilter();
    snapBp.type = 'bandpass';
    snapBp.frequency.setValueAtTime(1550, now);
    snapBp.Q.value = 1.5;
    const snapNoiseGain = this.ctx.createGain();
    snapNoiseGain.gain.setValueAtTime(isHeavy ? 0.34 : 0.26, now);
    snapNoiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    cutSnapSrc.connect(snapBp);
    snapBp.connect(snapNoiseGain);
    snapNoiseGain.connect(this.sfxGain);
    cutSnapSrc.start(now);
    cutSnapSrc.stop(now + 0.065);

    // Fast sweeping razor edge tear
    const edgeSrc = this.ctx.createBufferSource();
    edgeSrc.buffer = shearBuf;
    const edgeBp = this.ctx.createBiquadFilter();
    edgeBp.type = 'bandpass';
    edgeBp.Q.value = 2.6;
    edgeBp.frequency.setValueAtTime(5200 * pitchBoost, now);
    edgeBp.frequency.exponentialRampToValueAtTime(1750, now + shearDur);
    const edgeGain = this.ctx.createGain();
    edgeGain.gain.setValueAtTime(0.001, now);
    edgeGain.gain.linearRampToValueAtTime(isHeavy ? 0.32 : 0.25, now + 0.005);
    edgeGain.gain.exponentialRampToValueAtTime(0.001, now + shearDur);
    edgeSrc.connect(edgeBp);
    edgeBp.connect(edgeGain);
    edgeGain.connect(this.sfxGain);
    edgeSrc.start(now);
    edgeSrc.stop(now + shearDur + 0.01);

    // 2) Authentic cold-steel beam partials (short inharmonic FM transient, NOT a long bell chime)
    const steelDur = isHeavy ? 0.175 : 0.135;
    const steelHp = this.ctx.createBiquadFilter();
    steelHp.type = 'highpass';
    steelHp.frequency.value = 1150;
    steelHp.connect(this.sfxGain);

    const beamCarriers = [
      { freq: 1210, modFreq: 530, modDepth: 680, amp: 0.13 },
      { freq: 3320, modFreq: 910, modDepth: 520, amp: 0.095 },
      { freq: 6390, modFreq: 1470, modDepth: 340, amp: 0.055 },
    ];
    beamCarriers.forEach((b, idx) => {
      if (!this.ctx) return;
      const c = this.ctx.createOscillator();
      const m = this.ctx.createOscillator();
      const mg = this.ctx.createGain();
      const g = this.ctx.createGain();

      const cf = b.freq * pitchBoost;
      c.type = 'sine';
      c.frequency.setValueAtTime(cf, now);
      c.frequency.exponentialRampToValueAtTime(cf * 0.96, now + steelDur);

      m.type = 'triangle';
      m.frequency.setValueAtTime(b.modFreq * pitchBoost, now);
      mg.gain.setValueAtTime(b.modDepth, now);
      mg.gain.exponentialRampToValueAtTime(18, now + 0.055);

      const modeDur = steelDur * (idx === 0 ? 1 : idx === 1 ? 0.85 : 0.68);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(b.amp * (isHeavy ? 1.18 : 1), now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + modeDur);

      m.connect(mg);
      mg.connect(c.frequency);
      c.connect(g);
      g.connect(steelHp);

      m.start(now);
      c.start(now);
      m.stop(now + modeDur + 0.01);
      c.stop(now + modeDur + 0.01);
    });

    // 3) Punchy physical clean-cut body thump so slices hit hard
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(isHeavy ? 178 : 152, now + 0.006);
    thud.frequency.exponentialRampToValueAtTime(40, now + 0.13);
    thudGain.gain.setValueAtTime(isHeavy ? 0.34 : 0.25, now + 0.006);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now + 0.006);
    thud.stop(now + 0.15);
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

    // 1) Crisp steel-on-steel spark impact noise
    this.playImpactNoise(0.065, 3400, 0.22);

    // 2) Authentic inharmonic FM katana parry clang (KANG!) without cartoony pitch bends
    const parrySpecs = [
      { freq: 2180, modFreq: 890, modDepth: 760, amp: 0.14, dur: 0.19 },
      { freq: 3820, modFreq: 1310, modDepth: 480, amp: 0.095, dur: 0.16 },
      { freq: 6140, modFreq: 1840, modDepth: 320, amp: 0.055, dur: 0.12 },
    ];
    parrySpecs.forEach((p) => {
      if (!this.ctx || !this.sfxGain) return;
      const c = this.ctx.createOscillator();
      const m = this.ctx.createOscillator();
      const mg = this.ctx.createGain();
      const g = this.ctx.createGain();

      c.type = 'sine';
      c.frequency.setValueAtTime(p.freq, now);
      c.frequency.exponentialRampToValueAtTime(p.freq * 0.97, now + p.dur);

      m.type = 'triangle';
      m.frequency.setValueAtTime(p.modFreq, now);
      mg.gain.setValueAtTime(p.modDepth, now);
      mg.gain.exponentialRampToValueAtTime(15, now + 0.05);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + p.dur);

      m.connect(mg);
      mg.connect(c.frequency);
      c.connect(g);
      g.connect(this.sfxGain);

      m.start(now);
      c.start(now);
      m.stop(now + p.dur + 0.01);
      c.stop(now + p.dur + 0.01);
    });

    // 3) Subtle deflected projectile spin-away zip
    const zipLen = Math.floor(this.ctx.sampleRate * 0.085);
    const zipBuf = this.ctx.createBuffer(1, zipLen, this.ctx.sampleRate);
    const zipData = zipBuf.getChannelData(0);
    for (let i = 0; i < zipLen; i++) {
      zipData[i] = (Math.random() * 2 - 1) * (1 - i / zipLen);
    }
    const zipSrc = this.ctx.createBufferSource();
    zipSrc.buffer = zipBuf;
    const zipBp = this.ctx.createBiquadFilter();
    zipBp.type = 'bandpass';
    zipBp.Q.value = 3.6;
    zipBp.frequency.setValueAtTime(1950, now + 0.015);
    zipBp.frequency.exponentialRampToValueAtTime(580, now + 0.095);
    const zipGain = this.ctx.createGain();
    zipGain.gain.setValueAtTime(0.12, now + 0.015);
    zipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.098);
    zipSrc.connect(zipBp);
    zipBp.connect(zipGain);
    zipGain.connect(this.sfxGain);
    zipSrc.start(now + 0.015);
    zipSrc.stop(now + 0.1);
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

  public playCeilingBonk(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Heavy helmet-on-concrete ceiling thud + funny cartoon spring wobble
    this.playImpactNoise(0.14, 720, 0.28);
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(148, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.19);

    const boing = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boing.type = 'triangle';
    boing.frequency.setValueAtTime(360, now + 0.02);
    boing.frequency.exponentialRampToValueAtTime(210, now + 0.12);
    boing.frequency.exponentialRampToValueAtTime(310, now + 0.22);
    bGain.gain.setValueAtTime(0.18, now + 0.02);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    boing.connect(bGain);
    bGain.connect(this.sfxGain);
    boing.start(now + 0.02);
    boing.stop(now + 0.26);
  }

  public playSignClangBreak(isElectric = true): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Sheet-metal CLANG-RATTLE + optional neon zap
    this.playImpactNoise(0.16, 2600, 0.26);
    [540, 815, 1340].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const t = now + idx * 0.022;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.28);
      gain.gain.setValueAtTime(0.18 / (idx + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.32);
    });
    if (isElectric) {
      const zap = this.ctx.createOscillator();
      const zGain = this.ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(1900, now + 0.04);
      zap.frequency.exponentialRampToValueAtTime(320, now + 0.19);
      zGain.gain.setValueAtTime(0.11, now + 0.04);
      zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      zap.connect(zGain);
      zGain.connect(this.sfxGain);
      zap.start(now + 0.04);
      zap.stop(now + 0.22);
    }
  }

  public playPillarCrumble(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Heavy concrete shatter + tumbling rubble rumble
    this.playImpactNoise(0.32, 680, 0.36);
    const slam = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    slam.type = 'sine';
    slam.frequency.setValueAtTime(132, now);
    slam.frequency.exponentialRampToValueAtTime(30, now + 0.32);
    sGain.gain.setValueAtTime(0.38, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    slam.connect(sGain);
    sGain.connect(this.sfxGain);
    slam.start(now);
    slam.stop(now + 0.35);

    [0.06, 0.14, 0.23].forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const crack = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      crack.type = 'triangle';
      const t = now + offset;
      crack.frequency.setValueAtTime(240 - idx * 45, t);
      crack.frequency.exponentialRampToValueAtTime(58, t + 0.12);
      cGain.gain.setValueAtTime(0.18, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      crack.connect(cGain);
      cGain.connect(this.sfxGain);
      crack.start(t);
      crack.stop(t + 0.14);
    });
  }

  public playGateSmash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    // Stainless steel crunch + panicked dying Suica/Pasmo ticket beep!
    this.playImpactNoise(0.18, 2200, 0.3);
    const crunch = this.ctx.createOscillator();
    const crGain = this.ctx.createGain();
    crunch.type = 'sawtooth';
    crunch.frequency.setValueAtTime(310, now);
    crunch.frequency.exponentialRampToValueAtTime(95, now + 0.18);
    crGain.gain.setValueAtTime(0.22, now);
    crGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    crunch.connect(crGain);
    crGain.connect(this.sfxGain);
    crunch.start(now);
    crunch.stop(now + 0.21);

    // Dying IC card gate beep: crisp chime that warbles downward
    const beep = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    beep.type = 'sine';
    beep.frequency.setValueAtTime(1480, now + 0.03);
    beep.frequency.setValueAtTime(1180, now + 0.09);
    beep.frequency.exponentialRampToValueAtTime(420, now + 0.26);
    bGain.gain.setValueAtTime(0.18, now + 0.03);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    beep.connect(bGain);
    bGain.connect(this.sfxGain);
    beep.start(now + 0.03);
    beep.stop(now + 0.29);
  }

  public playPropDestruction3D(
    clip: PropAudioClipKind,
    pos: { x: number; y: number; z: number },
    impactForce = 1.2,
    options?: { electric?: boolean; combo?: number }
  ): void {
    this.unlock();
    const spatialTarget = this.createSpatialTarget(pos, 0.85);
    if (!this.ctx || !spatialTarget) return;

    const now = this.ctx.currentTime;
    const force = Math.max(
      0.75,
      Math.min(2.6, Number.isFinite(impactForce) ? impactForce : 1.2)
    );
    const forceGain = Math.min(1.38, 0.78 + force * 0.24);
    const isElectric = Boolean(options?.electric);

    if (clip === 'stone_crack') {
      // Heavy concrete sub-slam + deep rumble + staggered sharp stone fractures
      this.playImpactNoise(0.36, 740, 0.36 * forceGain, spatialTarget, now, 'lowpass', 95);

      const slam = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      slam.type = 'sine';
      slam.frequency.setValueAtTime(138 * (0.95 + force * 0.08), now);
      slam.frequency.exponentialRampToValueAtTime(28, now + 0.34);
      sGain.gain.setValueAtTime(0.42 * forceGain, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      slam.connect(sGain);
      sGain.connect(spatialTarget);
      slam.start(now);
      slam.stop(now + 0.38);

      [0, 0.045, 0.105, 0.175].forEach((offset, idx) => {
        if (!this.ctx) return;
        const t = now + offset;
        this.playImpactNoise(
          0.075,
          2650 - idx * 320,
          (0.24 - idx * 0.03) * forceGain,
          spatialTarget,
          t,
          'bandpass',
          640
        );
        const crack = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        crack.type = 'triangle';
        crack.frequency.setValueAtTime(310 - idx * 45, t);
        crack.frequency.exponentialRampToValueAtTime(52, t + 0.11);
        cGain.gain.setValueAtTime((0.2 - idx * 0.025) * forceGain, t);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        crack.connect(cGain);
        cGain.connect(spatialTarget);
        crack.start(t);
        crack.stop(t + 0.13);
      });
      return;
    }

    if (clip === 'glass_shatter') {
      // High-energy crystalline fracture burst + cascading high-frequency shard tinkles
      this.playImpactNoise(0.24, 2400, 0.3 * forceGain, spatialTarget, now, 'highpass', 5800);
      this.playImpactNoise(0.11, 1400, 0.18 * forceGain, spatialTarget, now, 'bandpass', 420);

      const shardFreqs = [2580, 3240, 3910, 4480, 5210, 5940, 6620];
      shardFreqs.forEach((baseHz, idx) => {
        if (!this.ctx) return;
        const t = now + idx * 0.028;
        const shard = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        shard.type = idx % 2 === 0 ? 'sine' : 'triangle';
        const jitter = baseHz * (0.95 + Math.random() * 0.12);
        shard.frequency.setValueAtTime(jitter, t);
        shard.frequency.exponentialRampToValueAtTime(jitter * 0.88, t + 0.12);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime((0.14 - idx * 0.012) * forceGain, t + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        shard.connect(gain);
        gain.connect(spatialTarget);
        shard.start(t);
        shard.stop(t + 0.14);
      });

      if (isElectric) {
        const arc = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        arc.type = 'sawtooth';
        arc.frequency.setValueAtTime(2200, now + 0.02);
        arc.frequency.exponentialRampToValueAtTime(290, now + 0.18);
        aGain.gain.setValueAtTime(0.12 * forceGain, now + 0.02);
        aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        arc.connect(aGain);
        aGain.connect(spatialTarget);
        arc.start(now + 0.02);
        arc.stop(now + 0.21);
      }
      return;
    }

    if (clip === 'metallic_bend') {
      // Heavy sheet-metal CLANG + warping girder pitch bend + bracket rattle
      this.playImpactNoise(0.18, 2500, 0.26 * forceGain, spatialTarget, now, 'bandpass', 720);

      [520, 795, 1310].forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        const t = now + idx * 0.018;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.82, t + 0.29);
        gain.gain.setValueAtTime((0.17 / (idx + 1)) * forceGain, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
        osc.connect(gain);
        gain.connect(spatialTarget);
        osc.start(t);
        osc.stop(t + 0.32);
      });

      // Resonant metallic stress groan / bending pitch warp
      const bendFilter = this.ctx.createBiquadFilter();
      bendFilter.type = 'bandpass';
      bendFilter.Q.setValueAtTime(4.8, now);
      bendFilter.frequency.setValueAtTime(980, now);
      bendFilter.frequency.exponentialRampToValueAtTime(310, now + 0.38);

      const bendGain = this.ctx.createGain();
      bendGain.gain.setValueAtTime(0.001, now);
      bendGain.gain.linearRampToValueAtTime(0.19 * forceGain, now + 0.025);
      bendGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      bendFilter.connect(bendGain);
      bendGain.connect(spatialTarget);

      [415, 429].forEach((hz) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(hz, now);
        osc.frequency.exponentialRampToValueAtTime(hz * 0.48, now + 0.2);
        osc.frequency.linearRampToValueAtTime(hz * 0.62, now + 0.28);
        osc.frequency.exponentialRampToValueAtTime(hz * 0.34, now + 0.39);
        osc.connect(bendFilter);
        osc.start(now);
        osc.stop(now + 0.41);
      });

      if (isElectric) {
        const zap = this.ctx.createOscillator();
        const zGain = this.ctx.createGain();
        zap.type = 'sawtooth';
        zap.frequency.setValueAtTime(1920, now + 0.04);
        zap.frequency.exponentialRampToValueAtTime(320, now + 0.2);
        zGain.gain.setValueAtTime(0.11 * forceGain, now + 0.04);
        zGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        zap.connect(zGain);
        zGain.connect(spatialTarget);
        zap.start(now + 0.04);
        zap.stop(now + 0.23);
      }
      return;
    }

    if (clip === 'gate_crush') {
      // Stainless steel crunch + snapping gate flap + dying IC card reader beep
      this.playImpactNoise(0.2, 2250, 0.3 * forceGain, spatialTarget, now, 'bandpass', 520);
      const crunch = this.ctx.createOscillator();
      const crGain = this.ctx.createGain();
      crunch.type = 'sawtooth';
      crunch.frequency.setValueAtTime(325, now);
      crunch.frequency.exponentialRampToValueAtTime(88, now + 0.2);
      crGain.gain.setValueAtTime(0.23 * forceGain, now);
      crGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      crunch.connect(crGain);
      crGain.connect(spatialTarget);
      crunch.start(now);
      crunch.stop(now + 0.23);

      const beep = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      beep.type = 'sine';
      beep.frequency.setValueAtTime(1520, now + 0.03);
      beep.frequency.setValueAtTime(1180, now + 0.09);
      beep.frequency.exponentialRampToValueAtTime(390, now + 0.28);
      bGain.gain.setValueAtTime(0.18 * forceGain, now + 0.03);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      beep.connect(bGain);
      bGain.connect(spatialTarget);
      beep.start(now + 0.03);
      beep.stop(now + 0.31);
      return;
    }

    if (clip === 'wood_splinter') {
      // Hollow wooden bench thump + triple crisp timber plank snap cracks
      this.playImpactNoise(0.18, 1380, 0.26 * forceGain, spatialTarget, now, 'bandpass', 380);
      const thump = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(175, now);
      thump.frequency.exponentialRampToValueAtTime(58, now + 0.16);
      tGain.gain.setValueAtTime(0.28 * forceGain, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thump.connect(tGain);
      tGain.connect(spatialTarget);
      thump.start(now);
      thump.stop(now + 0.19);

      [0, 0.038, 0.088].forEach((offset, idx) => {
        if (!this.ctx) return;
        const t = now + offset;
        this.playImpactNoise(0.06, 1750 - idx * 240, 0.2 * forceGain, spatialTarget, t, 'bandpass', 620);
        const knock = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        knock.type = 'triangle';
        knock.frequency.setValueAtTime(540 + idx * 140, t);
        knock.frequency.exponentialRampToValueAtTime(195, t + 0.075);
        kGain.gain.setValueAtTime(0.17 * forceGain, t);
        kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        knock.connect(kGain);
        kGain.connect(spatialTarget);
        knock.start(t);
        knock.stop(t + 0.09);
      });
      return;
    }

    // 'luggage_burst': Padded impact + polycarbonate shell crack + buckle/zipper jingles
    this.playImpactNoise(0.22, 1480, 0.27 * forceGain, spatialTarget, now, 'lowpass', 240);
    const thud = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(155, now);
    thud.frequency.exponentialRampToValueAtTime(46, now + 0.18);
    tGain.gain.setValueAtTime(0.32 * forceGain, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(tGain);
    tGain.connect(spatialTarget);
    thud.start(now);
    thud.stop(now + 0.21);

    [2150, 2780, 3320].forEach((hz, idx) => {
      if (!this.ctx) return;
      const t = now + 0.03 + idx * 0.042;
      const buckle = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      buckle.type = 'sine';
      buckle.frequency.setValueAtTime(hz, t);
      bGain.gain.setValueAtTime(0.09 * forceGain, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      buckle.connect(bGain);
      bGain.connect(spatialTarget);
      buckle.start(t);
      buckle.stop(t + 0.08);
    });
  }

  public playSuperFinishLaunch(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // 1. Referee double-whistle trill + rising stadium airhorn
    [0, 0.11].forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 2850 : 3050, t);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(42, t);
      lfoGain.gain.setValueAtTime(140, t);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + (idx === 0 ? 0.09 : 0.34));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.36);
      lfo.stop(t + 0.36);
    });

    // 2. Blitz jet turbine charge & deep bass punch
    const sweep = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(110, now);
    sweep.frequency.exponentialRampToValueAtTime(620, now + 0.65);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    sweep.connect(sGain);
    sGain.connect(this.sfxGain);
    sweep.start(now);
    sweep.stop(now + 0.75);

    this.playImpactNoise(0.45, 920, 0.3, this.sfxGain, now, 'bandpass', 480);
  }

  public playSuperFinishGoalImpact(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // 1. Massive touchdown ground-spike boom
    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(148, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    bGain.gain.setValueAtTime(0.55, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    boom.connect(bGain);
    bGain.connect(this.sfxGain);
    boom.start(now);
    boom.stop(now + 0.6);

    this.playImpactNoise(0.48, 1200, 0.38, this.sfxGain, now, 'lowpass', 180);

    // 2. Roaring stadium crowd cheer swell
    this.playImpactNoise(1.4, 1650, 0.24, this.sfxGain, now + 0.08, 'bandpass', 780);

    // 3. Triumphant GOAL! brass stadium fanfare chord (C4 - E4 - G4 - C5 -> G5 peak)
    const fanfare = [
      { freq: 261.63, delay: 0.06, dur: 0.24 },
      { freq: 329.63, delay: 0.16, dur: 0.24 },
      { freq: 392.0, delay: 0.26, dur: 0.28 },
      { freq: 523.25, delay: 0.38, dur: 0.75 },
      { freq: 659.25, delay: 0.38, dur: 0.75 },
      { freq: 783.99, delay: 0.38, dur: 0.75 },
    ];
    for (const note of fanfare) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const t = now + note.delay;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note.freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + note.dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + note.dur + 0.02);
    }
  }

  public playClothRip(sparkle = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Crisp fabric tear noise sweep + slapstick cartoon pop
    const noiseBuf = this.getPercNoiseBuffer();
    if (noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(4200, now + 0.16);
      bp.Q.setValueAtTime(2.6, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.22);
    }

    const pop = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(280, now + 0.03);
    pop.frequency.exponentialRampToValueAtTime(620, now + 0.11);
    pGain.gain.setValueAtTime(0.2, now + 0.03);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    pop.connect(pGain);
    pGain.connect(this.sfxGain);
    pop.start(now + 0.03);
    pop.stop(now + 0.15);

    if (sparkle) {
      [783.99, 987.77, 1318.51].forEach((hz, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t = now + 0.06 + idx * 0.045;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    }
  }

  public playTackleDash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Explosive football pad lunge whoosh + sub punch
    this.playImpactNoise(0.2, 1350, 0.28, this.sfxGain, now, 'bandpass', 580);
    const punch = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    punch.type = 'sawtooth';
    punch.frequency.setValueAtTime(195, now);
    punch.frequency.exponentialRampToValueAtTime(62, now + 0.18);
    pGain.gain.setValueAtTime(0.26, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    punch.connect(pGain);
    pGain.connect(this.sfxGain);
    punch.start(now);
    punch.stop(now + 0.21);
  }

  public playFootballFumble(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Leather pop + descending comedy fumble whistle + bounce thump
    this.playImpactNoise(0.14, 980, 0.3, this.sfxGain, now, 'lowpass', 320);
    [0, 0.16, 0.3].forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const baseHz = 420 - idx * 85;
      osc.frequency.setValueAtTime(baseHz, t);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 0.55, t + 0.1);
      g.gain.setValueAtTime(0.22 - idx * 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  public playFumbleRecover(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime;

    // Crisp catch snap + triumphant stadium horn arpeggio
    this.playImpactNoise(0.12, 1600, 0.28, this.sfxGain, now, 'bandpass', 650);
    [392.0, 523.25, 659.25, 783.99].forEach((hz, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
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
