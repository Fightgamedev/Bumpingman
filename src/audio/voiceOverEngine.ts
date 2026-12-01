import { soundEngine } from './soundEngine';

export type VoiceMilestoneId =
  | 'combo_3'
  | 'combo_5'
  | 'combo_8'
  | 'combo_10'
  | 'combo_15'
  | 'sumo_smash'
  | 'chikan_bust';

interface SyllableSpec {
  f1: number;
  f2: number;
  f3: number;
  pitch: number;
  dur: number;
  fricative?: boolean;
}

interface VoiceClipDef {
  jpTexts: string[];
  rate: number;
  pitch: number;
  duckSec: number;
  fallbackSyllables: SyllableSpec[];
}

// Formant presets for Japanese vowels (Hz) used when system ja-JP TTS voice is unavailable
const VOWEL = {
  a: { f1: 780, f2: 1280, f3: 2550 },
  i: { f1: 310, f2: 2280, f3: 3050 },
  u: { f1: 340, f2: 1180, f3: 2350 },
  e: { f1: 520, f2: 1920, f3: 2680 },
  o: { f1: 510, f2: 920, f3: 2420 },
} as const;

const VOICE_CLIPS: Record<VoiceMilestoneId, VoiceClipDef> = {
  combo_3: {
    jpTexts: ['すごい！', 'いいね！'],
    rate: 1.2,
    pitch: 1.26,
    duckSec: 0.85,
    // SU-GO-I!
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 230, dur: 0.11, fricative: true },
      { ...VOWEL.o, pitch: 290, dur: 0.14 },
      { ...VOWEL.i, pitch: 350, dur: 0.22 },
    ],
  },
  combo_5: {
    jpTexts: ['東京トラブル！すごいぞ！', '止まらないぜ！'],
    rate: 1.22,
    pitch: 1.24,
    duckSec: 1.05,
    // TO-U-KYO-U!
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 250, dur: 0.12 },
      { ...VOWEL.u, pitch: 270, dur: 0.1 },
      { ...VOWEL.o, pitch: 320, dur: 0.14 },
      { ...VOWEL.i, pitch: 365, dur: 0.2 },
    ],
  },
  combo_8: {
    jpTexts: ['ラッシュアワー暴走！', '激アツだぜ！'],
    rate: 1.24,
    pitch: 1.28,
    duckSec: 1.15,
    // YA-BA-I-ZO!
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 265, dur: 0.11 },
      { ...VOWEL.a, pitch: 315, dur: 0.13 },
      { ...VOWEL.i, pitch: 360, dur: 0.13 },
      { ...VOWEL.o, pitch: 330, dur: 0.2 },
    ],
  },
  combo_10: {
    jpTexts: ['ぶつかりマスター！最高だ！', 'お前がぶつかりマスターだ！'],
    rate: 1.22,
    pitch: 1.3,
    duckSec: 1.25,
    // MA-SU-TA-A!
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 260, dur: 0.11 },
      { ...VOWEL.u, pitch: 295, dur: 0.1, fricative: true },
      { ...VOWEL.a, pitch: 375, dur: 0.24 },
    ],
  },
  combo_15: {
    jpTexts: ['ぶつかりレジェンド！神ワザだ！', '無敵の東京レジェンド！'],
    rate: 1.24,
    pitch: 1.32,
    duckSec: 1.35,
    // SA-I-KO-U-DA!
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 275, dur: 0.11, fricative: true },
      { ...VOWEL.i, pitch: 320, dur: 0.1 },
      { ...VOWEL.o, pitch: 375, dur: 0.15 },
      { ...VOWEL.a, pitch: 400, dur: 0.24 },
    ],
  },
  sumo_smash: {
    jpTexts: ['どすこい！スモウ・スマッシュ！', 'ごっつぁんです！どすこい！'],
    rate: 1.15,
    pitch: 0.96,
    duckSec: 1.25,
    // DO-SU-KO-I!
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 155, dur: 0.14 },
      { ...VOWEL.u, pitch: 175, dur: 0.11, fricative: true },
      { ...VOWEL.o, pitch: 215, dur: 0.16 },
      { ...VOWEL.i, pitch: 245, dur: 0.24 },
    ],
  },
  chikan_bust: {
    jpTexts: ['痴漢男、御用だ！', 'ナイス確保！エクストラライフ！'],
    rate: 1.2,
    pitch: 1.25,
    duckSec: 1.15,
    // GO-YO-U-DA!
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 255, dur: 0.12 },
      { ...VOWEL.o, pitch: 315, dur: 0.14 },
      { ...VOWEL.u, pitch: 345, dur: 0.1 },
      { ...VOWEL.a, pitch: 380, dur: 0.22 },
    ],
  },
};

class VoiceOverEngine {
  private enabled = true;
  private volume = 0.85;
  private jaVoice: SpeechSynthesisVoice | null = null;
  private voicesBound = false;
  private lastPlayedAt = 0;
  private fallbackTimer: number | null = null;

  public unlock(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.refreshJapaneseVoice();
    if (!this.voicesBound) {
      this.voicesBound = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.refreshJapaneseVoice();
      });
    }
  }

  private refreshJapaneseVoice(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    const jaVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('ja')
    );
    if (jaVoices.length === 0) {
      this.jaVoice = null;
      return;
    }

    // Prefer lively/natural Japanese voices when multiple exist
    const preferred =
      jaVoices.find((v) => /google|nanami|kyoko|otoya|haruka/i.test(v.name)) ||
      jaVoices[0];
    this.jaVoice = preferred;
  }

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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speechSynthesis cancel issues
      }
    }
  }

  public playMilestone(id: VoiceMilestoneId): void {
    if (!this.enabled || this.volume <= 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPlayedAt < 350) return;
    this.lastPlayedAt = nowMs;

    const clip = VOICE_CLIPS[id];
    soundEngine.duckForVoiceOver(clip.duckSec);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshJapaneseVoice();
      if (this.jaVoice) {
        try {
          window.speechSynthesis.cancel();
          const line =
            clip.jpTexts[Math.floor(Math.random() * clip.jpTexts.length)];
          const utter = new SpeechSynthesisUtterance(line);
          utter.voice = this.jaVoice;
          utter.lang = this.jaVoice.lang || 'ja-JP';
          utter.rate = clip.rate;
          utter.pitch = clip.pitch;
          utter.volume = Math.min(1, this.volume);

          let started = false;
          utter.onstart = () => {
            started = true;
            if (this.fallbackTimer !== null) {
              window.clearTimeout(this.fallbackTimer);
              this.fallbackTimer = null;
            }
          };
          utter.onerror = () => {
            if (!started) {
              this.playFormantShout(clip.fallbackSyllables);
            }
          };

          if (this.fallbackTimer !== null) {
            window.clearTimeout(this.fallbackTimer);
          }
          // If the host browser blocks/stalls SpeechSynthesis, fire the retro arcade formant announcer smoothly
          this.fallbackTimer = window.setTimeout(() => {
            this.fallbackTimer = null;
            if (!started) {
              this.playFormantShout(clip.fallbackSyllables);
            }
          }, 180);

          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall through to synthesized Japanese arcade formant shout
        }
      }
    }

    this.playFormantShout(clip.fallbackSyllables);
  }

  // Retro arcade formant-filtered vocal synthesizer fallback for devices without ja-JP TTS
  private playFormantShout(syllables: SyllableSpec[]): void {
    const target = soundEngine.getVoiceAudioTarget();
    if (!target) return;
    const { ctx, gain, volume } = target;
    if (volume <= 0.01) return;

    let cursor = ctx.currentTime + 0.02;
    for (const syl of syllables) {
      const start = cursor;
      const end = start + syl.dur;

      // Glottal sawtooth source through 3 parallel vocal-tract formant filters (F1, F2, F3)
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(syl.pitch, start);
      osc.frequency.exponentialRampToValueAtTime(syl.pitch * 1.08, end);

      const sylGain = ctx.createGain();
      sylGain.gain.setValueAtTime(0.001, start);
      sylGain.gain.linearRampToValueAtTime(0.32, start + 0.02);
      sylGain.gain.setValueAtTime(0.28, Math.max(start + 0.02, end - 0.035));
      sylGain.gain.exponentialRampToValueAtTime(0.001, end);

      const formants: [number, number, number][] = [
        [syl.f1, 6.5, 0.55],
        [syl.f2, 8.0, 0.35],
        [syl.f3, 9.5, 0.16],
      ];

      formants.forEach(([freq, q, mix]) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq, start);
        bp.Q.value = q;

        const fg = ctx.createGain();
        fg.gain.value = mix;

        osc.connect(bp);
        bp.connect(fg);
        fg.connect(sylGain);
      });

      sylGain.connect(gain);
      osc.start(start);
      osc.stop(end + 0.015);

      if (syl.fricative) {
        // Crisp consonant sibilant transient (/s/ /sh/)
        const bufLen = Math.floor(ctx.sampleRate * 0.045);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          ch[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3400;
        const ng = ctx.createGain();
        ng.gain.value = 0.14;
        noise.connect(hp);
        hp.connect(ng);
        ng.connect(gain);
        noise.start(start);
      }

      cursor = end + 0.015;
    }
  }
}

export const voiceOverEngine = new VoiceOverEngine();
