import { NpcArchetype } from '../types/game';

export interface DialogueLine {
  jp: string;
  gloss: string;
}

interface ArchetypeDialoguePool {
  near: DialogueLine[];
  bump: DialogueLine[];
}

export const NPC_DIALOGUE: Record<NpcArchetype, ArchetypeDialoguePool> = {
  salaryman: {
    near: [
      { jp: '次の会議、間に合うかな…', gloss: 'Will I make the meeting...' },
      { jp: 'Suicaどこに入れたっけ…', gloss: 'Where did I put my Suica?' },
      { jp: '山手線、混んでるな…', gloss: 'Yamanote Line is packed...' },
    ],
    bump: [
      { jp: 'うわっ！スーツがっ！', gloss: 'Whoa! My suit!' },
      { jp: 'ちょっ、書類がー！', gloss: 'Hey, my papers!' },
      { jp: 'イタタ…見て歩けよ！', gloss: 'Ow! Watch where you go!' },
    ],
  },
  headphone_guy: {
    near: [
      { jp: '♪ ノリノリ〜 ♪', gloss: 'Vibing to beats~' },
      { jp: 'えっ、この曲神じゃん', gloss: 'Yo, this track slaps...' },
      { jp: '音量MAXで聞こえね〜', gloss: "Volume max, can't hear..." },
    ],
    bump: [
      { jp: 'うぉっ！ヘッドホンが！', gloss: 'Whoa! My headphones!' },
      { jp: 'えっ！？何があった！？', gloss: 'Huh?! What happened?!' },
      { jp: 'スマホ落ちるーっ！！', gloss: 'My phone is flying!!' },
    ],
  },
  tourist: {
    near: [
      { jp: '新幹線どっちですか…？', gloss: 'Which way to Shinkansen?' },
      { jp: '東京駅、迷路みたい〜！', gloss: 'Tokyo Station is a maze!' },
      { jp: '記念に写真撮りたいな〜', gloss: 'Want to take a photo~' },
    ],
    bump: [
      { jp: 'キャー！スーツケースが！', gloss: 'Whoa! My suitcase!' },
      { jp: 'ナニ！？ビックリした！', gloss: 'WHAT?! You scared me!' },
      { jp: 'お土産が崩れるー！', gloss: 'My souvenirs!!' },
    ],
  },
  sleeping_salaryman: {
    near: [
      { jp: 'Zzz…あと5分…Zzz', gloss: 'Zzz... 5 more mins...' },
      { jp: 'むにゃ…終電どこ…', gloss: 'Mumble... last train...' },
      { jp: 'ふぁ〜…徹夜明けキツ…', gloss: 'Yawn... pulled an all-nighter...' },
    ],
    bump: [
      { jp: 'ハッ！？ここはどこ！？', gloss: 'GAH?! Where am I?!' },
      { jp: 'うわっ！起きた起きた！！', gloss: "Whoa! I'm awake!!" },
      { jp: '夢じゃなかったー！！', gloss: "Wasn't a dream!!" },
    ],
  },
  sumo: {
    near: [
      { jp: 'どすこい…腹減ったな', gloss: 'Dosukoi... getting hungry' },
      { jp: 'ちゃんこ鍋の時間だぞ', gloss: 'Time for chanko stew!' },
      { jp: '両国まで急ぐごわす！', gloss: 'Heading to Ryogoku!' },
    ],
    bump: [
      { jp: 'どすこーい！！', gloss: 'DOSUKOI!!' },
      { jp: 'おおっ！？気合入っとるな！', gloss: 'Oh?! Nice tackle!' },
      { jp: 'ぶつかり稽古か！？', gloss: 'Practice bout?!' },
    ],
  },
  ramen_customer: {
    near: [
      { jp: '熱々のラーメン最高〜！', gloss: 'Piping hot ramen~!' },
      { jp: 'こぼさないようにっと…', gloss: "Don't spill the broth..." },
      { jp: 'チャーシュー増しだぜ！', gloss: 'Extra chashu pork!' },
    ],
    bump: [
      { jp: 'あちちっ！ラーメンがー！', gloss: 'Hot! My ramen bowl!!' },
      { jp: 'スープ飛んだーっ！！', gloss: 'Soup everywhere!!' },
      { jp: '麺が宙に舞ったー！', gloss: 'Noodles flying!!' },
    ],
  },
  chikan_otoko: {
    near: [
      { jp: 'げっ、バレたか！？', gloss: 'Yikes, spotted?!' },
      { jp: 'こっそり逃げなきゃ…！', gloss: 'Gotta sneak away...!' },
      { jp: '人混みに紛れろ…ヒヒッ', gloss: 'Blend into the crowd...' },
    ],
    bump: [
      { jp: 'ぎゃあああ！成敗されたー！', gloss: 'Gyaaaah! Justice served!' },
      { jp: '許してくれーっ！！', gloss: 'Forgive meee!!' },
      { jp: '正義のタックル痛ぇー！！', gloss: 'That justice tackle hurt!!' },
    ],
  },
  schoolgirl: {
    near: [
      { jp: 'テストやばいかも〜…', gloss: 'That test was tough...' },
      { jp: '部活遅れちゃうよー！', gloss: 'Late for club practice!' },
      { jp: '電車まだかな〜？', gloss: 'Is the train here yet?' },
    ],
    bump: [
      { jp: 'きゃっ！危ないってば！', gloss: 'Hey! Watch out!!' },
      { jp: 'ちょっと！痛いんですけど！', gloss: 'Ow! Seriously?!' },
      { jp: '先生に言いつけるよ！？', gloss: 'Telling the teacher!!' },
    ],
  },
  elderly_woman: {
    near: [
      { jp: 'ゆっくり歩こうかね…', gloss: 'Taking it slow...' },
      { jp: '孫へのお土産どこかな…', gloss: 'Gifts for the grandkids...' },
      { jp: '人が多いねぇ…', gloss: 'So crowded today...' },
    ],
    bump: [
      { jp: 'ひゃあっ！腰が…！！', gloss: 'Oh my! My back...!!' },
      { jp: '危ないじゃないか！！', gloss: 'Watch out, youngster!!' },
      { jp: 'コラ！謝りなさい！', gloss: 'Hey! Say sorry!!' },
    ],
  },
  security_guard: {
    near: [
      { jp: 'こら！そこの男待て！！', gloss: 'Hey! Stop right there!!' },
      { jp: '走らない！止まりなさい！', gloss: 'Do not run! Halt!!' },
      { jp: '逃がさんぞー！！', gloss: "You won't escape!!" },
    ],
    bump: [
      { jp: '現行犯で確保だ！！', gloss: "You're busted!!" },
      { jp: '警察に突き出すぞ！！', gloss: 'Straight to the Koban!!' },
      { jp: '観念しなさい！！', gloss: 'Give it up!!' },
    ],
  },
  delivery_worker: {
    near: [
      { jp: '台車通ります！ご注意！', gloss: 'Cart coming through!' },
      { jp: '宅急便でーす！道あけて！', gloss: 'Express delivery! Clear out!' },
      { jp: '荷物山積みだぜ〜！', gloss: 'Stacked to the top~!' },
    ],
    bump: [
      { jp: 'うわっ！荷物が崩れる！', gloss: 'Whoa! Boxes falling!!' },
      { jp: '台車に突っ込むなよ！', gloss: "Don't crash the cart!!" },
      { jp: '伝票飛んだー！！', gloss: 'Shipping labels everywhere!!' },
    ],
  },
};

export function pickRandomDialogue(
  archetype: NpcArchetype,
  trigger: 'near' | 'bump'
): DialogueLine {
  const pool = NPC_DIALOGUE[archetype][trigger];
  return pool[Math.floor(Math.random() * pool.length)];
}
