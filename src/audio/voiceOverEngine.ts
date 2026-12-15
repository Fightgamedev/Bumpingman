import { soundEngine } from './soundEngine';

export type VoicePersona = 'default' | 'kawaii' | 'samurai' | 'drunk' | 'gaijin';

export type VoiceMilestoneId =
  | 'default_intro'
  | 'default_bump'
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
  | 'gaijin_intro'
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
  default_intro: {
    jpTexts: [
      'おっす！東京駅の肩こり整体師、出動だぜ！',
      '俺じゃない、重力が勝手にぶつかるんだ！',
      '満員電車ダイエット、ただいま開始っ！',
    ],
    rate: 1.14,
    pitch: 1.12,
    duckSec: 1.65,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 215, dur: 0.1 },
      { ...VOWEL.u, pitch: 255, dur: 0.11, fricative: true },
      { ...VOWEL.a, pitch: 295, dur: 0.12 },
      { ...VOWEL.i, pitch: 330, dur: 0.16 },
      { ...VOWEL.e, pitch: 280, dur: 0.18 },
    ],
  },
  default_bump: {
    jpTexts: [
      'すいません、肩が勝手に！',
      '俺じゃない！風が吹いたんだ！',
      'はい、整体一発サービス！',
      'あちゃー、重力強すぎっ！',
      'ごめん、鳩のせいだぜ！',
    ],
    rate: 1.18,
    pitch: 1.15,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 225, dur: 0.09, fricative: true },
      { ...VOWEL.i, pitch: 270, dur: 0.1 },
      { ...VOWEL.a, pitch: 320, dur: 0.13 },
      { ...VOWEL.e, pitch: 285, dur: 0.15 },
    ],
  },
  combo_3: {
    jpTexts: [
      'よっしゃあ！肩こりスッキリ！',
      'おっと、手がすべって三連発！',
      '全部、地球の自転のせいだぜ！',
    ],
    rate: 1.18,
    pitch: 1.18,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 235, dur: 0.1 },
      { ...VOWEL.a, pitch: 285, dur: 0.12 },
      { ...VOWEL.i, pitch: 335, dur: 0.14 },
      { ...VOWEL.a, pitch: 365, dur: 0.18 },
    ],
  },
  combo_5: {
    jpTexts: [
      '東京駅ボウリング、ストライクだぜ！',
      '会社遅刻しそうだけど止まらねーっ！',
      '社長！これも業務です！',
    ],
    rate: 1.18,
    pitch: 1.2,
    duckSec: 1.35,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 245, dur: 0.11 },
      { ...VOWEL.u, pitch: 275, dur: 0.1 },
      { ...VOWEL.o, pitch: 320, dur: 0.13 },
      { ...VOWEL.i, pitch: 360, dur: 0.18 },
    ],
  },
  combo_8: {
    jpTexts: [
      '誰が俺の肩にバネ入れたんだよ！',
      '朝の通勤ラッシュ、俺が優勝だぜ！',
      '駅長さん、俺にグリーン車ください！',
    ],
    rate: 1.2,
    pitch: 1.22,
    duckSec: 1.4,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 260, dur: 0.11 },
      { ...VOWEL.a, pitch: 305, dur: 0.12 },
      { ...VOWEL.i, pitch: 350, dur: 0.13 },
      { ...VOWEL.o, pitch: 325, dur: 0.2 },
    ],
  },
  combo_10: {
    jpTexts: [
      '東京一の肩パン王、ここに爆誕！',
      'ママ見てるかー！俺、有名人だぞー！',
      'ぶつかり人間国宝に申請だぜ！',
    ],
    rate: 1.2,
    pitch: 1.24,
    duckSec: 1.5,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 265, dur: 0.11 },
      { ...VOWEL.u, pitch: 300, dur: 0.1, fricative: true },
      { ...VOWEL.o, pitch: 345, dur: 0.13 },
      { ...VOWEL.a, pitch: 380, dur: 0.22 },
    ],
  },
  combo_15: {
    jpTexts: [
      '伝説の肩こりバスター！全員成仏！',
      'もう俺が山手線の先頭車両だぜ！',
      'ノーベル物理賞、もらいにいくぜー！',
    ],
    rate: 1.2,
    pitch: 1.26,
    duckSec: 1.6,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 275, dur: 0.11, fricative: true },
      { ...VOWEL.i, pitch: 315, dur: 0.1 },
      { ...VOWEL.o, pitch: 365, dur: 0.14 },
      { ...VOWEL.a, pitch: 405, dur: 0.22 },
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
    jpTexts: [
      'きゃはっ！遅刻だもん、青春タックルいくよ〜！',
      'タピオカ落としたから全員アウトね〜！',
      'かわいくぶつかれば全部セーフっしょ〜！',
    ],
    rate: 1.2,
    pitch: 1.72,
    duckSec: 1.55,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 325, dur: 0.1 },
      { ...VOWEL.i, pitch: 370, dur: 0.11 },
      { ...VOWEL.u, pitch: 350, dur: 0.1 },
      { ...VOWEL.a, pitch: 410, dur: 0.19 },
    ],
  },
  kawaii_bump: {
    jpTexts: [
      'えいっ！これぞ乙女パワーっ！',
      'ごめんね〜、かわいく吹っ飛んで！',
      'ぴょんっ！校則違反じゃな〜い！',
      'きゃはっ！肩がツンデレっ！',
    ],
    rate: 1.22,
    pitch: 1.76,
    duckSec: 1.0,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 335, dur: 0.09 },
      { ...VOWEL.i, pitch: 380, dur: 0.12 },
      { ...VOWEL.a, pitch: 420, dur: 0.17 },
    ],
  },
  kawaii_danger: {
    jpTexts: ['きゃー！警察呼ぶよぉーっ！', 'キモッ！三メートル離れてー！'],
    rate: 1.26,
    pitch: 1.84,
    duckSec: 1.1,
    fallbackSyllables: [
      { ...VOWEL.i, pitch: 375, dur: 0.12 },
      { ...VOWEL.a, pitch: 435, dur: 0.22 },
    ],
  },
  samurai_intro: {
    jpTexts: [
      '拙者、定時退社の侍でござる！道を開けい！',
      '京都駅で三枚おろし、お一ついかがかな！',
      'ふんどしの通気性、今日も最高でござる！',
    ],
    rate: 0.94,
    pitch: 0.62,
    duckSec: 1.7,
    fallbackSyllables: [
      { ...VOWEL.e, pitch: 185, dur: 0.12 },
      { ...VOWEL.a, pitch: 215, dur: 0.13 },
      { ...VOWEL.u, pitch: 180, dur: 0.13 },
      { ...VOWEL.o, pitch: 165, dur: 0.22 },
    ],
  },
  samurai_bump: {
    jpTexts: [
      '御免！領収書は幕府宛で！',
      'そこを退けい！魚屋の弟子だ！',
      '切腹より先に退社でござる！',
      '喝っ！姿勢が悪いぞ！',
    ],
    rate: 0.96,
    pitch: 0.62,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 195, dur: 0.11 },
      { ...VOWEL.e, pitch: 215, dur: 0.12 },
      { ...VOWEL.o, pitch: 170, dur: 0.18 },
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
    jpTexts: [
      'うぃ〜っ！領収書は神様に回せや！',
      'ヒック！課長ちゃうで、酔拳の師匠や！',
      'おっとっと…地面が揺れとるだけやで〜！',
      'すんまへん、足が勝手にダンスしてもうた〜！',
    ],
    rate: 0.84,
    pitch: 0.84,
    duckSec: 1.15,
    fallbackSyllables: [
      { ...VOWEL.u, pitch: 175, dur: 0.13 },
      { ...VOWEL.i, pitch: 205, dur: 0.14 },
      { ...VOWEL.o, pitch: 165, dur: 0.18 },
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
  gaijin_intro: {
    jpTexts: [
      'ハロー東京！肩パッド最強ダゼ！',
      'スクランブル交差点、タッチダウンーッ！',
      'ラーメン大好き！でもタックルもっと大好き！',
    ],
    rate: 1.08,
    pitch: 0.78,
    duckSec: 1.55,
    fallbackSyllables: [
      { ...VOWEL.a, pitch: 195, dur: 0.1 },
      { ...VOWEL.o, pitch: 245, dur: 0.13 },
      { ...VOWEL.e, pitch: 265, dur: 0.14 },
      { ...VOWEL.a, pitch: 295, dur: 0.19 },
    ],
  },
  gaijin_bump: {
    jpTexts: [
      'オーマイガー！吹っ飛べー！',
      'タッチダウン！日本の肩、柔らかーい！',
      'スミマセーン！止まらないダゼ！',
      'スーパーボウル、ここ渋谷デース！',
    ],
    rate: 1.1,
    pitch: 0.78,
    duckSec: 1.05,
    fallbackSyllables: [
      { ...VOWEL.o, pitch: 195, dur: 0.1 },
      { ...VOWEL.a, pitch: 255, dur: 0.12 },
      { ...VOWEL.e, pitch: 240, dur: 0.15 },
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
  private volume = 1.0;
  private persona: VoicePersona = 'default';
  private jaVoice: SpeechSynthesisVoice | null = null;
  private jaFemaleVoice: SpeechSynthesisVoice | null = null;
  private jaMaleVoice: SpeechSynthesisVoice | null = null;
  private voicesBound = false;
  private lastPlayedAt = 0;
  private speakingUntilMs = 0;
  private fallbackTimer: number | null = null;
  private speakDelayTimer: number | null = null;
  // Retain active utterance reference so Chromium/Electron/Android WebView never GC it mid-line.
  private activeUtterance: SpeechSynthesisUtterance | null = null;

  public unlock(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore resume errors
    }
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

  public isHeroSpeaking(): boolean {
    const now = performance.now();
    if (now < this.speakingUntilMs) return true;
    return false;
  }

  private refreshJapaneseVoice(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    // Normalize ja_JP (Android WebView) and ja-JP (desktop browsers).
    const jaVoices = voices.filter((v) =>
      v.lang.replace('_', '-').toLowerCase().startsWith('ja')
    );
    if (jaVoices.length === 0) {
      this.jaVoice = null;
      this.jaFemaleVoice = null;
      this.jaMaleVoice = null;
      return;
    }

    this.jaFemaleVoice =
      jaVoices.find((v) => /nanami|kyoko|haruka|ayumi|sayaka|o-ren|mizuki|female/i.test(v.name)) ||
      jaVoices[0];
    this.jaMaleVoice =
      jaVoices.find((v) => /otoya|keita|ichiro|hattori|takumi|male/i.test(v.name)) ||
      jaVoices[jaVoices.length > 1 ? jaVoices.length - 1 : 0];
    this.jaVoice =
      jaVoices.find((v) => /google|nanami|kyoko|otoya|haruka|keita/i.test(v.name)) ||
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
    if (this.speakDelayTimer !== null) {
      window.clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
    }
    this.activeUtterance = null;
    this.speakingUntilMs = 0;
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

  private speakClip(
    clip: VoiceClipDef,
    persona: VoicePersona,
    forceMale = false,
    bypassEnabledCheck = false
  ): string {
    soundEngine.duckForVoiceOver(clip.duckSec, true);
    this.speakingUntilMs = performance.now() + Math.max(700, clip.duckSec * 900);
    const chosenLine =
      clip.jpTexts[Math.floor(Math.random() * clip.jpTexts.length)];

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshJapaneseVoice();
      const activeVoice = forceMale
        ? this.jaMaleVoice || this.jaVoice
        : persona === 'kawaii'
          ? this.jaFemaleVoice
          : persona === 'samurai' || persona === 'drunk' || persona === 'gaijin'
            ? this.jaMaleVoice
            : this.jaVoice;

      if (activeVoice) {
        if (this.fallbackTimer !== null) {
          window.clearTimeout(this.fallbackTimer);
          this.fallbackTimer = null;
        }
        if (this.speakDelayTimer !== null) {
          window.clearTimeout(this.speakDelayTimer);
          this.speakDelayTimer = null;
        }

        const synth = window.speechSynthesis;
        const needCancel = synth.speaking || synth.pending;
        if (needCancel) {
          try {
            synth.cancel();
          } catch {
            // ignore
          }
        }

        const triggerSpeak = () => {
          this.speakDelayTimer = null;
          if ((!bypassEnabledCheck && !this.enabled) || this.volume <= 0.01) return;
          try {
            if (synth.paused) synth.resume();
            const utter = new SpeechSynthesisUtterance(chosenLine);
            utter.voice = activeVoice;
            utter.lang = 'ja-JP';
            if (persona === 'drunk') {
              utter.rate = Math.max(0.7, clip.rate + (Math.random() - 0.5) * 0.08);
              utter.pitch = Math.max(0.68, clip.pitch + (Math.random() - 0.5) * 0.14);
            } else {
              utter.rate = clip.rate;
              utter.pitch = clip.pitch;
            }
            // Always play hero TTS at strong clarity volume.
            utter.volume = Math.max(0.05, Math.min(1, this.volume));

            let started = false;
            this.activeUtterance = utter;

            utter.onstart = () => {
              started = true;
              if (this.fallbackTimer !== null) {
                window.clearTimeout(this.fallbackTimer);
                this.fallbackTimer = null;
              }
            };
            utter.onend = () => {
              if (this.activeUtterance === utter) this.activeUtterance = null;
              this.speakingUntilMs = Math.min(this.speakingUntilMs, performance.now() + 80);
            };
            utter.onerror = () => {
              if (this.activeUtterance === utter) this.activeUtterance = null;
              if (!started) {
                this.playFormantShout(clip.fallbackSyllables, persona);
              }
            };

            this.fallbackTimer = window.setTimeout(() => {
              this.fallbackTimer = null;
              if (!started) {
                this.activeUtterance = null;
                this.playFormantShout(clip.fallbackSyllables, persona);
              }
            }, 550);

            synth.speak(utter);
          } catch {
            this.activeUtterance = null;
            this.playFormantShout(clip.fallbackSyllables, persona);
          }
        };

        // Never call cancel() + speak() in the exact same tick on Chromium/Electron/Android WebView.
        if (needCancel) {
          this.speakDelayTimer = window.setTimeout(triggerSpeak, 45);
        } else {
          triggerSpeak();
        }
        return chosenLine;
      }
    }

    this.playFormantShout(clip.fallbackSyllables, persona);
    return chosenLine;
  }

  public playMilestone(id: VoiceMilestoneId): void {
    if (!this.enabled || this.volume <= 0.01) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPlayedAt < 340) return;
    this.lastPlayedAt = nowMs;
    const clip = this.getClip(id);
    this.speakClip(clip, this.persona, false);
  }

  public previewVoice(persona: VoicePersona = this.persona): string {
    soundEngine.unlock();
    this.unlock();
    if (this.volume <= 0.01) return '';
    const prevPersona = this.persona;
    this.persona = persona;
    const clipId: VoiceMilestoneId =
      persona === 'kawaii'
        ? 'kawaii_intro'
        : persona === 'samurai'
          ? 'samurai_intro'
          : persona === 'drunk'
            ? 'drunk_bump'
            : persona === 'gaijin'
              ? 'gaijin_intro'
              : 'default_intro';
    this.lastPlayedAt = performance.now();
    const spoken = this.speakClip(
      this.getClip(clipId),
      persona,
      persona === 'drunk',
      true
    );
    this.persona = prevPersona;
    return spoken;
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
    this.speakClip(clip, personaOverride, true);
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
      sylGain.gain.linearRampToValueAtTime(0.88, start + 0.016);
      sylGain.gain.setValueAtTime(0.76, Math.max(start + 0.016, end - 0.03));
      sylGain.gain.exponentialRampToValueAtTime(0.001, end);

      const formants: [number, number, number][] = [
        [syl.f1 * formantScale, 5.2, 0.72],
        [syl.f2 * formantScale, 6.5, 0.48],
        [syl.f3 * formantScale, 8.0, 0.24],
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

      // Warm direct fundamental blend so synthesized arcade voices sound full and unmistakable
      const coreGain = ctx.createGain();
      coreGain.gain.value = 0.22;
      osc.connect(coreGain);
      coreGain.connect(sylGain);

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
        ng.gain.value = 0.34;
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
