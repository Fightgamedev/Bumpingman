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
  ninja: {
    near: [
      { jp: '忍法・手裏剣乱れ打ちの術！', gloss: 'Ninja Art: Shuriken Spam!!' },
      { jp: 'くらえっ！回転手裏剣シュバッ！', gloss: 'Catch this spinning star, Samurai!' },
      { jp: '見切れるかな…？ニンニン！', gloss: 'Try parrying my shuriken! Nin-nin!' },
    ],
    bump: [
      { jp: 'なっ！？3つに斬られたー！！', gloss: 'Wait?! Chopped into THREE pieces?!' },
      { jp: '頭と足が別方向に飛んでるー！！', gloss: 'My head & legs are flying apart!!' },
      { jp: '煙玉どころか三枚おろし…ドロンッ！', gloss: 'Filleted into 3 bento bits... poof!' },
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
  station_staff: {
    near: [
      { jp: '駆け込み乗車はおやめください！', gloss: 'Do not rush onto the train!' },
      { jp: '白線の内側にお下がりください', gloss: 'Step behind the yellow line!' },
      { jp: 'お急ぎでも走らないで〜！', gloss: 'No running in the terminal!' },
    ],
    bump: [
      { jp: 'お客様！駅員に突っ込むな！！', gloss: 'Hey! Do not ram station staff!!' },
      { jp: '業務妨害だ！駅長室行きだぞ！', gloss: 'Obstruction! Station office now!!' },
      { jp: 'ピピーッ！運行確認中だぞ！', gloss: 'Whistle! You hit a JR attendant!!' },
    ],
  },
  security_guard: {
    near: [
      { jp: '銃刀法違反だ！撃つぞ侍！！', gloss: 'Blade violation! Opening fire, Samurai!!' },
      { jp: '走らない！止まりなさい！', gloss: 'Do not run! Halt!!' },
      { jp: '交番ブラスター発射ーッ！！', gloss: 'Firing Koban Blaster!!' },
    ],
    bump: [
      { jp: '現行犯で確保だ！！', gloss: "You're busted!!" },
      { jp: '警察に突き出すぞ！！', gloss: 'Straight to the Koban!!' },
      { jp: '鎧が脱げても逮捕だぞ！！', gloss: 'Even in fundoshi, you are arrested!!' },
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
  angry_commuter: {
    near: [
      { jp: 'おいコラ！そこをどけ！！', gloss: 'Hey! Outta my way!!' },
      { jp: 'イライラするんだよッ！', gloss: "You're ticking me off!!" },
      { jp: 'ぶつかってやるぞゴルァ！！', gloss: 'Gonna shoulder-check you!!' },
    ],
    bump: [
      { jp: 'ぐぬぬ…やりやがったな！！', gloss: 'Grrr... you got me back!!' },
      { jp: 'ナイスタックルじゃねーか…！', gloss: 'Whoa, solid tackle...!' },
      { jp: 'ネクタイ曲がっただろーが！！', gloss: 'You crooked my power tie!!' },
    ],
  },
  comedian: {
    near: [
      { jp: 'ショータイムだぜベイビー★', gloss: "It's showtime, baby★" },
      { jp: '東京駅ドタバタ劇場〜♪', gloss: 'Tokyo Station slapstick~♪' },
      { jp: '笑いの神が降りてきたッ！', gloss: 'Comedy gold incoming!!' },
    ],
    bump: [
      { jp: 'なんじゃそりゃ〜！！最高★', gloss: 'WHAT A GAG!! BONUS★' },
      { jp: 'くるくるヘリコプター！！', gloss: 'Helicopter spin special!!' },
      { jp: 'コント大成功だぜーっ！！', gloss: 'Slapstick jackpot!!' },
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
      { jp: 'ごめんねJKちゃん、痛くない？', gloss: 'Sorry, schoolgirl-chan!' },
    ],
    headphone_guy: [
      { jp: 'えっ、原宿アイドル！？超カワイイ！', gloss: 'Harajuku idol?! So kawaii!' },
      { jp: 'うおっ、リボンがキラキラしてる！', gloss: 'Whoa, sparkling ribbons!' },
    ],
    tourist: [
      { jp: 'SO KAWAII!! チェキ撮りたい〜！', gloss: 'SO KAWAII!! Photo please~!' },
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
      { jp: 'OH MY GOD!! 3-PIECE HUMAN SUSHI!!', gloss: '3-Piece Human Bento Chop!!' },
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
      { jp: 'OH! DRUNK OSAKA SALARYMAN!!', gloss: 'Classic Osaka drunk salaryman!!' },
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
      { jp: 'NFL並みのハードヒットだぜ！！', gloss: 'Hardest hit since the NFL!!' },
    ],
    tourist: [
      { jp: 'OH MY GOD! TOUCHDOWN IN SHIBUYA!!', gloss: 'Touchdown in Shibuya!!' },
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
