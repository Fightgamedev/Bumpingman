import { NpcArchetype, PlayerCharacterId } from '../types/game';
import { DialogueLine } from '../game/npcDialogue';
import { soundEngine } from './soundEngine';
import { voiceOverEngine } from './voiceOverEngine';

interface NpcVoiceProfile {
  gender: 'male' | 'female' | 'neutral';
  basePitch: number;
  baseRate: number;
  formantPitchHz: number;
  syllableCount: number;
}

const NPC_VOICE_PROFILES: Record<NpcArchetype, NpcVoiceProfile> = {
  salaryman: { gender: 'male', basePitch: 1.0, baseRate: 1.24, formantPitchHz: 185, syllableCount: 3 },
  headphone_guy: { gender: 'male', basePitch: 1.15, baseRate: 1.28, formantPitchHz: 225, syllableCount: 3 },
  tourist: { gender: 'neutral', basePitch: 1.22, baseRate: 1.22, formantPitchHz: 270, syllableCount: 4 },
  sleeping_salaryman: { gender: 'male', basePitch: 0.88, baseRate: 1.06, formantPitchHz: 155, syllableCount: 3 },
  sumo: { gender: 'male', basePitch: 0.68, baseRate: 0.96, formantPitchHz: 120, syllableCount: 3 },
  ramen_customer: { gender: 'male', basePitch: 1.08, baseRate: 1.26, formantPitchHz: 210, syllableCount: 3 },
  ninja: { gender: 'male', basePitch: 0.84, baseRate: 1.3, formantPitchHz: 165, syllableCount: 3 },
  chikan_otoko: { gender: 'male', basePitch: 1.28, baseRate: 1.32, formantPitchHz: 265, syllableCount: 4 },
  schoolgirl: { gender: 'female', basePitch: 1.48, baseRate: 1.24, formantPitchHz: 395, syllableCount: 3 },
  elderly_woman: { gender: 'female', basePitch: 0.94, baseRate: 0.96, formantPitchHz: 280, syllableCount: 3 },
  station_staff: { gender: 'male', basePitch: 0.96, baseRate: 1.2, formantPitchHz: 190, syllableCount: 4 },
  security_guard: { gender: 'male', basePitch: 0.78, baseRate: 1.16, formantPitchHz: 145, syllableCount: 3 },
  delivery_worker: { gender: 'male', basePitch: 0.92, baseRate: 1.22, formantPitchHz: 175, syllableCount: 3 },
  angry_commuter: { gender: 'male', basePitch: 0.82, baseRate: 1.32, formantPitchHz: 162, syllableCount: 4 },
  comedian: { gender: 'neutral', basePitch: 1.34, baseRate: 1.34, formantPitchHz: 285, syllableCount: 4 },
};

const VOWEL_FORMANTS: [number, number, number][] = [
  [780, 1280, 2550], // a
  [310, 2280, 3050], // i
  [340, 1180, 2350], // u
  [520, 1920, 2680], // e
  [510, 920, 2420], // o
];

class NpcVoiceSfxManager {
  private enabled = true;
  private volume = 1.0;
  private jaMaleVoice: SpeechSynthesisVoice | null = null;
  private jaFemaleVoice: SpeechSynthesisVoice | null = null;
  private jaFallbackVoice: SpeechSynthesisVoice | null = null;
  private lastSpokenAt = 0;
  private speakingSinceMs = 0;
  private fallbackTimer: number | null = null;
  private speakDelayTimer: number | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public stop(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.speakDelayTimer !== null) {
      window.clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
    }
    this.activeUtterance = null;
    this.speakingSinceMs = 0;
  }

  private refreshVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    const jaVoices = voices.filter((v) =>
      v.lang.replace('_', '-').toLowerCase().startsWith('ja')
    );
    if (jaVoices.length === 0) {
      this.jaMaleVoice = null;
      this.jaFemaleVoice = null;
      this.jaFallbackVoice = null;
      return;
    }

    this.jaFemaleVoice =
      jaVoices.find((v) => /nanami|kyoko|haruka|ayumi|sayaka|o-ren|mizuki|female/i.test(v.name)) ||
      jaVoices[0];
    this.jaMaleVoice =
      jaVoices.find((v) => /otoya|keita|ichiro|hattori|takumi|male/i.test(v.name)) ||
      jaVoices[jaVoices.length > 1 ? jaVoices.length - 1 : 0];
    this.jaFallbackVoice =
      jaVoices.find((v) => /google|nanami|kyoko|otoya|haruka|keita/i.test(v.name)) ||
      jaVoices[0];
  }

  /**
   * Plays a situational voice reaction & character-flavored SFX cue from an NPC
   * based on both the NPC archetype and the player's active character.
   */
  public playNpcBumpReaction(
    archetype: NpcArchetype,
    playerCharacterId: PlayerCharacterId,
    line: DialogueLine,
    isHazardOrFoul = false
  ): void {
    if (!this.enabled || this.volume <= 0.01) return;

    const nowMs = performance.now();
    // Yield cleanly while a hero comedy line is actively playing so punchlines stay crisp.
    if (!isHazardOrFoul && voiceOverEngine.isHeroSpeaking() && nowMs - voiceOverEngine.getLastPlayedAt() < 950) {
      this.playCharacterReactionStinger(playerCharacterId, isHazardOrFoul);
      return;
    }

    // Snappy NPC banter cooldown so the station sounds lively with Japanese comedy!
    if (!isHazardOrFoul && nowMs - this.lastSpokenAt < 680) {
      return;
    }
    this.lastSpokenAt = nowMs;

    this.playCharacterReactionStinger(playerCharacterId, isHazardOrFoul);
    soundEngine.duckForVoiceOver(0.75, false);

    const profile = NPC_VOICE_PROFILES[archetype];
    let pitch = profile.basePitch;
    let rate = profile.baseRate;
    let formantHz = profile.formantPitchHz;

    if (playerCharacterId === 'school_kid') {
      pitch = Math.min(1.85, pitch + 0.16);
      rate = Math.min(1.38, rate * 1.05);
      formantHz *= 1.15;
    } else if (playerCharacterId === 'samurai') {
      pitch = Math.max(0.58, pitch - 0.18);
      rate = Math.max(0.86, rate * 0.92);
      formantHz *= 0.82;
    } else if (playerCharacterId === 'drunk_salaryman') {
      pitch = Math.max(0.76, pitch * 0.92);
      rate = Math.max(0.84, rate * 0.94);
      formantHz *= 0.95;
    } else if (playerCharacterId === 'american_gaijin') {
      pitch = Math.max(0.72, pitch * 0.88);
      rate = Math.min(1.32, rate * 1.04);
      formantHz *= 0.9;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshVoices();
      const chosenVoice =
        profile.gender === 'female'
          ? this.jaFemaleVoice
          : profile.gender === 'male'
            ? this.jaMaleVoice
            : this.jaFallbackVoice;

      if (chosenVoice) {
        const synth = window.speechSynthesis;
        // Recover if Chromium/WebView speechSynthesis got stuck in speaking/pending state >3.5s
        const isStuck =
          (synth.speaking || synth.pending) &&
          this.speakingSinceMs > 0 &&
          nowMs - this.speakingSinceMs > 3500;
        if (isStuck || isHazardOrFoul) {
          try {
            synth.cancel();
          } catch {
            // ignore
          }
          this.speakingSinceMs = 0;
        }

        if (!synth.speaking || isStuck || isHazardOrFoul) {
          if (this.fallbackTimer !== null) {
            window.clearTimeout(this.fallbackTimer);
            this.fallbackTimer = null;
          }
          if (this.speakDelayTimer !== null) {
            window.clearTimeout(this.speakDelayTimer);
            this.speakDelayTimer = null;
          }

          const triggerSpeak = () => {
            this.speakDelayTimer = null;
            if (!this.enabled || this.volume <= 0.01) return;
            try {
              if (synth.paused) synth.resume();
              const utter = new SpeechSynthesisUtterance(line.jp);
              utter.voice = chosenVoice;
              utter.lang = 'ja-JP';
              utter.pitch = pitch;
              utter.rate = rate;
              utter.volume = Math.max(0.05, Math.min(1, this.volume));

              let started = false;
              this.activeUtterance = utter;
              this.speakingSinceMs = performance.now();

              utter.onstart = () => {
                started = true;
                if (this.fallbackTimer !== null) {
                  window.clearTimeout(this.fallbackTimer);
                  this.fallbackTimer = null;
                }
              };
              utter.onend = () => {
                if (this.activeUtterance === utter) this.activeUtterance = null;
                this.speakingSinceMs = 0;
              };
              utter.onerror = () => {
                if (this.activeUtterance === utter) this.activeUtterance = null;
                this.speakingSinceMs = 0;
                if (!started) {
                  this.playFormantReaction(formantHz, profile.syllableCount, playerCharacterId);
                }
              };

              this.fallbackTimer = window.setTimeout(() => {
                this.fallbackTimer = null;
                if (!started) {
                  this.activeUtterance = null;
                  this.speakingSinceMs = 0;
                  this.playFormantReaction(formantHz, profile.syllableCount, playerCharacterId);
                }
              }, 500);

              synth.speak(utter);
            } catch {
              this.activeUtterance = null;
              this.speakingSinceMs = 0;
              this.playFormantReaction(formantHz, profile.syllableCount, playerCharacterId);
            }
          };

          if (isStuck || isHazardOrFoul) {
            this.speakDelayTimer = window.setTimeout(triggerSpeak, 45);
          } else {
            triggerSpeak();
          }
          return;
        }
      }
    }

    this.playFormantReaction(formantHz, profile.syllableCount, playerCharacterId);
  }

  private playCharacterReactionStinger(
    playerCharacterId: PlayerCharacterId,
    isHazardOrFoul: boolean
  ): void {
    const target = soundEngine.getVoiceAudioTarget();
    if (!target) return;
    const { ctx, gain, volume } = target;
    if (volume <= 0.01) return;
    const now = ctx.currentTime;

    if (isHazardOrFoul) {
      // Urgent alert double-tone
      [620, 440].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const t = now + idx * 0.06;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(gain);
        osc.start(t);
        osc.stop(t + 0.12);
      });
      return;
    }

    if (playerCharacterId === 'school_kid') {
      // Sparkly pastel Kawaii bell chime
      [1174.66, 1567.98].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.04;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.09);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(g);
        g.connect(gain);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    } else if (playerCharacterId === 'samurai') {
      // Stoic Edo shamisen / koto pluck accent
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(293.66, now); // D4 stoic Japanese yo-scale root
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      filter.Q.value = 2.2;
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(filter);
      filter.connect(g);
      g.connect(gain);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (playerCharacterId === 'drunk_salaryman') {
      // Tipsy wobbly glass-clink / Osaka comedic twang
      [987.77, 739.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.05;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.82, t + 0.12);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(g);
        g.connect(gain);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    }
  }

  private playFormantReaction(
    baseHz: number,
    syllableCount: number,
    playerCharacterId: PlayerCharacterId
  ): void {
    const target = soundEngine.getVoiceAudioTarget();
    if (!target) return;
    const { ctx, gain, volume } = target;
    if (volume <= 0.01) return;

    let cursor = ctx.currentTime + 0.03;
    const pitchSlide =
      playerCharacterId === 'school_kid'
        ? 1.18
        : playerCharacterId === 'samurai'
          ? 0.85
          : playerCharacterId === 'drunk_salaryman'
            ? 0.84
            : 1.05;

    const formantShift =
      playerCharacterId === 'school_kid'
        ? 1.16
        : playerCharacterId === 'samurai'
          ? 0.82
          : playerCharacterId === 'drunk_salaryman'
            ? 0.92
            : 1.0;

    for (let s = 0; s < syllableCount; s++) {
      const dur =
        playerCharacterId === 'samurai'
          ? 0.115
          : playerCharacterId === 'drunk_salaryman'
            ? 0.11
            : 0.085;
      const start = cursor;
      const end = start + dur;
      const [f1, f2, f3] =
        VOWEL_FORMANTS[(s + Math.floor(Math.random() * 5)) % VOWEL_FORMANTS.length];
      const freq = Math.max(85, baseHz * (1 + s * 0.07));

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(70, freq * pitchSlide), end);

      if (playerCharacterId === 'drunk_salaryman') {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 5.4;
        lfoGain.gain.value = 13;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(start);
        lfo.stop(end + 0.015);
      }

      const sylGain = ctx.createGain();
      sylGain.gain.setValueAtTime(0.001, start);
      sylGain.gain.linearRampToValueAtTime(0.66, start + 0.012);
      sylGain.gain.exponentialRampToValueAtTime(0.001, end);

      [
        [f1 * formantShift, 5.2, 0.72],
        [f2 * formantShift, 6.5, 0.48],
        [f3 * formantShift, 8.0, 0.22],
      ].forEach(([f, q, mix]) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(f, start);
        bp.Q.value = q;
        const fg = ctx.createGain();
        fg.gain.value = mix;
        osc.connect(bp);
        bp.connect(fg);
        fg.connect(sylGain);
      });

      const coreGain = ctx.createGain();
      coreGain.gain.value = 0.18;
      osc.connect(coreGain);
      coreGain.connect(sylGain);

      sylGain.connect(gain);
      osc.start(start);
      osc.stop(end + 0.015);
      cursor = end + 0.018;
    }
  }
}

export const npcVoiceSfxManager = new NpcVoiceSfxManager();
