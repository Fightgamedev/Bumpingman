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
  | 'kawaii_intro'
  | 'kawaii_bump'
  | 'kawaii_danger'
  | 'samurai_intro'
  | 'samurai_bump'
  | 'samurai_slash'
  | 'samurai_armor_break'
  | 'samurai_deflect'
  | 'drunk_bump'
  | 'drunk_sake'
  | 'drunk_spin'
  | 'drunk_edge'
  | 'drunk_intro_warn'
  | 'drunk_vomit'
  | 'gaijin_bump'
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
    jpTexts: ['すごいぞ！', 'その調子だ！', 'よっしゃあ！'],
    rate: 1.16,
    pitch: 1.16,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 220, dur: 0.11, fricative: true },
      { ...VOWEL.o, pitch: 270, dur: 0.14 },
      { ...VOWEL.i, pitch: 310, dur: 0.2 },
    ],
  },
  combo_5: {
    jpTexts: ['東京大暴走！すごいぞ！', '誰にも止められないぜ！'],
    rate: 1.18,
    pitch: 1.18,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 235, dur: 0.12 },
      { ...VOWEL.u, pitch: 255, dur: 0.1 },
      { ...VOWEL.o, pitch: 300, dur: 0.14 },
      { ...VOWEL.i, pitch: 340, dur: 0.2 },
    ],
  },
  combo_8: {
    jpTexts: ['朝の満員電車をぶっ飛ばせ！', '絶好調だぜ！'],
    rate: 1.2,
    pitch: 1.2,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 250, dur: 0.11 },
      { ...VOWEL.a, pitch: 295, dur: 0.13 },
      { ...VOWEL.i, pitch: 335, dur: 0.13 },
      { ...VOWEL.o, pitch: 310, dur: 0.2 },
    ],
  },
  combo_10: {
    jpTexts: ['ぶつかり名人！最高だ！', 'お前が東京一のぶつかり男だ！'],
    rate: 1.18,
    pitch: 1.22,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 250, dur: 0.11 },
      { ...VOWEL.u, pitch: 285, dur: 0.1, fricative: true },
      { ...VOWEL.a, pitch: 355, dur: 0.24 },
    ],
  },
  combo_15: {
    jpTexts: ['伝説のぶつかり男！神ワザだ！', '無敵の東京駅制覇！'],
    rate: 1.2,
    pitch: 1.24,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 265, dur: 0.11, fricative: true },
      { ...VOWEL.i, pitch: 305, dur: 0.1 },
      { ...VOWEL.o, pitch: 355, dur: 0.15 },
      { ...VOWEL.a, pitch: 380, dur: 0.24 },
    ],
  },
  sumo_smash: {
    jpTexts: ['どすこい！力士ごと吹き飛ばせ！', 'ごっつぁんです！どすこい一発！'],
    rate: 1.1,
    pitch: 0.92,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 155, dur: 0.14 },
      { ...VOWEL.u, pitch: 175, dur: 0.11, fricative: true },
      { ...VOWEL.o, pitch: 210, dur: 0.16 },
      { ...VOWEL.i, pitch: 235, dur: 0.22 },
    ],
  },
  chikan_bust: {
    jpTexts: ['痴漢男、御用だ！', '見事確保！助かったぜ！'],
    rate: 1.16,
    pitch: 1.16,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 240, dur: 0.12 },
      { ...VOWEL.o, pitch: 295, dur: 0.14 },
      { ...VOWEL.u, pitch: 320, dur: 0.1 },
      { ...VOWEL.a, pitch: 350, dur: 0.22 },
    ],
  },
  fever_blast: {
    jpTexts: ['全力突撃！全員吹き飛べ！', '新幹線級の衝撃波だぜ！'],
    rate: 1.2,
    pitch: 1.22,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 265, dur: 0.12, fricative: true },
      { ...VOWEL.i, pitch: 315, dur: 0.1 },
      { ...VOWEL.a, pitch: 365, dur: 0.24 },
      { ...VOWEL.a, pitch: 400, dur: 0.22 },
    ],
  },
  kawaii_intro: {
    jpTexts: ['原宿女子高生、出発進行〜っ！', '遅刻しちゃう〜！みんな避けてねっ！'],
    rate: 1.2,
    pitch: 1.76,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 310, dur: 0.1 },
      { ...VOWEL.i, pitch: 350, dur: 0.12 },
      { ...VOWEL.u, pitch: 330, dur: 0.1 },
      { ...VOWEL.a, pitch: 380, dur: 0.2 },
    ],
  },
  kawaii_bump: {
    jpTexts: ['えいっ！かわい〜！', 'きゅんっ！ごめんね〜！', 'ぴょんっ！通してくださーい！'],
    rate: 1.22,
    pitch: 1.78,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 320, dur: 0.09 },
      { ...VOWEL.i, pitch: 360, dur: 0.12 },
      { ...VOWEL.a, pitch: 390, dur: 0.18 },
    ],
  },
  kawaii_danger: {
    jpTexts: ['きゃー！痴漢男いやーっ！', 'やだやだ！あっち行ってー！'],
    rate: 1.26,
    pitch: 1.84,
    duckSec: 1.0,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 360, dur: 0.12 },
      { ...VOWEL.a, pitch: 410, dur: 0.22 },
    ],
  },
  samurai_intro: {
    jpTexts: ['拙者、侍見参！道を開けい！', '名刀一閃、京都駅を駆け抜けるでござる！'],
    rate: 0.9,
    pitch: 0.58,
    duckSec: 1.4,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 185, dur: 0.13 },
      { ...VOWEL.a, pitch: 205, dur: 0.14 },
      { ...VOWEL.u, pitch: 175, dur: 0.14 },
      { ...VOWEL.o, pitch: 160, dur: 0.24 },
    ],
  },
  samurai_bump: {
    jpTexts: ['御免！', '喝っ！', 'そこを退けい！', '一閃でござる！'],
    rate: 0.94,
    pitch: 0.58,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 195, dur: 0.11 },
      { ...VOWEL.e, pitch: 175, dur: 0.18 },
    ],
  },
  samurai_slash: {
    jpTexts: ['三枚おろし一閃！！', '見よ！必殺三分割斬り！！', '真っぷたつでござる！！'],
    rate: 0.94,
    pitch: 0.58,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 185, dur: 0.11, fricative: true },
      { ...VOWEL.a, pitch: 210, dur: 0.14 },
      { ...VOWEL.o, pitch: 170, dur: 0.2 },
    ],
  },
  samurai_armor_break: {
    jpTexts: [
      'うわっ！鎧が飛んでふんどし丸見えでござる！！',
      'ちょんまげ恥ずかしっ！されど構わぬ！！',
      'ふんどし一丁でも剣豪なり！！',
    ],
    rate: 0.96,
    pitch: 0.62,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 180, dur: 0.12 },
      { ...VOWEL.a, pitch: 225, dur: 0.16 },
      { ...VOWEL.i, pitch: 190, dur: 0.22 },
    ],
  },
  samurai_deflect: {
    jpTexts: [
      '見切った！手裏剣も銃弾も斬り払う！！',
      '甘い甘い！刀で弾き返したぞ！！',
      '忍者も警官も無駄でござる！！',
    ],
    rate: 0.96,
    pitch: 0.6,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 205, dur: 0.1 },
      { ...VOWEL.i, pitch: 235, dur: 0.15 },
      { ...VOWEL.o, pitch: 180, dur: 0.2 },
    ],
  },
  drunk_bump: {
    jpTexts: ['うぃ〜っ！悪ぃ悪ぃ〜！', 'ヒック！どけどけ〜！', 'おっとっと…邪魔やで〜！'],
    rate: 0.8,
    pitch: 0.82,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.14 },
      { ...VOWEL.i, pitch: 195, dur: 0.15 },
      { ...VOWEL.o, pitch: 165, dur: 0.2 },
    ],
  },
  drunk_sake: {
    jpTexts: ['うぃ〜っ！もう一杯や！', 'ぷはーっ！酒がうまいぞ〜！', 'ヒック！生き返るわ〜！'],
    rate: 0.78,
    pitch: 0.82,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 170, dur: 0.13 },
      { ...VOWEL.a, pitch: 205, dur: 0.16 },
      { ...VOWEL.i, pitch: 225, dur: 0.2 },
    ],
  },
  drunk_spin: {
    jpTexts: ['うわぁ〜！目が回るぅ〜！', 'おっとっと…世界が回ってるで〜！'],
    rate: 0.76,
    pitch: 0.88,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 185, dur: 0.15 },
      { ...VOWEL.o, pitch: 160, dur: 0.15 },
      { ...VOWEL.u, pitch: 195, dur: 0.2 },
    ],
  },
  drunk_edge: {
    jpTexts: ['あっぶねぇ！線路落ちるーっ！', 'うわっ！ホームの端やぞー！'],
    rate: 0.92,
    pitch: 0.96,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 230, dur: 0.12 },
      { ...VOWEL.e, pitch: 265, dur: 0.2 },
    ],
  },
  drunk_intro_warn: {
    jpTexts: [
      'うぃ〜っ…飲み過ぎたわ…ホームの左右から線路に落ちたらあかんで…ベロベロや〜！',
    ],
    rate: 0.78,
    pitch: 0.8,
    duckSec: 3.4,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 165, dur: 0.18 },
      { ...VOWEL.i, pitch: 190, dur: 0.22 },
      { ...VOWEL.o, pitch: 170, dur: 0.16 },
      { ...VOWEL.a, pitch: 195, dur: 0.2 },
      { ...VOWEL.e, pitch: 155, dur: 0.24 },
      { ...VOWEL.o, pitch: 175, dur: 0.26 },
    ],
  },
  drunk_vomit: {
    jpTexts: [
      'ベロベロ〜…おえっぷ…飲み過ぎた〜！',
      'うぃ〜…ベロベロや〜…気持ちわりぃ〜…',
      'おえっぷ…ベロベロやぞ俺〜…',
    ],
    rate: 0.74,
    pitch: 0.78,
    duckSec: 2.2,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 165, dur: 0.15 },
      { ...VOWEL.o, pitch: 140, dur: 0.15 },
      { ...VOWEL.e, pitch: 175, dur: 0.16 },
      { ...VOWEL.o, pitch: 125, dur: 0.24 },
    ],
  },
  gaijin_bump: {
    jpTexts: ['どけーっ！突撃だぜ！', 'おうっ！吹っ飛べー！', '邪魔だぜ！俺の道だ！'],
    rate: 1.08,
    pitch: 0.76,
    duckSec: 0.85,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 190, dur: 0.11 },
      { ...VOWEL.e, pitch: 230, dur: 0.16 },
    ],
  },
  gaijin_gear_break: {
    jpTexts: ['防具が飛んだ！関係ねぇー！！', '兜が砕けても止まらねぇぜ！！'],
    rate: 1.08,
    pitch: 0.76,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 185, dur: 0.12 },
      { ...VOWEL.a, pitch: 235, dur: 0.16 },
      { ...VOWEL.e, pitch: 265, dur: 0.2 },
    ],
  },
  gaijin_rage: {
    jpTexts: ['最高だぜ！渋谷大爆発！！', 'うまい酒で力全開だぜ！！'],
    rate: 1.1,
    pitch: 0.78,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 195, dur: 0.13 },
      { ...VOWEL.e, pitch: 255, dur: 0.18 },
      { ...VOWEL.a, pitch: 285, dur: 0.22 },
    ],
  },
  gaijin_weed: {
    jpTexts: ['ふわぁ〜…世界がゆっくりだぜ〜…', '大跳躍いける気がするぜ〜…'],
    rate: 0.84,
    pitch: 0.78,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 165, dur: 0.16 },
      { ...VOWEL.a, pitch: 195, dur: 0.2 },
      { ...VOWEL.o, pitch: 175, dur: 0.22 },
    ],
  },
  gaijin_train_warn: {
    jpTexts: ['ヤバっ！山手線来るぞ！！', '電車だけは避けろー！！'],
    rate: 1.14,
    pitch: 0.88,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 235, dur: 0.11 },
      { ...VOWEL.a, pitch: 280, dur: 0.16 },
      { ...VOWEL.o, pitch: 315, dur: 0.18 },
    ],
  },
  gaijin_fumble_recover: {
    jpTexts: ['取り返したぜ！まだ終わらねぇ！', '好機奪回！まだまだ行くぜ！'],
    rate: 1.12,
    pitch: 0.82,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 215, dur: 0.1 },
      { ...VOWEL.i, pitch: 255, dur: 0.1 },
      { ...VOWEL.a, pitch: 295, dur: 0.14 },
      { ...VOWEL.o, pitch: 330, dur: 0.22 },
    ],
  },
  otaku_excited: {
    jpTexts: ['最高だぁー！！眩しすぎる！！', '神場面いただきー！！', '尊すぎて止まれねぇー！！'],
    rate: 1.24,
    pitch: 1.28,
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
    jpTexts: ['きゃー！すごーい！', 'やったー！かわい〜！', 'えへへっ！いい感じ〜！'],
    rate: 1.22,
    pitch: 1.76,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 300, dur: 0.1, fricative: true },
      { ...VOWEL.o, pitch: 350, dur: 0.13 },
      { ...VOWEL.i, pitch: 400, dur: 0.22 },
    ],
  },
  combo_5: {
    jpTexts: ['きらきら連続成功だよ〜！', '原宿乙女の大突進〜！', 'ぴょんぴょん止まらなーい！'],
    rate: 1.24,
    pitch: 1.8,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 315, dur: 0.1 },
      { ...VOWEL.a, pitch: 355, dur: 0.11 },
      { ...VOWEL.i, pitch: 390, dur: 0.12 },
      { ...VOWEL.a, pitch: 420, dur: 0.2 },
    ],
  },
  combo_8: {
    jpTexts: ['マジでかわいく無双〜！', 'みんな飛んでっちゃったー！きゃはっ！'],
    rate: 1.26,
    pitch: 1.82,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 325, dur: 0.1 },
      { ...VOWEL.i, pitch: 375, dur: 0.12 },
      { ...VOWEL.i, pitch: 415, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['原宿一のぶつかり娘だよっ！', 'きゅんきゅん最強女子高生〜！'],
    rate: 1.24,
    pitch: 1.84,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 330, dur: 0.1 },
      { ...VOWEL.a, pitch: 365, dur: 0.1 },
      { ...VOWEL.i, pitch: 410, dur: 0.14 },
      { ...VOWEL.i, pitch: 440, dur: 0.22 },
    ],
  },
  combo_15: {
    jpTexts: ['夢かわ無敵の伝説娘だよ〜！', '原宿の女神さま参上っ！'],
    rate: 1.26,
    pitch: 1.86,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 345, dur: 0.1 },
      { ...VOWEL.i, pitch: 390, dur: 0.12 },
      { ...VOWEL.o, pitch: 430, dur: 0.15 },
      { ...VOWEL.a, pitch: 460, dur: 0.24 },
    ],
  },
  sumo_smash: {
    jpTexts: ['お相撲さんもふっとばしちゃうよ〜！', 'どすこい！かわいすぎっ！'],
    rate: 1.22,
    pitch: 1.76,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 310, dur: 0.11 },
      { ...VOWEL.u, pitch: 350, dur: 0.11 },
      { ...VOWEL.i, pitch: 405, dur: 0.22 },
    ],
  },
  chikan_bust: {
    jpTexts: ['えいっ！悪い痴漢はやっつけたよ！', 'やったー！痴漢男を成敗っ！'],
    rate: 1.24,
    pitch: 1.82,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 330, dur: 0.1 },
      { ...VOWEL.i, pitch: 380, dur: 0.14 },
      { ...VOWEL.a, pitch: 425, dur: 0.2 },
    ],
  },
  fever_blast: {
    jpTexts: ['ときめき全開！きらきら爆発〜っ！', '夢かわ大暴走だよっ！'],
    rate: 1.26,
    pitch: 1.86,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 350, dur: 0.11, fricative: true },
      { ...VOWEL.a, pitch: 400, dur: 0.14 },
      { ...VOWEL.a, pitch: 450, dur: 0.24 },
    ],
  },
};

const SAMURAI_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['見事なり！三枚おろし連続斬り！', '首が飛んどるぞ！はっはっは！'],
    rate: 0.94,
    pitch: 0.58,
    duckSec: 1.0,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 185, dur: 0.12 },
      { ...VOWEL.o, pitch: 205, dur: 0.15 },
      { ...VOWEL.o, pitch: 170, dur: 0.22 },
    ],
  },
  combo_5: {
    jpTexts: ['京都駅が三分割だらけでござる！', '拙者の名刀、切れ味抜群なり！'],
    rate: 0.94,
    pitch: 0.56,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 185, dur: 0.12 },
      { ...VOWEL.a, pitch: 205, dur: 0.13 },
      { ...VOWEL.e, pitch: 170, dur: 0.22 },
    ],
  },
  combo_8: {
    jpTexts: ['忍者も警官もまとめて三枚おろし！！', '鎧がなくても無敵でござる！！'],
    rate: 0.96,
    pitch: 0.58,
    duckSec: 1.2,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 190, dur: 0.12, fricative: true },
      { ...VOWEL.u, pitch: 210, dur: 0.13 },
      { ...VOWEL.o, pitch: 175, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['天下無双！水玉ふんどし剣豪参上！！', '新幹線より速き神速抜刀なり！！'],
    rate: 0.94,
    pitch: 0.56,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 185, dur: 0.12 },
      { ...VOWEL.o, pitch: 215, dur: 0.14 },
      { ...VOWEL.o, pitch: 175, dur: 0.25 },
    ],
  },
  combo_15: {
    jpTexts: ['奥義・京都駅全員三枚おろし！！', 'ちょんまげ全開！伝説の侍なり！！'],
    rate: 0.96,
    pitch: 0.55,
    duckSec: 1.4,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 190, dur: 0.13 },
      { ...VOWEL.u, pitch: 220, dur: 0.13 },
      { ...VOWEL.i, pitch: 180, dur: 0.26 },
    ],
  },
  sumo_smash: {
    jpTexts: ['どすこい力士も三枚おろし！！', '大盛りちゃんこ三分割でござる！'],
    rate: 0.92,
    pitch: 0.56,
    duckSec: 1.2,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 180, dur: 0.13 },
      { ...VOWEL.a, pitch: 210, dur: 0.15 },
      { ...VOWEL.i, pitch: 170, dur: 0.24 },
    ],
  },
  chikan_bust: {
    jpTexts: ['無礼者！痴漢成敗いたす！！', '御用でござる！覚悟せよ！！'],
    rate: 0.92,
    pitch: 0.56,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 185, dur: 0.12 },
      { ...VOWEL.e, pitch: 210, dur: 0.14 },
      { ...VOWEL.a, pitch: 175, dur: 0.24 },
    ],
  },
  fever_blast: {
    jpTexts: ['秘剣・疾風三分割奥義！！', '全員一刀両断でござる！！'],
    rate: 0.96,
    pitch: 0.56,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 195, dur: 0.12, fricative: true },
      { ...VOWEL.e, pitch: 220, dur: 0.22 },
      { ...VOWEL.a, pitch: 180, dur: 0.24 },
    ],
  },
};

const DRUNK_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['うぃ〜っ！悪ぃ悪ぃ〜！', 'ヒック！絶好調やで〜！'],
    rate: 0.8,
    pitch: 0.82,
    duckSec: 0.95,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 170, dur: 0.14 },
      { ...VOWEL.i, pitch: 205, dur: 0.15 },
      { ...VOWEL.o, pitch: 175, dur: 0.2 },
    ],
  },
  combo_5: {
    jpTexts: ['千鳥足でも止まらへんで〜！', '道頓堀バンザイ！ヒック！'],
    rate: 0.82,
    pitch: 0.84,
    duckSec: 1.1,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 180, dur: 0.14 },
      { ...VOWEL.a, pitch: 210, dur: 0.15 },
      { ...VOWEL.i, pitch: 225, dur: 0.22 },
    ],
  },
  combo_8: {
    jpTexts: ['酔拳炸裂！大阪無双や〜！', 'うぃ〜っ！全部俺の道やで〜！'],
    rate: 0.82,
    pitch: 0.86,
    duckSec: 1.2,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 185, dur: 0.13 },
      { ...VOWEL.a, pitch: 220, dur: 0.16 },
      { ...VOWEL.a, pitch: 235, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['酔いどれ課長！終電乗るで〜！', 'なんば一番の酔っぱらいや〜！'],
    rate: 0.8,
    pitch: 0.8,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 175, dur: 0.15 },
      { ...VOWEL.a, pitch: 215, dur: 0.15 },
      { ...VOWEL.o, pitch: 230, dur: 0.22 },
    ],
  },
  combo_15: {
    jpTexts: ['伝説の大虎・千鳥足やで〜！', '酒の力全開！無敵やで〜！！'],
    rate: 0.82,
    pitch: 0.84,
    duckSec: 1.4,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 190, dur: 0.14 },
      { ...VOWEL.e, pitch: 230, dur: 0.15 },
      { ...VOWEL.o, pitch: 250, dur: 0.25 },
    ],
  },
  sumo_smash: {
    jpTexts: ['お相撲さんと一杯やりてぇな〜！', 'どすこい乾杯や〜！！'],
    rate: 0.78,
    pitch: 0.8,
    duckSec: 1.2,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 165, dur: 0.14 },
      { ...VOWEL.a, pitch: 200, dur: 0.16 },
      { ...VOWEL.i, pitch: 220, dur: 0.22 },
    ],
  },
  chikan_bust: {
    jpTexts: ['痴漢は許さん！酔っぱらい鉄拳や〜！', 'うぃ〜っ！悪い奴は成敗やで〜！'],
    rate: 0.82,
    pitch: 0.84,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.14 },
      { ...VOWEL.a, pitch: 210, dur: 0.16 },
      { ...VOWEL.a, pitch: 235, dur: 0.2 },
    ],
  },
  fever_blast: {
    jpTexts: ['酔拳・熱燗大暴走や〜！！', '大吟醸の衝撃波やで〜！'],
    rate: 0.84,
    pitch: 0.86,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 190, dur: 0.13 },
      { ...VOWEL.a, pitch: 235, dur: 0.17 },
      { ...VOWEL.a, pitch: 255, dur: 0.24 },
    ],
  },
};

const GAIJIN_OVERRIDES: Partial<Record<VoiceMilestoneId, VoiceClipDef>> = {
  combo_3: {
    jpTexts: ['いくぜ！渋谷大突破！', '最高だぜ！誰も止められねぇ！'],
    rate: 1.08,
    pitch: 0.74,
    duckSec: 0.9,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 180, dur: 0.12 },
      { ...VOWEL.o, pitch: 220, dur: 0.14 },
      { ...VOWEL.a, pitch: 255, dur: 0.2 },
    ],
  },
  combo_5: {
    jpTexts: ['渋谷大爆発！突っ走るぜ！！', 'スクランブル交差点ぶっ飛ばすぜ！'],
    rate: 1.1,
    pitch: 0.74,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 190, dur: 0.12 },
      { ...VOWEL.i, pitch: 235, dur: 0.14 },
      { ...VOWEL.u, pitch: 265, dur: 0.22 },
    ],
  },
  combo_8: {
    jpTexts: ['無敵の突撃！渋谷駅突入！！', 'よっしゃあ！力全開だぜ！'],
    rate: 1.12,
    pitch: 0.76,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 195, dur: 0.12 },
      { ...VOWEL.e, pitch: 245, dur: 0.15 },
      { ...VOWEL.a, pitch: 280, dur: 0.22 },
    ],
  },
  combo_10: {
    jpTexts: ['渋谷最強の怪力突進だぜ！！', '伝説の異国戦士無双だぜ！！'],
    rate: 1.1,
    pitch: 0.72,
    duckSec: 1.25,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 185, dur: 0.12 },
      { ...VOWEL.a, pitch: 240, dur: 0.14 },
      { ...VOWEL.o, pitch: 285, dur: 0.24 },
    ],
  },
  combo_15: {
    jpTexts: ['神話級の怪力突進だぜ！！', '電車以外、誰にも止められねぇー！！'],
    rate: 1.12,
    pitch: 0.72,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 200, dur: 0.12 },
      { ...VOWEL.i, pitch: 255, dur: 0.14 },
      { ...VOWEL.a, pitch: 300, dur: 0.26 },
    ],
  },
  sumo_smash: {
    jpTexts: ['お相撲さんと力比べ！俺の勝ちだぜ！！', 'すごい体当たりだ！どすこーい！！'],
    rate: 1.08,
    pitch: 0.72,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.13 },
      { ...VOWEL.o, pitch: 220, dur: 0.15 },
      { ...VOWEL.i, pitch: 260, dur: 0.22 },
    ],
  },
  chikan_bust: {
    jpTexts: ['痴漢を吹っ飛ばせ！正義の突進だぜ！', '悪者はおしまいだ！'],
    rate: 1.1,
    pitch: 0.74,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 195, dur: 0.12 },
      { ...VOWEL.a, pitch: 245, dur: 0.15 },
      { ...VOWEL.e, pitch: 275, dur: 0.22 },
    ],
  },
  fever_blast: {
    jpTexts: ['全力突破の大衝撃！！', '渋谷地下ホーム大暴走だぜ！！'],
    rate: 1.12,
    pitch: 0.76,
    duckSec: 1.3,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 200, dur: 0.12 },
      { ...VOWEL.e, pitch: 255, dur: 0.16 },
      { ...VOWEL.a, pitch: 295, dur: 0.24 },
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

  public getPersona(): VoicePersona {
    return this.persona;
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
      jaVoices.find((v) => /nanami|kyoko|haruka|ayumi|sayaka|o-ren|female/i.test(v.name)) ||
      jaVoices[0];
    this.jaMaleVoice =
      jaVoices.find((v) => /otoya|keita|ichiro|hattori|male/i.test(v.name)) ||
      jaVoices[jaVoices.length > 1 ? jaVoices.length - 1 : 0];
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
          utter.lang = 'ja-JP';
          // Add subtle organic tipsy pitch/speed wobble for Drunk Salaryman
          if (this.persona === 'drunk') {
            utter.rate = Math.max(0.66, clip.rate + (Math.random() - 0.5) * 0.08);
            utter.pitch = Math.max(0.65, clip.pitch + (Math.random() - 0.5) * 0.14);
          } else {
            utter.rate = clip.rate;
            utter.pitch = clip.pitch;
          }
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
              this.playFormantShout(clip.fallbackSyllables, this.persona);
            }
          };

          if (this.fallbackTimer !== null) {
            window.clearTimeout(this.fallbackTimer);
          }
          this.fallbackTimer = window.setTimeout(() => {
            this.fallbackTimer = null;
            if (!started) {
              this.playFormantShout(clip.fallbackSyllables, this.persona);
            }
          }, 180);

          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall through to synthesized Japanese arcade formant shout
        }
      }
    }

    this.playFormantShout(clip.fallbackSyllables, this.persona);
  }

  public playDrunkIntroWarning(): void {
    this.playForcedMaleLine('drunk_intro_warn', 'drunk');
  }

  public playDrunkVomitLine(): void {
    this.playForcedMaleLine('drunk_vomit', 'drunk');
  }

  private playForcedMaleLine(id: VoiceMilestoneId, personaOverride: VoicePersona): void {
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
          utter.lang = 'ja-JP';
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
              this.playFormantShout(clip.fallbackSyllables, personaOverride);
            }
          };

          if (this.fallbackTimer !== null) {
            window.clearTimeout(this.fallbackTimer);
          }
          this.fallbackTimer = window.setTimeout(() => {
            this.fallbackTimer = null;
            if (!started) {
              this.playFormantShout(clip.fallbackSyllables, personaOverride);
            }
          }, 220);

          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fall through to synthesized formant voice
        }
      }
    }

    this.playFormantShout(clip.fallbackSyllables, personaOverride);
  }

  private playFormantShout(
    syllables: SyllableSpec[],
    persona: VoicePersona
  ): void {
    const target = soundEngine.getVoiceAudioTarget();
    if (!target) return;
    const { ctx, gain, volume } = target;
    if (volume <= 0.01) return;

    const pitchScale =
      persona === 'kawaii'
        ? 1.48
        : persona === 'samurai'
          ? 0.58
          : persona === 'drunk'
            ? 0.74
            : persona === 'gaijin'
              ? 0.68
              : 1.0;

    const formantScale =
      persona === 'kawaii'
        ? 1.18
        : persona === 'samurai'
          ? 0.8
          : persona === 'drunk'
            ? 0.91
            : persona === 'gaijin'
              ? 0.88
              : 1.0;

    const durScale =
      persona === 'drunk'
        ? 1.24
        : persona === 'samurai'
          ? 1.12
          : persona === 'kawaii'
            ? 0.9
            : 1.0;

    let cursor = ctx.currentTime + 0.02;

    // Dramatic Edo Samurai hyoshigi wooden clapper cue on onset so Samurai lines are unmistakable
    if (persona === 'samurai') {
      const clack = ctx.createOscillator();
      const clackGain = ctx.createGain();
      clack.type = 'triangle';
      clack.frequency.setValueAtTime(1420, cursor);
      clack.frequency.exponentialRampToValueAtTime(760, cursor + 0.032);
      clackGain.gain.setValueAtTime(0.001, cursor);
      clackGain.gain.linearRampToValueAtTime(0.16, cursor + 0.004);
      clackGain.gain.exponentialRampToValueAtTime(0.001, cursor + 0.045);
      clack.connect(clackGain);
      clackGain.connect(gain);
      clack.start(cursor);
      clack.stop(cursor + 0.05);
      cursor += 0.018;
    }

    for (let idx = 0; idx < syllables.length; idx++) {
      const syl = syllables[idx];
      const dur = syl.dur * durScale;
      const start = cursor;
      const end = start + dur;

      const basePitch = Math.max(82, Math.min(680, syl.pitch * pitchScale));
      const endPitch =
        persona === 'samurai'
          ? basePitch * 0.86 // Heavy commanding samurai drop
          : persona === 'drunk'
            ? basePitch * 0.82 // Slurred downward sag
            : persona === 'kawaii'
              ? basePitch * 1.18 // Bright bubbly upward inflection
              : basePitch * 1.08;

      const osc = ctx.createOscillator();
      osc.type = persona === 'kawaii' ? 'sawtooth' : 'sawtooth';
      osc.frequency.setValueAtTime(basePitch, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(70, endPitch), end);

      // Drunken pitch wobble LFO
      let lfo: OscillatorNode | null = null;
      if (persona === 'drunk') {
        lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 5.4;
        lfoGain.gain.value = 14;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(start);
        lfo.stop(end + 0.02);
      }

      // Samurai chest sub-octave support for deep gravelly resonance
      let subOsc: OscillatorNode | null = null;
      if (persona === 'samurai' || persona === 'gaijin') {
        subOsc = ctx.createOscillator();
        const subGain = ctx.createGain();
        subOsc.type = 'triangle';
        subOsc.frequency.setValueAtTime(basePitch * 0.5, start);
        subOsc.frequency.exponentialRampToValueAtTime(Math.max(42, endPitch * 0.5), end);
        subGain.gain.setValueAtTime(0.001, start);
        subGain.gain.linearRampToValueAtTime(persona === 'samurai' ? 0.24 : 0.16, start + 0.02);
        subGain.gain.exponentialRampToValueAtTime(0.001, end);
        subOsc.connect(subGain);
        subGain.connect(gain);
        subOsc.start(start);
        subOsc.stop(end + 0.015);
      }

      const sylGain = ctx.createGain();
      sylGain.gain.setValueAtTime(0.001, start);
      sylGain.gain.linearRampToValueAtTime(0.32, start + 0.02);
      sylGain.gain.setValueAtTime(0.28, Math.max(start + 0.02, end - 0.035));
      sylGain.gain.exponentialRampToValueAtTime(0.001, end);

      const formants: [number, number, number][] = [
        [syl.f1 * formantScale, 6.5, 0.56],
        [syl.f2 * formantScale, 8.0, 0.35],
        [syl.f3 * formantScale, 9.5, 0.16],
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
        hp.frequency.value = persona === 'kawaii' ? 4200 : persona === 'samurai' ? 2600 : 3400;
        const ng = ctx.createGain();
        ng.gain.value = 0.14;
        noise.connect(hp);
        hp.connect(ng);
        ng.connect(gain);
        noise.start(start);
      }

      cursor = end + (persona === 'drunk' ? 0.032 : 0.015);
    }
  }
}

export const voiceOverEngine = new VoiceOverEngine();
