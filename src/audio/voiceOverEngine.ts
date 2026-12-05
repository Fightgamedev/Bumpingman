import { soundEngine } from './soundEngine';

export type VoicePersona = 'default' | 'kawaii' | 'samurai' | 'drunk' | 'gaijin';

export type VoiceMilestoneId =
  | 'combo_3'
  | 'combo_5'
  | 'combo_8'
  | 'combo_10'
  | 'combo_15'
  | 'sumo_smash'
  | 'chikan_bust'
  | 'fever_blast'
  | 'kawaii_bump'
  | 'kawaii_danger'
  | 'samurai_slash'
  | 'samurai_armor_break'
  | 'samurai_deflect'
  | 'drunk_sake'
  | 'drunk_spin'
  | 'drunk_edge'
  | 'drunk_intro_warn'
  | 'drunk_vomit'
  | 'gaijin_gear_break'
  | 'gaijin_rage'
  | 'gaijin_weed'
  | 'gaijin_train_warn'
  | 'gaijin_fumble_recover'
  | 'otaku_excited';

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

const DEFAULT_CLIPS: Record<VoiceMilestoneId, VoiceClipDef> = {
  combo_3: {
    jpTexts: ['すごい！', 'いいね！'],
    rate: 1.2,
    pitch: 1.26,
    duckSec: 0.85,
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
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 255, dur: 0.12 },
      { ...VOWEL.o, pitch: 315, dur: 0.14 },
      { ...VOWEL.u, pitch: 345, dur: 0.1 },
      { ...VOWEL.a, pitch: 380, dur: 0.22 },
    ],
  },
  fever_blast: {
    jpTexts: ['ぶつかりフィーバー！', '新幹線ショックウェーブ！'],
    rate: 1.24,
    pitch: 1.32,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 280, dur: 0.12, fricative: true },
      { ...VOWEL.i, pitch: 330, dur: 0.1 },
      { ...VOWEL.a, pitch: 390, dur: 0.24 },
      { ...VOWEL.a, pitch: 430, dur: 0.22 },
    ],
  },
  kawaii_bump: {
    jpTexts: ['えいっ！カワイイ〜！', 'きゅんっ！ごめんね〜！'],
    rate: 1.22,
    pitch: 1.62,
    duckSec: 0.75,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 440, dur: 0.1 },
      { ...VOWEL.a, pitch: 520, dur: 0.12 },
      { ...VOWEL.i, pitch: 580, dur: 0.18 },
    ],
  },
  kawaii_danger: {
    jpTexts: ['きゃー！痴漢男いやーっ！', 'やだやだ！あっち行ってー！'],
    rate: 1.26,
    pitch: 1.7,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 520, dur: 0.12 },
      { ...VOWEL.a, pitch: 610, dur: 0.22 },
    ],
  },
  samurai_slash: {
    jpTexts: ['三枚おろし一閃！！', '見よ！三分割弁当斬り！！', '頭と胴と足、別々でござる！！'],
    rate: 1.16,
    pitch: 0.82,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 165, dur: 0.11, fricative: true },
      { ...VOWEL.a, pitch: 205, dur: 0.14 },
      { ...VOWEL.o, pitch: 190, dur: 0.18 },
    ],
  },
  samurai_armor_break: {
    jpTexts: [
      'うわっ！鎧が飛んでふんどし丸見えでござる！！',
      'ちょんまげ恥ずかしっ！でも構わぬ！！',
      '水玉ふんどし一丁でも剣豪なり！！',
    ],
    rate: 1.18,
    pitch: 0.88,
    duckSec: 1.1,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.12 },
      { ...VOWEL.a, pitch: 235, dur: 0.16 },
      { ...VOWEL.i, pitch: 260, dur: 0.22 },
    ],
  },
  samurai_deflect: {
    jpTexts: [
      'カキーン！手裏剣も銃弾も斬り払う！！',
      '甘い甘い！刀で弾き返したぞ！！',
      '忍者も警察も無駄でござる！！',
    ],
    rate: 1.2,
    pitch: 0.84,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 210, dur: 0.1 },
      { ...VOWEL.i, pitch: 270, dur: 0.15 },
      { ...VOWEL.o, pitch: 235, dur: 0.18 },
    ],
  },
  drunk_sake: {
    jpTexts: ['うぃ〜っ！もう一杯！', 'ぷはーっ！酒がうまいぞ〜！', 'ヒック！生き返る〜！'],
    rate: 0.96,
    pitch: 0.94,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.12 },
      { ...VOWEL.a, pitch: 220, dur: 0.16 },
      { ...VOWEL.i, pitch: 255, dur: 0.18 },
    ],
  },
  drunk_spin: {
    jpTexts: ['うわぁ〜！目が回るぅ〜！', 'おっとっと…世界が回ってるぞ〜！'],
    rate: 0.92,
    pitch: 1.06,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 190, dur: 0.14 },
      { ...VOWEL.o, pitch: 165, dur: 0.14 },
      { ...VOWEL.u, pitch: 215, dur: 0.18 },
    ],
  },
  drunk_edge: {
    jpTexts: ['あっぶねぇ！線路落ちるーっ！', 'うわっ！ホームの端だぞー！'],
    rate: 1.18,
    pitch: 1.24,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 260, dur: 0.11 },
      { ...VOWEL.e, pitch: 315, dur: 0.18 },
    ],
  },
  drunk_intro_warn: {
    jpTexts: [
      'うぃ〜っ…飲み過ぎた…ホームの左右から線路に落ちるなよ俺…ベロベロや〜！',
    ],
    rate: 0.92,
    pitch: 0.86,
    duckSec: 3.4,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 155, dur: 0.18 },
      { ...VOWEL.i, pitch: 185, dur: 0.22 },
      { ...VOWEL.o, pitch: 165, dur: 0.16 },
      { ...VOWEL.a, pitch: 195, dur: 0.2 },
      { ...VOWEL.e, pitch: 150, dur: 0.24 },
      { ...VOWEL.o, pitch: 175, dur: 0.26 },
    ],
  },
  drunk_vomit: {
    jpTexts: [
      'ベロベロ〜…おえっぷ…飲み過ぎた〜！',
      'うぃ〜…ベロベロや〜…気持ちわりぃ〜…',
      'おえっぷ…ベロベロだぞ俺〜…',
    ],
    rate: 0.85,
    pitch: 0.84,
    duckSec: 2.2,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 165, dur: 0.15 },
      { ...VOWEL.o, pitch: 140, dur: 0.15 },
      { ...VOWEL.e, pitch: 175, dur: 0.16 },
      { ...VOWEL.o, pitch: 125, dur: 0.24 },
    ],
  },
  gaijin_gear_break: {
    jpTexts: ['防具が飛んだ！関係ねぇー！！', 'ヘルメット砕けても止まらねぇぜ！！'],
    rate: 1.18,
    pitch: 0.88,
    duckSec: 1.0,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 175, dur: 0.12 },
      { ...VOWEL.a, pitch: 225, dur: 0.16 },
      { ...VOWEL.e, pitch: 265, dur: 0.2 },
    ],
  },
  gaijin_rage: {
    jpTexts: ['オォーイェー！渋谷レイジだぜ！！', 'ビール最高！パワー全開！！'],
    rate: 1.2,
    pitch: 0.9,
    duckSec: 1.0,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 185, dur: 0.13 },
      { ...VOWEL.e, pitch: 255, dur: 0.18 },
      { ...VOWEL.a, pitch: 285, dur: 0.22 },
    ],
  },
  gaijin_weed: {
    jpTexts: ['ふわぁ〜…スローモーション最高〜…', 'スーパージャンプいけるぜ〜…'],
    rate: 0.86,
    pitch: 0.88,
    duckSec: 1.0,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 155, dur: 0.16 },
      { ...VOWEL.a, pitch: 185, dur: 0.2 },
      { ...VOWEL.o, pitch: 165, dur: 0.22 },
    ],
  },
  gaijin_train_warn: {
    jpTexts: ['ヤバっ！山手線来るぞ！！', '電車だけは避けろー！！'],
    rate: 1.24,
    pitch: 1.08,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 235, dur: 0.11 },
      { ...VOWEL.a, pitch: 290, dur: 0.16 },
      { ...VOWEL.o, pitch: 330, dur: 0.18 },
    ],
  },
  gaijin_fumble_recover: {
    jpTexts: ['ナイスファンブルリカバー！', '好球奪回！ナイスファンブルリカバー！'],
    rate: 1.22,
    pitch: 1.02,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 215, dur: 0.1 },
      { ...VOWEL.i, pitch: 255, dur: 0.1 },
      { ...VOWEL.a, pitch: 295, dur: 0.14 },
      { ...VOWEL.o, pitch: 340, dur: 0.22 },
    ],
  },
  otaku_excited: {
    jpTexts: ['最高だぁー！！推しが眩しい！！', '神ショットいただきー！！', '尊すぎて止まれねぇー！！'],
    rate: 1.28,
    pitch: 1.32,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 280, dur: 0.1 },
      { ...VOWEL.i, pitch: 340, dur: 0.12 },
      { ...VOWEL.o, pitch: 385, dur: 0.2 },
    ],
  },
};

const KAWAII_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['きゃー！すごーい！', 'やったー！カワイイ〜！', 'えへへっ！いい感じ〜！'],
    rate: 1.24,
    pitch: 1.62,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 410, dur: 0.1, fricative: true },
      { ...VOWEL.o, pitch: 490, dur: 0.13 },
      { ...VOWEL.i, pitch: 580, dur: 0.22 },
    ],
  },
  combo_5: {
    jpTexts: ['キラキラ・コンボだよ〜！', '原宿カワイイ・ラッシュ〜！', 'ぴょんぴょん止まらなーい！'],
    rate: 1.26,
    pitch: 1.65,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 430, dur: 0.1 },
      { ...VOWEL.a, pitch: 495, dur: 0.11 },
      { ...VOWEL.i, pitch: 560, dur: 0.12 },
      { ...VOWEL.a, pitch: 610, dur: 0.2 },
    ],
  },
  combo_8: {
    jpTexts: ['マジでカワイイ無双〜！', 'みんな飛んでっちゃったー！きゃはっ！'],
    rate: 1.28,
    pitch: 1.68,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 450, dur: 0.1 },
      { ...VOWEL.i, pitch: 520, dur: 0.12 },
      { ...VOWEL.i, pitch: 590, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['カワイイ・ぶつかりマスターだよっ！', 'きゅんきゅん最強女子高生〜！'],
    rate: 1.25,
    pitch: 1.7,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 460, dur: 0.1 },
      { ...VOWEL.a, pitch: 510, dur: 0.1 },
      { ...VOWEL.i, pitch: 590, dur: 0.14 },
      { ...VOWEL.i, pitch: 630, dur: 0.22 },
    ],
  },
  combo_15: {
    jpTexts: ['スーパー・カワイイ・レジェンド〜！', 'ゆめかわ無敵ヒロイン参上っ！'],
    rate: 1.28,
    pitch: 1.72,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 480, dur: 0.1 },
      { ...VOWEL.i, pitch: 550, dur: 0.12 },
      { ...VOWEL.o, pitch: 610, dur: 0.15 },
      { ...VOWEL.a, pitch: 660, dur: 0.24 },
    ],
  },
  sumo_smash: {
    jpTexts: ['お相撲さんもふっとばしちゃうよ〜！', 'どすこいカワイイ〜！'],
    rate: 1.24,
    pitch: 1.62,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 420, dur: 0.11 },
      { ...VOWEL.u, pitch: 480, dur: 0.11 },
      { ...VOWEL.i, pitch: 570, dur: 0.22 },
    ],
  },
  fever_blast: {
    jpTexts: ['ゆめかわ・ハート・フィーバー！', 'きらきら爆発〜っ！'],
    rate: 1.28,
    pitch: 1.72,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 490, dur: 0.11, fricative: true },
      { ...VOWEL.a, pitch: 560, dur: 0.14 },
      { ...VOWEL.a, pitch: 640, dur: 0.24 },
    ],
  },
};

const SAMURAI_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['見事！三枚おろし連続斬り！', '頭が飛んどるぞ！はっはっは！'],
    rate: 1.14,
    pitch: 0.8,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 155, dur: 0.11 },
      { ...VOWEL.o, pitch: 190, dur: 0.14 },
      { ...VOWEL.o, pitch: 220, dur: 0.22 },
    ],
  },
  combo_5: {
    jpTexts: ['京都駅が三分割だらけでござる！', '拙者の刀、キレすぎて笑えるぞ！'],
    rate: 1.16,
    pitch: 0.78,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 160, dur: 0.11 },
      { ...VOWEL.a, pitch: 185, dur: 0.12 },
      { ...VOWEL.e, pitch: 215, dur: 0.2 },
    ],
  },
  combo_8: {
    jpTexts: ['忍者も警察もまとめて三枚おろし！！', '鎧がなくても無敵でござる！！'],
    rate: 1.18,
    pitch: 0.8,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 165, dur: 0.11, fricative: true },
      { ...VOWEL.u, pitch: 195, dur: 0.12 },
      { ...VOWEL.o, pitch: 230, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['天下無双！水玉ふんどし剣豪参上！！', '新幹線より速い三分割ラッシュ！！'],
    rate: 1.16,
    pitch: 0.76,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 155, dur: 0.12 },
      { ...VOWEL.o, pitch: 190, dur: 0.14 },
      { ...VOWEL.o, pitch: 235, dur: 0.24 },
    ],
  },
  combo_15: {
    jpTexts: ['奥義・京都駅全員三枚おろし！！', 'ちょんまげ全開！伝説の侍なり！！'],
    rate: 1.18,
    pitch: 0.76,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 165, dur: 0.12 },
      { ...VOWEL.u, pitch: 200, dur: 0.12 },
      { ...VOWEL.i, pitch: 250, dur: 0.26 },
    ],
  },
  sumo_smash: {
    jpTexts: ['どすこいお相撲さんも三枚おろし！！', '大盛りちゃんこ三分割でござる！'],
    rate: 1.16,
    pitch: 0.78,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 155, dur: 0.13 },
      { ...VOWEL.a, pitch: 195, dur: 0.15 },
      { ...VOWEL.i, pitch: 235, dur: 0.22 },
    ],
  },
  fever_blast: {
    jpTexts: ['秘剣・新幹線三分割フィーバー！！', '全員バラバラ奥義でござる！！'],
    rate: 1.18,
    pitch: 0.78,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 170, dur: 0.12, fricative: true },
      { ...VOWEL.e, pitch: 215, dur: 0.24 },
      { ...VOWEL.a, pitch: 245, dur: 0.22 },
    ],
  },
};

const DRUNK_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['うぃ〜っ！悪ぃ悪ぃ！', 'ヒック！絶好調だぞ〜！'],
    rate: 0.95,
    pitch: 0.96,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 170, dur: 0.13 },
      { ...VOWEL.i, pitch: 210, dur: 0.15 },
      { ...VOWEL.o, pitch: 190, dur: 0.18 },
    ],
  },
  combo_5: {
    jpTexts: ['千鳥足でも止まらねぇ〜！', '道頓堀バンザイ！ヒック！'],
    rate: 0.96,
    pitch: 0.98,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 185, dur: 0.13 },
      { ...VOWEL.a, pitch: 215, dur: 0.14 },
      { ...VOWEL.i, pitch: 245, dur: 0.2 },
    ],
  },
  combo_8: {
    jpTexts: ['酔拳爆発！大阪無双や〜！', 'うぃ〜っ！全部俺の道や〜！'],
    rate: 0.98,
    pitch: 1.02,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 195, dur: 0.12 },
      { ...VOWEL.a, pitch: 235, dur: 0.15 },
      { ...VOWEL.a, pitch: 265, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['酔いどれ課長！終電乗るぞ〜！', 'なんば一番の酔っぱらいや〜！'],
    rate: 0.97,
    pitch: 0.94,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 180, dur: 0.14 },
      { ...VOWEL.a, pitch: 225, dur: 0.14 },
      { ...VOWEL.o, pitch: 255, dur: 0.22 },
    ],
  },
  combo_15: {
    jpTexts: ['伝説の大虎・千鳥足レジェンド〜！', '酒パワー全開！無敵やで〜！！'],
    rate: 0.98,
    pitch: 1.02,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 195, dur: 0.13 },
      { ...VOWEL.e, pitch: 240, dur: 0.14 },
      { ...VOWEL.o, pitch: 275, dur: 0.24 },
    ],
  },
  sumo_smash: {
    jpTexts: ['お相撲さんと一杯やりてぇな〜！', 'どすこい乾杯〜！！'],
    rate: 0.94,
    pitch: 0.92,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 165, dur: 0.14 },
      { ...VOWEL.a, pitch: 205, dur: 0.16 },
      { ...VOWEL.i, pitch: 235, dur: 0.2 },
    ],
  },
  fever_blast: {
    jpTexts: ['酔拳・熱燗フィーバー！！', '大吟醸ショックウェーブや〜！'],
    rate: 1.0,
    pitch: 1.04,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 195, dur: 0.12 },
      { ...VOWEL.a, pitch: 245, dur: 0.16 },
      { ...VOWEL.a, pitch: 280, dur: 0.24 },
    ],
  },
};

const GAIJIN_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['レッツゴー！渋谷タッチダウン！', 'イエーイ！誰も止められないぜ！'],
    rate: 1.18,
    pitch: 0.88,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 180, dur: 0.12 },
      { ...VOWEL.o, pitch: 225, dur: 0.14 },
      { ...VOWEL.a, pitch: 260, dur: 0.2 },
    ],
  },
  combo_5: {
    jpTexts: ['アメリカン・ブリッツ！渋谷大爆発！！', 'スクランブル交差点ぶっ飛ばすぜ！'],
    rate: 1.2,
    pitch: 0.88,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 190, dur: 0.12 },
      { ...VOWEL.i, pitch: 240, dur: 0.14 },
      { ...VOWEL.u, pitch: 270, dur: 0.22 },
    ],
  },
  combo_8: {
    jpTexts: ['無敵のラインマン！渋谷駅突入！！', 'オォーイェー！カオス全開だぜ！'],
    rate: 1.22,
    pitch: 0.9,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 200, dur: 0.12 },
      { ...VOWEL.e, pitch: 255, dur: 0.15 },
      { ...VOWEL.a, pitch: 290, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['スーパーボウル・オブ・渋谷！！', '伝説のアメフト外人無双だぜ！！'],
    rate: 1.22,
    pitch: 0.86,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 185, dur: 0.12 },
      { ...VOWEL.a, pitch: 245, dur: 0.14 },
      { ...VOWEL.o, pitch: 295, dur: 0.24 },
    ],
  },
  combo_15: {
    jpTexts: ['神話級アメリカン・ジャガーノート！！', '電車以外、誰にも止められねぇー！！'],
    rate: 1.24,
    pitch: 0.86,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 205, dur: 0.12 },
      { ...VOWEL.i, pitch: 260, dur: 0.14 },
      { ...VOWEL.a, pitch: 310, dur: 0.26 },
    ],
  },
  sumo_smash: {
    jpTexts: ['スモウvsアメフト！俺の勝ちだぜ！！', 'ナイス・タックル！どすこーい！！'],
    rate: 1.16,
    pitch: 0.84,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.13 },
      { ...VOWEL.o, pitch: 225, dur: 0.15 },
      { ...VOWEL.i, pitch: 265, dur: 0.22 },
    ],
  },
  fever_blast: {
    jpTexts: ['アメリカン・タッチダウン・フィーバー！！', '渋谷地下ホーム大暴走！！'],
    rate: 1.22,
    pitch: 0.9,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 205, dur: 0.12 },
      { ...VOWEL.e, pitch: 260, dur: 0.16 },
      { ...VOWEL.a, pitch: 300, dur: 0.24 },
    ],
  },
};

class VoiceOverEngine {
  private enabled = true;
  private volume = 0.85;
  private persona: VoicePersona = 'default';
  private jaVoice: SpeechSynthesisVoice | null = null;
  private jaFemaleVoice: SpeechSynthesisVoice | null = null;
  private jaMaleVoice: SpeechSynthesisVoice | null = null;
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

  public setPersona(persona: VoicePersona): void {
    this.persona = persona;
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
      this.jaFemaleVoice = null;
      this.jaMaleVoice = null;
      return;
    }

    this.jaFemaleVoice =
      jaVoices.find((v) => /nanami|kyoko|haruka|ayumi|sayaka|female/i.test(v.name)) ||
      jaVoices[0];
    this.jaMaleVoice =
      jaVoices.find((v) => /otoya|keita|ichiro|male/i.test(v.name)) ||
      jaVoices[0];
    this.jaVoice =
      jaVoices.find((v) => /google|nanami|kyoko|otoya|haruka/i.test(v.name)) ||
      jaVoices[0];
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public getLastPlayedAt(): number {
    return this.lastPlayedAt;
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

  private getClip(id: VoiceMilestoneId): VoiceClipDef {
    if (this.persona === 'kawaii' && KAWAII_OVERRIDES[id]) {
      return KAWAII_OVERRIDES[id]!;
    }
    if (this.persona === 'samurai' && SAMURAI_OVERRIDES[id]) {
      return SAMURAI_OVERRIDES[id]!;
    }
    if (this.persona === 'drunk' && DRUNK_OVERRIDES[id]) {
      return DRUNK_OVERRIDES[id]!;
    }
    if (this.persona === 'gaijin' && GAIJIN_OVERRIDES[id]) {
      return GAIJIN_OVERRIDES[id]!;
    }
    return DEFAULT_CLIPS[id];
  }

  public playMilestone(id: VoiceMilestoneId): void {
    if (!this.enabled || this.volume <= 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPlayedAt < 380) return;
    this.lastPlayedAt = nowMs;

    const clip = this.getClip(id);
    soundEngine.duckForVoiceOver(clip.duckSec);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshJapaneseVoice();
      const activeVoice =
        this.persona === 'kawaii'
          ? this.jaFemaleVoice
          : this.persona === 'samurai' || this.persona === 'drunk' || this.persona === 'gaijin'
            ? this.jaMaleVoice
            : this.jaVoice;

      if (activeVoice) {
        try {
          window.speechSynthesis.cancel();
          const line =
            clip.jpTexts[Math.floor(Math.random() * clip.jpTexts.length)];
          const utter = new SpeechSynthesisUtterance(line);
          utter.voice = activeVoice;
          utter.lang = activeVoice.lang || 'ja-JP';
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

  public playDrunkIntroWarning(): void {
    this.playForcedMaleLine('drunk_intro_warn');
  }

  public playDrunkVomitLine(): void {
    this.playForcedMaleLine('drunk_vomit');
  }

  private playForcedMaleLine(id: VoiceMilestoneId): void {
    if (!this.enabled || this.volume <= 0.01) return;
    this.lastPlayedAt = performance.now();
    const clip = this.getClip(id);
    soundEngine.duckForVoiceOver(clip.duckSec);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshJapaneseVoice();
      const activeVoice = this.jaMaleVoice || this.jaVoice;
      if (activeVoice) {
        try {
          window.speechSynthesis.cancel();
          const line =
            clip.jpTexts[Math.floor(Math.random() * clip.jpTexts.length)];
          const utter = new SpeechSynthesisUtterance(line);
          utter.voice = activeVoice;
          utter.lang = activeVoice.lang || 'ja-JP';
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
          this.fallbackTimer = window.setTimeout(() => {
            this.fallbackTimer = null;
            if (!started) {
              this.playFormantShout(clip.fallbackSyllables);
            }
          }, 220);

          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall through to synthesized formant voice
        }
      }
    }

    this.playFormantShout(clip.fallbackSyllables);
  }

  private playFormantShout(syllables: SyllableSpec[]): void {
    const target = soundEngine.getVoiceAudioTarget();
    if (!target) return;
    const { ctx, gain, volume } = target;
    if (volume <= 0.01) return;

    let cursor = ctx.currentTime + 0.02;
    for (const syl of syllables) {
      const start = cursor;
      const end = start + syl.dur;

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
