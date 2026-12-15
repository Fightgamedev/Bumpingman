import { NpcArchetype, PlayerCharacterId } from '../types/game';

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
      { jp: '次の会議、間に合うかな…いや無理だ！', gloss: 'Will I make the meeting? Nope!' },
      { jp: 'スイカどこに入れたっけ…靴の中か！？', gloss: 'Where is my Suica... in my shoe?!' },
      { jp: '残業代、夢の中で払ってくれ〜！', gloss: 'Pay my overtime in my dreams~!' },
    ],
    bump: [
      { jp: 'うわっ！社畜の魂が抜けたー！', gloss: 'Whoa! My corporate soul left my body!' },
      { jp: 'ちょっ！ハンコ押す前に飛ぶなー！', gloss: 'Hey! Wait till I stamp the form!' },
      { jp: '肩に謝罪会見レベルの衝撃がー！', gloss: 'Press-conference level shoulder hit!' },
      { jp: '有給申請、宙を舞ったー！', gloss: 'My PTO request just went flying!' },
    ],
  },
  headphone_guy: {
    near: [
      { jp: '♪ 爆音すぎて地球の音聞こえね〜 ♪', gloss: 'Volume max, Earth is muted~' },
      { jp: 'えっ、この曲神じゃん！脳が揺れる！', gloss: 'Yo, this track slaps my brain!' },
      { jp: 'ノイズキャンセリング無敵説〜！', gloss: 'Noise-canceling makes me invincible!' },
    ],
    bump: [
      { jp: 'うぉっ！ドロップの瞬間に吹っ飛んだ！', gloss: 'Whoa! Launched right on the beat drop!' },
      { jp: 'ノイキャン貫通してきたーっ！！', gloss: 'That broke through noise-canceling!!' },
      { jp: 'スマホと俺、別の電車に乗るーっ！', gloss: 'My phone & I took different trains!' },
      { jp: '歌詞が「痛ぇ！」に聞こえるー！', gloss: 'The lyrics just turned into OUCH!' },
    ],
  },
  tourist: {
    near: [
      { jp: '東京駅、ラスボスのダンジョンかよ〜！', gloss: 'Tokyo Station is a final-boss dungeon!' },
      { jp: '新幹線どっち！？グーグルが泣いてる！', gloss: 'Which way? Even Maps is crying!' },
      { jp: 'お土産で腕がちぎれそう〜！', gloss: 'Souvenir bags tearing my arms off!' },
    ],
    bump: [
      { jp: 'キャー！東京ばな奈が空中分解！', gloss: 'No! Tokyo Banana mid-air explosion!' },
      { jp: 'ワオ！日本のおもてなし強烈ーっ！', gloss: 'Whoa! Intense Japanese hospitality!' },
      { jp: 'スーツケースだけ帰国しちゃうー！', gloss: 'My suitcase is flying home without me!' },
      { jp: 'ハプニングも映えすぎ〜！パシャ！', gloss: 'Crash landing is so Instagrammable!' },
    ],
  },
  sleeping_salaryman: {
    near: [
      { jp: 'ぐぅ…課長、その資料は枕です…', gloss: 'Zzz... boss, that report is a pillow...' },
      { jp: 'むにゃ…終電は俺を待っている…', gloss: 'Mumble... the last train awaits me...' },
      { jp: 'ふぁ〜…立ったまま寝るの得意技…', gloss: 'Yawn... master of standing naps...' },
    ],
    bump: [
      { jp: 'ハッ！？今、部長の顔で飛んだ！？', gloss: 'GAH?! Did the boss just launch me?!' },
      { jp: 'うわっ！夢オチじゃなかったー！！', gloss: "Whoa! It wasn't a dream!!" },
      { jp: '目が覚めた！カフェイン十杯分！！', gloss: 'Wide awake! Ten espressos worth!!' },
      { jp: 'すいません起きてます！寝言です！', gloss: "I'm awake! That scream was sleep-talking!" },
    ],
  },
  sumo: {
    near: [
      { jp: 'どすこい…唐揚げ食べ放題まだか', gloss: 'Dosukoi... when is karaage buffet?' },
      { jp: 'ちゃんこ鍋、風呂桶で頼むごわす', gloss: 'Chanko stew in a bathtub please!' },
      { jp: '俺の腹、改札より幅があるぞい', gloss: 'My belly is wider than the gate!' },
    ],
    bump: [
      { jp: 'どすこーい！ハエが止まったぞい！', gloss: 'DOSUKOI! A fly just bumped me!' },
      { jp: 'おおっ！？いい度胸でごわすな！', gloss: 'Oh?! Gutsy tackle, little guy!' },
      { jp: 'その肩、ちゃんこ十杯修行せよ！', gloss: 'Eat ten bowls of chanko first!' },
      { jp: 'ぶつかり稽古なら土俵に来いごわす！', gloss: 'Bring that to the dohyo ring!' },
    ],
  },
  ramen_customer: {
    near: [
      { jp: '熱々スープ、こぼしたら人生終了！', gloss: 'Spill this broth and my life ends!' },
      { jp: 'チャーシュー全マシ！俺は幸せだ！', gloss: 'Extra chashu! Peak happiness!' },
      { jp: '猫舌だけど一口でいくぜ〜！', gloss: 'Sensitive tongue, still slurping it!' },
    ],
    bump: [
      { jp: 'あちちっ！麺が天井に張り付いたー！', gloss: 'Hot! Noodles stuck to the ceiling!' },
      { jp: '秘伝のスープが宇宙へーっ！！', gloss: 'Secret broth launched into orbit!!' },
      { jp: '替え玉頼む前に俺が吹っ飛んだー！', gloss: 'Launched before my noodle refill!' },
      { jp: 'チャーシューだけ誰か助けてー！', gloss: 'Someone save the chashu pork!!' },
    ],
  },
  ninja: {
    near: [
      { jp: '忍法・手裏剣乱れ打ちの術！', gloss: 'Ninja Art: Shuriken Spam!!' },
      { jp: '交通費は自腹でござる！ニンニン！', gloss: 'No transit stipend for ninjas!' },
      { jp: '見切れるかな…？シュバッ！', gloss: 'Try parrying my shuriken! Shing!' },
    ],
    bump: [
      { jp: 'なっ！？三枚おろしでござるかー！！', gloss: 'Wait?! Filleted into three pieces?!' },
      { jp: '忍法・部品バラバラの術…ドロン！', gloss: 'Ninja Art: Scattered Parts... poof!' },
      { jp: '頭と足が別ホームに着いたー！！', gloss: 'My head & legs hit different platforms!' },
      { jp: '給料日前に斬らないでござるー！', gloss: 'Not right before payday!!' },
    ],
  },
  chikan_otoko: {
    near: [
      { jp: 'げっ、バレたか！？逃げろ〜！', gloss: 'Yikes, spotted?! Run!!' },
      { jp: '俺はただの空気…気配ゼロ…', gloss: "I'm just air... zero presence..." },
      { jp: '人混みに溶けろ…ヒヒッ！', gloss: 'Blend into the crowd... hehe!' },
    ],
    bump: [
      { jp: 'ぎゃあああ！昭和の成敗痛ぇー！', gloss: 'Gyaaaah! Retro justice hurts!' },
      { jp: 'ごめんなさい！実家の母が泣く〜！', gloss: 'Sorry! My mom will cry!' },
      { jp: '正義のタックル重すぎーっ！！', gloss: 'Justice tackle is way too heavy!!' },
      { jp: '反省してます！いや本当にー！！', gloss: "I'm sorry! Okay, mostly sorry!!" },
    ],
  },
  schoolgirl: {
    near: [
      { jp: 'テスト赤点確定〜！笑えない！', gloss: 'Failing that test! Send help!' },
      { jp: 'タピオカ飲み損ねたー！最悪〜！', gloss: 'Missed my boba tea! Tragedy!' },
      { jp: '電車まだかな〜？前髪死んじゃう！', gloss: 'Where is the train? My bangs!' },
    ],
    bump: [
      { jp: 'きゃっ！前髪崩れたじゃん！絶交！', gloss: 'Hey! You ruined my bangs!' },
      { jp: 'ちょっと！それSNSに晒すよ！？', gloss: 'Excuse me?! Posting this live!' },
      { jp: '痛いんですけど！マジ無理〜！', gloss: 'Ow! Seriously, totally canceled!' },
      { jp: 'タピオカ飛んだー！弁償してよ！', gloss: 'My boba flew! Pay me back!' },
    ],
  },
  elderly_woman: {
    near: [
      { jp: 'ワシの若い頃はもっと急いだもんじゃ', gloss: 'In my day we bumped faster!' },
      { jp: '孫への煎餅、割れないといいねぇ…', gloss: "Hope grandkids' rice crackers survive..." },
      { jp: '人が多いねぇ…全員同じ顔に見える', gloss: 'So crowded... everyone looks alike' },
    ],
    bump: [
      { jp: 'ひゃあっ！腰がパリパリ鳴ったわ！', gloss: 'Oh my! My back just went snap!' },
      { jp: 'コラ！お年寄りをボーリングするな！', gloss: "Don't bowl with grannies!" },
      { jp: '飴ちゃんやるから謝りなさい！！', gloss: "I'll give you candy, now say sorry!" },
      { jp: '今のは孫のドロップキックより痛いわ！', gloss: "Worse than my grandson's dropkick!" },
    ],
  },
  station_staff: {
    near: [
      { jp: '駆け込み乗車はおやめください〜！', gloss: 'No dashing into closing doors~!' },
      { jp: '白線の内側にお下がりください！', gloss: 'Step behind the yellow line!' },
      { jp: 'お急ぎでも肩タックルは禁止です！', gloss: 'No shoulder tackles in the station!' },
    ],
    bump: [
      { jp: 'お客様！駅員をピンにするな！！', gloss: "Sir! I'm not a bowling pin!!" },
      { jp: 'ピピーッ！改札で反省文三枚です！', gloss: 'Whistle! Three apology essays!' },
      { jp: '業務妨害で一生各駅停車だぞ！！', gloss: 'Sentenced to local trains forever!!' },
      { jp: '無線！無線！肩が怪物のお客様ー！', gloss: 'Dispatch! Monster shoulder alert!' },
    ],
  },
  security_guard: {
    near: [
      { jp: '銃刀法違反だ！止まれーッ！', gloss: 'Blade violation! Halt!!' },
      { jp: '走らない！呼吸もゆっくり！', gloss: 'No running! Breathe slowly!' },
      { jp: '交番ブラスター発射ーッ！！', gloss: 'Firing Koban Blaster!!' },
    ],
    bump: [
      { jp: 'ぐわっ！現行犯でぶっ飛んだー！', gloss: 'Gwah! Launched in the line of duty!' },
      { jp: '警察呼ぶぞ！俺が警察だったわ！', gloss: 'Call the cops! Wait, I AM the cop!' },
      { jp: '始末書が山手線一周するー！！', gloss: 'Paperwork longer than Yamanote!' },
      { jp: '鎧が脱げても逮捕だぞコラー！！', gloss: 'Bare-chested or not, busted!!' },
    ],
  },
  delivery_worker: {
    near: [
      { jp: '台車通ります！命がけでご注意！', gloss: 'Cart coming through! Watch out!' },
      { jp: '宅急便でーす！置き配できません！', gloss: 'Express delivery! No porch drop!' },
      { jp: '割れ物注意！心が一番割れそう！', gloss: 'Fragile! Mostly my soul!' },
    ],
    bump: [
      { jp: 'うわっ！再配達確定だーっ！！', gloss: 'Whoa! Redelivery guaranteed!!' },
      { jp: '精密機器って書いてあるだろうが！', gloss: 'It literally says FRAGILE!!' },
      { jp: '伝票が桜吹雪みたいに舞ったー！', gloss: 'Labels falling like cherry blossoms!' },
      { jp: '俺ごと送料無料で飛んだーっ！', gloss: 'Free shipping straight into the wall!' },
    ],
  },
  angry_commuter: {
    near: [
      { jp: 'おいコラ！道は俺のものだ！！', gloss: 'Hey! I own this hallway!!' },
      { jp: '月曜の朝だぞ！話しかけるなッ！', gloss: "It's Monday morning! Back off!!" },
      { jp: 'ぶつかってやるぞゴルァ！！', gloss: 'Gonna shoulder-check you!!' },
    ],
    bump: [
      { jp: 'ぐぬぬ…プロレスラーかてめぇ！！', gloss: 'Grrr... are you a pro wrestler?!' },
      { jp: 'ネクタイ曲がった！人生も曲がった！', gloss: 'Crooked my tie AND my destiny!' },
      { jp: 'くそっ…ちょっと気持ちよかったぞ…', gloss: 'Dang... kinda solid tackle though...' },
      { jp: '次やったら会議に誘うぞコラー！！', gloss: 'Do it again and I invite you to a meeting!' },
    ],
  },
  comedian: {
    near: [
      { jp: 'ショータイムだぜベイビー★', gloss: "It's showtime, baby★" },
      { jp: 'ツッコミ待ちで歩いてま〜す！', gloss: 'Walking around waiting for a punchline!' },
      { jp: '笑いの神が改札を通過したッ！', gloss: 'Comedy gold just tapped Suica!' },
    ],
    bump: [
      { jp: 'なんじゃそりゃ〜！！Ｍー１優勝★', gloss: 'WHAT A GAG!! M-1 champion★' },
      { jp: 'くるくるヘリコプター！！最高！', gloss: 'Helicopter spin special!! Bonus!' },
      { jp: '今のボケ、百点満点だぜーっ！！', gloss: '100/100 slapstick timing!!' },
      { jp: '痛いけどウケたからヨシッ！！', gloss: 'Hurts, but the crowd loved it!!' },
    ],
  },
};

const SITUATIONAL_BUMP_DIALOGUE: Record<
  Exclude<PlayerCharacterId, 'bumping_man'>,
  Partial<Record<NpcArchetype, DialogueLine[]>>
> = {
  school_kid: {
    salaryman: [
      { jp: 'わっ！可愛い女子高生だっ！', gloss: 'Whoa! Cute schoolgirl!!' },
      { jp: 'ごめんね女子高生ちゃん、痛くない？', gloss: 'Sorry, schoolgirl-chan!' },
    ],
    headphone_guy: [
      { jp: 'えっ、原宿アイドル！？超カワイイ！', gloss: 'Harajuku idol?! So kawaii!' },
      { jp: 'うおっ、リボンがキラキラしてる！', gloss: 'Whoa, sparkling ribbons!' },
    ],
    tourist: [
      { jp: 'かわいすぎ！！写真撮りたい〜！', gloss: 'SO KAWAII!! Photo please~!' },
      { jp: 'ワオ！カワイイ少女にぶつかった！', gloss: 'Wow! Kawaii girl dash!' },
    ],
    sleeping_salaryman: [
      { jp: 'んっ…天使ちゃんに起こされた…？', gloss: 'Woken up by an angel...?' },
      { jp: 'ふわぁっ！可愛いリボンが見えた！', gloss: 'Whoa! Saw cute pink ribbons!' },
    ],
    sumo: [
      { jp: 'お嬢ちゃん、軽やかでごわすな〜！', gloss: 'Little miss, so nimble~!' },
      { jp: 'どすこい！元気いっぱいだぞい！', gloss: 'Dosukoi! Full of energy!' },
    ],
    ramen_customer: [
      { jp: '可愛いけどラーメン飛んだ〜！！', gloss: 'So cute, but my ramen~!!' },
      { jp: 'きゃわいいっ！麺がハート型に！？', gloss: 'So cute! Noodles shaped like a heart?!' },
    ],
    schoolgirl: [
      { jp: 'えっ！？ウチらおそろいカワイイ〜！', gloss: 'Wait?! Matching kawaii outfits~!' },
      { jp: 'ちょっと！プリクラ遅れるってば〜！', gloss: 'Hey! Late for purikura~!' },
    ],
    elderly_woman: [
      { jp: 'あらまぁ！可愛いお嬢ちゃんねぇ〜', gloss: 'Oh my! Such a cute young lady~' },
      { jp: '元気でよろしい！気をつけてねぇ〜', gloss: 'So lively! Be careful dear~' },
    ],
    station_staff: [
      { jp: 'お嬢ちゃん可愛いけど走っちゃダメ〜！', gloss: 'Cute miss, please no running~!' },
      { jp: 'ピピーッ！カワイイ特急は7番線です〜！', gloss: 'Kawaii Express is Track 7~!' },
    ],
    chikan_otoko: [
      { jp: 'ヒヒッ！可愛い子ちゃん捕まえた！', gloss: 'Hehe! Caught the cute schoolgirl!' },
      { jp: 'おいおい、こっちおいでよ〜！', gloss: 'Hey hey, come right here~!' },
    ],
    delivery_worker: [
      { jp: 'お嬢ちゃん！台車の前あぶないよ〜！', gloss: 'Careful around the cart, miss~!' },
    ],
  },
  samurai: {
    salaryman: [
      { jp: 'うわっ！頭と胴と足が3つに飛んだー！？', gloss: 'Whoa! Head, torso & legs split in 3?!' },
      { jp: '会議前に三枚おろしにされたー！！', gloss: 'Filleted into 3 pieces before my meeting!!' },
    ],
    headphone_guy: [
      { jp: 'えっ！？俺の頭が宙を舞ってるんだけど！！', gloss: 'Yo?! My head is orbiting Kyoto Station!!' },
      { jp: '侍のふんどし丸見えで草！！', gloss: 'Bro is swinging steel in polka-dot undies!!' },
    ],
    tourist: [
      { jp: 'なんじゃこりゃ！！人間三枚おろしだー！！', gloss: '3-Piece Human Bento Chop!!' },
      { jp: 'ワオ！頭だけ遠くに転がってくー！！', gloss: 'Whoa! His head is rolling away by itself!!' },
    ],
    sleeping_salaryman: [
      { jp: 'ハッ！？俺の首と足が別居してる！？', gloss: 'GAH?! My head & legs got divorced?!' },
      { jp: '侍殿、ちょんまげがキュートすぎ！！', gloss: 'Lord Samurai, cute topknot!!' },
    ],
    sumo: [
      { jp: 'おおっ！？拙者まで三枚おろしでごわすか！！', gloss: 'Oh?! Even my sumo belly split in 3?!' },
      { jp: '鎧が吹き飛んでいい気合だぞい！！', gloss: 'Armor flying off! True warrior spirit!' },
    ],
    ramen_customer: [
      { jp: '麺も俺も3分割されたーっ！！', gloss: 'Both my noodles AND me got cut in 3!!' },
      { jp: '頭・チャーシュー・足がバラバラだー！！', gloss: 'Head, pork & legs everywhere!!' },
    ],
    ninja: [
      { jp: 'なっ…！手裏剣も俺も3分割とは…！！', gloss: 'Impossible! Both my stars & me split in 3!!' },
      { jp: '頭が先、胴が後…これぞ京都三枚おろし！！', gloss: 'Head flew north, legs flew south!!' },
      { jp: '鎧は脱げても剣豪すぎるでござる！！', gloss: 'Half-naked Samurai is STILL too strong!!' },
    ],
    chikan_otoko: [
      { jp: 'ひぃっ！お奉行様、3つに斬らないで〜！！', gloss: 'Eeek! Do not make me a 3-piece bento!!' },
      { jp: '頭だけ置いていかないでくれ〜！！', gloss: 'Wait, leave my head attached please!!' },
    ],
    schoolgirl: [
      { jp: 'キャー！侍のふんどし水玉なんだけど！？', gloss: 'Kyaa! Polka-dot fundoshi Samurai?!' },
      { jp: 'ちょんまげ侍、刀振り回しすぎ〜！！', gloss: 'Stop swinging that katana in public!!' },
    ],
    elderly_woman: [
      { jp: 'まあまあ！お侍様、はだけてますよ！！', gloss: 'Oh my! Sir Samurai, cover your modesty!!' },
      { jp: '京都駅で三枚おろしはダメざます！！', gloss: 'No 3-piece chopping inside the station!!' },
    ],
    station_staff: [
      { jp: 'お客様！鎧落し物と刀は駅長室預かりです！！', gloss: 'Sir! Lost armor & katanas go to Lost & Found!!' },
      { jp: 'ふんどし一丁でのご乗車はご遠慮ください！！', gloss: 'Please wear pants before boarding Platform 9!!' },
    ],
    security_guard: [
      { jp: '銃刀法違反＆公然わいせつで確保だ侍！！', gloss: 'Weapon violation AND bare-chested mischief!!' },
      { jp: '弾丸を刀で弾き返すなチート侍！！', gloss: 'Stop parrying my bullets with a katana!!' },
    ],
    delivery_worker: [
      { jp: '荷物と一緒に俺も3分割するなー！！', gloss: 'Do not chop me into 3 parcels!!' },
    ],
  },
  drunk_salaryman: {
    salaryman: [
      { jp: 'うわっ、酒くさっ！飲み過ぎやで課長！', gloss: 'Whoa, reeks of sake! Too much, boss!' },
      { jp: 'ネクタイ頭に巻いて何しとんねん！', gloss: 'Why is your tie around your head?!' },
    ],
    headphone_guy: [
      { jp: 'ちょっ、酔っぱらいのスピンやばっ！', gloss: 'Yo, this drunk guy is spinning wild!' },
      { jp: 'うぉっ！千鳥足アタックきたー！', gloss: 'Whoa! Staggering drunk tackle!!' },
    ],
    tourist: [
      { jp: 'うわっ！大阪の酔っぱらいおじさんだ！！', gloss: 'Classic Osaka drunk salaryman!!' },
      { jp: 'ワオ！道頓堀名物・酔っぱらいスピン！', gloss: 'Whoa! Dotonbori dizzy spin!!' },
    ],
    sleeping_salaryman: [
      { jp: 'んっ…俺も居酒屋で飲んでた気が…', gloss: 'Ugh... I was just drinking too...' },
      { jp: 'うわっ！同じ終電組か！？', gloss: 'Whoa! Same last-train crew?!' },
    ],
    sumo: [
      { jp: 'おっさん！いい千鳥足でごわすな！', gloss: 'Old timer! Nice drunken footwork!' },
      { jp: 'どすこい！酔拳の使い手か！？', gloss: 'Dosukoi! Drunken master style?!' },
    ],
    ramen_customer: [
      { jp: 'ちょっ！たこ焼きじゃなくて酒こぼすな！', gloss: 'Hey! Watch the sake around my bowl!!' },
      { jp: 'あちちっ！酔って突っ込むなや〜！', gloss: 'Hot! Do not stumble into my noodles!!' },
    ],
    chikan_otoko: [
      { jp: 'ぎゃっ！酔っぱらいの回転体当たり痛ぇ！', gloss: 'Gah! That spinning drunk tackle hurt!' },
      { jp: '酒くさい正義の鉄拳やめてくれ〜！', gloss: 'Spare me the sake-fueled justice!!' },
    ],
    schoolgirl: [
      { jp: 'きゃー！酔っぱらいのおじさんキモいー！', gloss: 'Kyaa! Watch out, drunk salaryman!!' },
      { jp: 'ちょっと！千鳥足で寄ってこないでよ！', gloss: 'Hey! Stop staggering into me!!' },
    ],
    elderly_woman: [
      { jp: 'あんた飲み過ぎやで！危ないやないか！', gloss: 'You drank way too much! Careful!!' },
      { jp: 'コラ！なんばのホームでフラフラすな！', gloss: 'Hey! Do not wobble on Namba platform!' },
    ],
    station_staff: [
      { jp: 'お客様！酔ってホームの端に近づかないで！', gloss: 'Sir! Stay back from the open track edge!!' },
      { jp: 'ピピーッ！千鳥足のお客様、危険ですよ！', gloss: 'Whistle! Intoxicated passenger on Plat 3!!' },
    ],
    security_guard: [
      { jp: 'こら酔っぱらい！線路に落ちるぞ止まれ！', gloss: 'Hey drunkard! Stop before you fall on tracks!!' },
    ],
    delivery_worker: [
      { jp: '酔っぱらいさん！台車に突っ込むなや〜！', gloss: 'Drunk buddy! Watch out for the cargo cart!' },
    ],
  },
  american_gaijin: {
    salaryman: [
      { jp: 'うわっ！アメフトの外人デカすぎー！！', gloss: 'Whoa! That American football guy is huge!!' },
      { jp: '渋谷でタックル禁止だってばー！！', gloss: 'No football tackles in Shibuya!!' },
    ],
    headphone_guy: [
      { jp: 'マジかよ！人間ブルドーザー来たー！！', gloss: 'No way! A human bulldozer!!' },
      { jp: 'プロ並みのハードヒットだぜ！！', gloss: 'Hardest hit since the NFL!!' },
    ],
    tourist: [
      { jp: 'うおーっ！渋谷で大突進だー！！', gloss: 'Touchdown in Shibuya!!' },
      { jp: 'アメリカン・パワー半端ないって！！', gloss: 'American power is unstoppable!!' },
    ],
    sleeping_salaryman: [
      { jp: 'ハッ！？ここはスーパーボウルか！？', gloss: 'GAH?! Is this the Super Bowl?!' },
      { jp: '目が覚めた！アメフトのタックル痛ぇ！', gloss: 'Wide awake! What a tackle!' },
    ],
    sumo: [
      { jp: 'おおっ！？横綱級のぶつかりでごわす！！', gloss: 'Oh?! Yokozuna-level clash!!' },
      { jp: 'アメリカン・タックル、いい根性だぞい！', gloss: 'What grit! Armored gaijin tackle!' },
    ],
    ramen_customer: [
      { jp: 'アチチッ！アメフト野郎ラーメン飛んだー！', gloss: 'Hot! Football guy sent my ramen flying!' },
    ],
    schoolgirl: [
      { jp: 'キャー！渋谷センター街でガチのアメフト！？', gloss: 'Kyaa! Full football gear in Shibuya?!' },
      { jp: 'ヤバっ！誰もあの外人止められないよ〜！！', gloss: 'No one can stop that giant gaijin!!' },
    ],
    elderly_woman: [
      { jp: 'あらまぁ！立派なアメフトの坊やだねぇ〜', gloss: 'Oh my! What a sturdy football lad~' },
    ],
    station_staff: [
      { jp: 'お客様！渋谷駅でヘルメット突進は無理ですよ〜！', gloss: 'Sir! We cannot stop your tackle in Shibuya!' },
      { jp: '電車だけには気をつけてくださいー！！', gloss: 'Only the Yamanote trains can stop you!!' },
    ],
    security_guard: [
      { jp: 'ぐわっ！警備員ごと吹き飛ばされたー！！', gloss: 'Gwah! He plowed right through security!!' },
      { jp: '止まらん！山手線しか止められんぞ！！', gloss: 'Unstoppable! Only a train can halt him!!' },
    ],
    delivery_worker: [
      { jp: '台車ごと粉砕されたーっ！！怪物かよ！！', gloss: 'He smashed straight through my cart!!' },
    ],
  },
};

const OTAKU_ESCALATED_DIALOGUE: DialogueLine[] = [
  { jp: '最高だぁー！！推しが眩しすぎる！！', gloss: 'SAIKOU!! Too radiant!!' },
  { jp: 'ブルービキニキターーー！！', gloss: 'BLUE BIKINI REVEAL!!' },
  { jp: 'ピンクのハート！？神回確定！！', gloss: 'PINK HEART?! Legendary scene!!' },
  { jp: 'アヒル＆ネズミ柄パンツ可愛すぎ！！', gloss: 'Duck & mouse print undies!!' },
  { jp: 'オタクの夢が新宿駅に降臨！！', gloss: 'Otaku dream on Shinjuku Plat 7!!' },
];

export function pickRandomDialogue(
  archetype: NpcArchetype,
  trigger: 'near' | 'bump',
  playerCharacterId: PlayerCharacterId = 'bumping_man',
  stage2StripLevel = 0
): DialogueLine {
  if (
    archetype === 'chikan_otoko' &&
    playerCharacterId === 'school_kid' &&
    stage2StripLevel >= 2 &&
    Math.random() < 0.85
  ) {
    return OTAKU_ESCALATED_DIALOGUE[
      Math.floor(Math.random() * OTAKU_ESCALATED_DIALOGUE.length)
    ];
  }
  if (trigger === 'bump' && playerCharacterId !== 'bumping_man') {
    const situational = SITUATIONAL_BUMP_DIALOGUE[playerCharacterId][archetype];
    if (situational && situational.length > 0 && Math.random() < 0.85) {
      return situational[Math.floor(Math.random() * situational.length)];
    }
  }
  const pool = NPC_DIALOGUE[archetype][trigger];
  return pool[Math.floor(Math.random() * pool.length)];
}
