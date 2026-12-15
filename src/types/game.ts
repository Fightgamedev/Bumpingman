export type GameScreen = 'menu' | 'playing' | 'paused' | 'gameover';

export type NpcArchetype =
  | 'salaryman'
  | 'headphone_guy'
  | 'tourist'
  | 'sleeping_salaryman'
  | 'sumo'
  | 'ramen_customer'
  | 'ninja'
  | 'schoolgirl'
  | 'elderly_woman'
  | 'station_staff'
  | 'security_guard'
  | 'delivery_worker'
  | 'chikan_otoko'
  | 'angry_commuter'
  | 'comedian';

export type NpcCategory = 'target' | 'bonus' | 'dangerous' | 'chaser' | 'obstacle';

export type LevelId =
  | 'tokyo-station'
  | 'shinjuku-express'
  | 'kyoto-samurai'
  | 'daily-challenge'
  | 'osaka-dotonbori'
  | 'shibuya-crossing'
  | 'kyoto-shopping'
  | 'tokyo-underground';

export type PlayerCharacterId =
  | 'bumping_man'
  | 'school_kid'
  | 'samurai'
  | 'drunk_salaryman'
  | 'american_gaijin';

export type GaijinGearPiece = 'helmet' | 'pads' | 'jersey' | 'cleats';

export type SamuraiArmorPiece = 'kabuto' | 'do' | 'sode' | 'suneate';

export type Stage1ClothPiece = 'cap' | 'jacket' | 'shorts';

export type Stage2ClothPiece =
  | 'phone'
  | 'backpack'
  | 'uniform'
  | 'blue_bikini'
  | 'pink_heart'
  | 'cute_prints';

export type DrunkGearPiece = 'phone' | 'jacket' | 'tie' | 'glasses';

export type GaijinPickupKind = 'sake' | 'beer' | 'weed';

export interface NpcProfile {
  archetype: NpcArchetype;
  category: NpcCategory;
  label: string;
  japaneseLabel: string;
  basePoints: number;
  speed: number;
  description: string;
  gameOverHeadline?: string;
  gameOverReason?: string;
}

export const NPC_PROFILES: Record<NpcArchetype, NpcProfile> = {
  salaryman: {
    archetype: 'salaryman',
    category: 'target',
    label: 'Salaryman',
    japaneseLabel: 'サラリーマン',
    basePoints: 100,
    speed: 2.2,
    description: 'Dark suit & briefcase. Classic rush-hour target (+100).',
  },
  headphone_guy: {
    archetype: 'headphone_guy',
    category: 'target',
    label: 'Headphone Guy',
    japaneseLabel: 'ヘッドホン男子',
    basePoints: 100,
    speed: 1.8,
    description: 'Hoodie, headphones & phone. Oblivious target (+100).',
  },
  tourist: {
    archetype: 'tourist',
    category: 'bonus',
    label: 'Tourist w/ Suitcase',
    japaneseLabel: '観光客',
    basePoints: 200,
    speed: 1.6,
    description: 'Bright shirt & rolling suitcase. Bonus points (+200)!',
  },
  sleeping_salaryman: {
    archetype: 'sleeping_salaryman',
    category: 'bonus',
    label: 'Sleeping Salaryman',
    japaneseLabel: '居眠り社員',
    basePoints: 250,
    speed: 1.0,
    description: 'Swaying half-asleep commuter. Big bonus (+250)!',
  },
  sumo: {
    archetype: 'sumo',
    category: 'bonus',
    label: 'Sumo Wrestler',
    japaneseLabel: '力士・お相撲さん',
    basePoints: 500,
    speed: 1.4,
    description: 'Massive points (+500) & triggers SUMO SMASH shockwave!',
  },
  ramen_customer: {
    archetype: 'ramen_customer',
    category: 'bonus',
    label: 'Ramen Customer',
    japaneseLabel: 'ラーメン客',
    basePoints: 180,
    speed: 1.7,
    description: 'Carrying hot ramen. Drops food bowl when bumped (+180)!',
  },
  ninja: {
    archetype: 'ninja',
    category: 'bonus',
    label: 'Station Ninja',
    japaneseLabel: '駅ニンジャ',
    basePoints: 350,
    speed: 3.3,
    description: 'Stealthy shinobi darting between lanes and flinging spinning ninja stars in Stage 3 (+350)!',
  },
  chikan_otoko: {
    archetype: 'chikan_otoko',
    category: 'bonus',
    label: 'Chikan Otoko',
    japaneseLabel: '痴漢男',
    basePoints: 1000,
    speed: 2.6,
    description: 'Creepy trenchcoat stalker! Bonus (+1000 & +1 Life) in Stage 1/3, but INSTANT LOSS in Stage 2!',
    gameOverHeadline: 'CAUGHT BY CHIKAN OTOKO!',
    gameOverReason:
      'Kyaa! You crashed straight into the Chikan Otoko in Stage 2! Never run into him as the Kawaii Schoolgirl.',
  },
  schoolgirl: {
    archetype: 'schoolgirl',
    category: 'dangerous',
    label: 'Schoolgirl',
    japaneseLabel: '女子高生',
    basePoints: 150,
    speed: 2.3,
    description: 'Sailor uniform & red ribbon. Avoid in Stage 1! Fair game (+150) as School Kid in Stage 2!',
    gameOverHeadline: 'EXPELLED FROM TOKYO STATION!',
    gameOverReason:
      'Too many fouls! Bumping school students brought station security down on you.',
  },
  elderly_woman: {
    archetype: 'elderly_woman',
    category: 'dangerous',
    label: 'Elderly Woman',
    japaneseLabel: 'おばあちゃん',
    basePoints: 220,
    speed: 1.1,
    description: 'Cardigan & cane. Avoid in Stage 1! Bumpable (+220) as School Kid in Stage 2!',
    gameOverHeadline: 'SHAMEFUL FOUL!',
    gameOverReason:
      'You bumped too many elderly passengers! Every commuter in Tokyo glared you out of the station.',
  },
  station_staff: {
    archetype: 'station_staff',
    category: 'dangerous',
    label: 'Station Staff',
    japaneseLabel: '駅員スタッフ',
    basePoints: 0,
    speed: 2.35,
    description: 'JR emerald-navy uniform, cap & clipboard. NEVER bump station staff (-1 Life & combo reset)!',
    gameOverHeadline: 'DETAINED BY STATION STAFF!',
    gameOverReason:
      'Too many fouls against station attendants! Platform staff escorted you straight to the station office.',
  },
  security_guard: {
    archetype: 'security_guard',
    category: 'chaser',
    label: 'Station Security Staff',
    japaneseLabel: '駅警備員',
    basePoints: 0,
    speed: 4.8,
    description: 'Blue uniform, glowing baton & Koban blaster! Chases you and fires at Samurai in Stage 3.',
    gameOverHeadline: 'BUSTED BY STATION SECURITY!',
    gameOverReason:
      'Station Security Staff tracked you down and tackled you before your train departed!',
  },
  delivery_worker: {
    archetype: 'delivery_worker',
    category: 'obstacle',
    label: 'Station Cargo Staff',
    japaneseLabel: '駅構内配達員',
    basePoints: 0,
    speed: 3.0,
    description: 'Pushing a tall parcel cart. Moving staff obstacle — switch lanes or jump over!',
  },
  angry_commuter: {
    archetype: 'angry_commuter',
    category: 'target',
    label: 'Angry Commuter',
    japaneseLabel: '激怒リーマン',
    basePoints: 260,
    speed: 3.1,
    description: 'Short-tempered commuter who charges in to shoulder-check you — bump back hard (+260)!',
  },
  comedian: {
    archetype: 'comedian',
    category: 'bonus',
    label: 'Station Comedian',
    japaneseLabel: 'お笑い芸人',
    basePoints: 450,
    speed: 2.35,
    description: 'Rare flamboyant performer with slapstick spin gags, flying props & combo jackpot bonuses (+450)!',
  },
};

export type StationZoneId =
  | 'entrance'
  | 'ticket_gates'
  | 'shopping_corridor'
  | 'concourse'
  | 'escalators'
  | 'long_corridor'
  | 'platform';

export interface StationZoneDef {
  id: StationZoneId;
  name: string;
  japaneseName: string;
  startDist: number;
  endDist: number;
  floorColor: number;
  accentColor: number;
}

export const STATION_ZONES: StationZoneDef[] = [
  {
    id: 'entrance',
    name: 'Marunouchi Entrance',
    japaneseName: '丸の内中央口',
    startDist: 0,
    endDist: 70,
    floorColor: 0xddd7ca,
    accentColor: 0x16a34a,
  },
  {
    id: 'ticket_gates',
    name: 'JR Ticket Gates',
    japaneseName: '東京駅・自動改札',
    startDist: 70,
    endDist: 145,
    floorColor: 0xd5dbe3,
    accentColor: 0x0ea5e9,
  },
  {
    id: 'shopping_corridor',
    name: 'Tokyo Ramen Alley',
    japaneseName: '東京一番街・地下モール',
    startDist: 145,
    endDist: 225,
    floorColor: 0xe7dfd3,
    accentColor: 0xea580c,
  },
  {
    id: 'concourse',
    name: 'Central Concourse',
    japaneseName: '中央コンコース',
    startDist: 225,
    endDist: 315,
    floorColor: 0xddd7ca,
    accentColor: 0x16a34a,
  },
  {
    id: 'escalators',
    name: 'Shinkansen Escalators',
    japaneseName: '新幹線エスカレーター',
    startDist: 315,
    endDist: 395,
    floorColor: 0xcbd5e1,
    accentColor: 0x2563eb,
  },
  {
    id: 'long_corridor',
    name: 'Keiyo Express Corridor',
    japaneseName: '京葉連絡ロング通路',
    startDist: 395,
    endDist: 465,
    floorColor: 0xdbeafe,
    accentColor: 0x7c3aed,
  },
  {
    id: 'platform',
    name: 'Train Platform 14',
    japaneseName: '14番線 新幹線ホーム',
    startDist: 465,
    endDist: 520,
    floorColor: 0xd6d3d1,
    accentColor: 0xdc2626,
  },
];

export const SHINJUKU_ZONES: StationZoneDef[] = [
  {
    id: 'entrance',
    name: 'Takeshita Kawaii Gate',
    japaneseName: '竹下カワイイ・ゲート',
    startDist: 0,
    endDist: 80,
    floorColor: 0xfde7f3,
    accentColor: 0xf472b6,
  },
  {
    id: 'ticket_gates',
    name: 'Pink Ribbon Gates',
    japaneseName: 'ピンクリボン自動改札',
    startDist: 80,
    endDist: 165,
    floorColor: 0xf3e8ff,
    accentColor: 0xec4899,
  },
  {
    id: 'shopping_corridor',
    name: 'Crepe & Purikura Alley',
    japaneseName: 'クレープ＆プリクラ通り',
    startDist: 165,
    endDist: 260,
    floorColor: 0xfef3c7,
    accentColor: 0xf43f5e,
  },
  {
    id: 'concourse',
    name: 'Sakura Sparkle Atrium',
    japaneseName: 'サクラきらきら広場',
    startDist: 260,
    endDist: 360,
    floorColor: 0xfce7f3,
    accentColor: 0xa855f7,
  },
  {
    id: 'escalators',
    name: 'Mint Macaron Escalators',
    japaneseName: 'ミントマカロン通路',
    startDist: 360,
    endDist: 450,
    floorColor: 0xd1fae5,
    accentColor: 0x14b8a6,
  },
  {
    id: 'long_corridor',
    name: 'Pastel Dream Skybridge',
    japaneseName: 'パステル連絡スカイ橋',
    startDist: 450,
    endDist: 530,
    floorColor: 0xe0e7ff,
    accentColor: 0xec4899,
  },
  {
    id: 'platform',
    name: 'Kawaii Express Plat 7',
    japaneseName: '7番線 カワイイ特急ホーム',
    startDist: 530,
    endDist: 600,
    floorColor: 0xfce7f3,
    accentColor: 0xf43f5e,
  },
];

export const KYOTO_SAMURAI_ZONES: StationZoneDef[] = [
  {
    id: 'entrance',
    name: 'Vermilion Torii Gate',
    japaneseName: '京都駅・朱雀鳥居口',
    startDist: 0,
    endDist: 85,
    floorColor: 0xd8d0c3,
    accentColor: 0xdc2626,
  },
  {
    id: 'ticket_gates',
    name: 'Edo Timber Gates',
    japaneseName: '京町家・木造改札',
    startDist: 85,
    endDist: 175,
    floorColor: 0xccc2b3,
    accentColor: 0xd97706,
  },
  {
    id: 'shopping_corridor',
    name: 'Katana & Matcha Alley',
    japaneseName: '刀剣・宇治抹茶横丁',
    startDist: 175,
    endDist: 275,
    floorColor: 0xdfd3be,
    accentColor: 0xb91c1c,
  },
  {
    id: 'concourse',
    name: 'Golden Castle Hall',
    japaneseName: '黄金天守コンコース',
    startDist: 275,
    endDist: 380,
    floorColor: 0xd6cfc2,
    accentColor: 0xf59e0b,
  },
  {
    id: 'escalators',
    name: 'Arashiyama Bamboo Walk',
    japaneseName: '嵐山・竹林エスカレーター',
    startDist: 380,
    endDist: 475,
    floorColor: 0xcbd5c0,
    accentColor: 0x15803d,
  },
  {
    id: 'long_corridor',
    name: 'Chochin Lantern Bridge',
    japaneseName: '提灯ライト連絡回廊',
    startDist: 475,
    endDist: 560,
    floorColor: 0xd5c9b6,
    accentColor: 0xea580c,
  },
  {
    id: 'platform',
    name: 'Shogun Track 9',
    japaneseName: '9番線 将軍新幹線ホーム',
    startDist: 560,
    endDist: 640,
    floorColor: 0xccc5ba,
    accentColor: 0xb91c1c,
  },
];

export const OSAKA_ZONES: StationZoneDef[] = [
  {
    id: 'entrance',
    name: 'Dotonbori Neon Gate',
    japaneseName: '道頓堀・ネオン入口',
    startDist: 0,
    endDist: 90,
    floorColor: 0x3b4254,
    accentColor: 0xf59e0b,
  },
  {
    id: 'ticket_gates',
    name: 'Namba Midnight Gates',
    japaneseName: '難波・深夜自動改札',
    startDist: 90,
    endDist: 185,
    floorColor: 0x363e52,
    accentColor: 0x06b6d4,
  },
  {
    id: 'shopping_corridor',
    name: 'Takoyaki & Crab Alley',
    japaneseName: 'たこ焼き・かに道楽横丁',
    startDist: 185,
    endDist: 285,
    floorColor: 0x453937,
    accentColor: 0xea580c,
  },
  {
    id: 'concourse',
    name: 'Midnight Izakaya Strip',
    japaneseName: '深夜居酒屋コンコース',
    startDist: 285,
    endDist: 390,
    floorColor: 0x373f51,
    accentColor: 0xfbbf24,
  },
  {
    id: 'escalators',
    name: 'Namba Open-Edge Walk',
    japaneseName: '難波・線路際歩道',
    startDist: 390,
    endDist: 490,
    floorColor: 0x333c4d,
    accentColor: 0xef4444,
  },
  {
    id: 'long_corridor',
    name: 'Dotonbori Canal Bridge',
    japaneseName: '道頓堀・川沿い回廊',
    startDist: 490,
    endDist: 585,
    floorColor: 0x2f3b52,
    accentColor: 0xf97316,
  },
  {
    id: 'platform',
    name: 'Namba Express Plat 3',
    japaneseName: '3番線 難波ラピートホーム',
    startDist: 585,
    endDist: 680,
    floorColor: 0x3b3b42,
    accentColor: 0xef4444,
  },
];

export const SHIBUYA_ZONES: StationZoneDef[] = [
  {
    id: 'entrance',
    name: 'Shibuya Scramble Crossing',
    japaneseName: '渋谷スクランブル交差点',
    startDist: 0,
    endDist: 105,
    floorColor: 0x1e2430,
    accentColor: 0xf43f5e,
  },
  {
    id: 'ticket_gates',
    name: 'Center-Gai Neon Portal',
    japaneseName: 'センター街・地下鉄入口',
    startDist: 105,
    endDist: 175,
    floorColor: 0x222836,
    accentColor: 0x38bdf8,
  },
  {
    id: 'shopping_corridor',
    name: 'Shibuya Subway Stairs',
    japaneseName: '渋谷駅・地下大階段',
    startDist: 175,
    endDist: 295,
    floorColor: 0x334155,
    accentColor: 0xf59e0b,
  },
  {
    id: 'concourse',
    name: 'Subway Concourse Hall',
    japaneseName: '渋谷地下コンコース',
    startDist: 295,
    endDist: 410,
    floorColor: 0x2d3748,
    accentColor: 0x22c55e,
  },
  {
    id: 'escalators',
    name: 'Yamanote Crossing A',
    japaneseName: '山手線・地下踏切A',
    startDist: 410,
    endDist: 525,
    floorColor: 0x283244,
    accentColor: 0xef4444,
  },
  {
    id: 'long_corridor',
    name: 'Yamanote Crossing B',
    japaneseName: '山手線・地下踏切B',
    startDist: 525,
    endDist: 635,
    floorColor: 0x263143,
    accentColor: 0xef4444,
  },
  {
    id: 'platform',
    name: 'Shibuya Platform 1',
    japaneseName: '1番線 渋谷山手ホーム',
    startDist: 635,
    endDist: 720,
    floorColor: 0x2f3542,
    accentColor: 0x22c55e,
  },
];

export const TOTAL_TRACK_DISTANCE = 520;
export const TRAIN_DEPARTURE_SECONDS = 65;

export interface LevelDefinition {
  id: LevelId;
  number: number;
  name: string;
  japaneseName: string;
  stationShortName: string;
  city: string;
  characterId: PlayerCharacterId;
  characterName: string;
  totalMeters: number;
  durationSeconds: number;
  trainName: string;
  departureTimeLabel: string;
  platformLabel: string;
  shortPlatformLabel: string;
  onlyStaffFoul: boolean;
  staffBumpable?: boolean;
  chikanInstantLose?: boolean;
  isKawaiiTheme?: boolean;
  isSamuraiStage?: boolean;
  isDrunkStage?: boolean;
  isGaijinStage?: boolean;
  playable: boolean;
  description: string;
  rulesSummary: string;
  accentColor: string;
  zones: StationZoneDef[];
}

export const GAME_LEVELS: LevelDefinition[] = [
  {
    id: 'tokyo-station',
    number: 1,
    name: 'Tokyo Station Express Dash',
    japaneseName: '東京駅・新幹線ダッシュ',
    stationShortName: 'Tokyo Station (東京駅)',
    city: 'Tokyo',
    characterId: 'bumping_man',
    characterName: 'Bumping Man (ぶつかり男)',
    totalMeters: 520,
    durationSeconds: 65,
    trainName: '08:45 SHINKANSEN',
    departureTimeLabel: '08:45 DEPARTS',
    platformLabel: 'PLATFORM 14',
    shortPlatformLabel: 'Plat 14',
    onlyStaffFoul: false,
    playable: true,
    description:
      '520m morning rush across Tokyo Station to Platform 14 before the 08:45 Shinkansen departs!',
    rulesSummary: 'Bump commuters & Chikan Otoko · Avoid Schoolgirls, Elderly, Staff & Security!',
    accentColor: '#16a34a',
    zones: STATION_ZONES,
  },
  {
    id: 'shinjuku-express',
    number: 2,
    name: 'Kawaii Harajuku-Shinjuku Rush',
    japaneseName: '原宿カワイイ・特急ダッシュ',
    stationShortName: 'Harajuku-Shinjuku (原宿・新宿)',
    city: 'Tokyo · Kawaii Hub',
    characterId: 'school_kid',
    characterName: 'Kawaii Schoolgirl (カワイイ女子高生)',
    totalMeters: 600,
    durationSeconds: 70,
    trainName: '21:15 KAWAII EXPRESS',
    departureTimeLabel: '21:15 DEPARTS',
    platformLabel: 'PLATFORM 7',
    shortPlatformLabel: 'Plat 7',
    onlyStaffFoul: false,
    staffBumpable: true,
    chikanInstantLose: true,
    isKawaiiTheme: true,
    playable: true,
    description:
      'Play as the Kawaii Schoolgirl! Dash 600m through pastel Takeshita Gates, Crepe Alley & Sakura Atrium to Platform 7!',
    rulesSummary: 'Kawaii Rule: Bump EVERYONE (including Station Staff!) · Crash into Chikan Otoko = INSTANT LOSE!',
    accentColor: '#ec4899',
    zones: SHINJUKU_ZONES,
  },
  {
    id: 'kyoto-samurai',
    number: 3,
    name: 'Kyoto Samurai Slash Terminal',
    japaneseName: '京都・サムライ一閃ダッシュ',
    stationShortName: 'Kyoto Samurai Hub (京都侍駅)',
    city: 'Kyoto · Edo Terminal',
    characterId: 'samurai',
    characterName: 'Samurai (サムライ剣豪)',
    totalMeters: 640,
    durationSeconds: 72,
    trainName: '19:30 SHOGUN SHINKANSEN',
    departureTimeLabel: '19:30 DEPARTS',
    platformLabel: 'PLATFORM 9',
    shortPlatformLabel: 'Plat 9',
    onlyStaffFoul: false,
    isSamuraiStage: true,
    playable: true,
    description:
      'Wield your katana as the Samurai! Sprint 640m past Torii Gates & Lantern Bridge—chopping Ninjas & commuters into 3 flying pieces while parrying ninja stars & police gunfire as your armor flies off!',
    rulesSummary: 'Samurai Rule: Chop crowds in 3 pieces! Parry Ninja Shurikens & Police shots with Dash — heavy/projectile hits strip your armor down to polka-dot fundoshi!',
    accentColor: '#d97706',
    zones: KYOTO_SAMURAI_ZONES,
  },
  {
    id: 'osaka-dotonbori',
    number: 4,
    name: 'Midnight Osaka Dotonbori Dash',
    japaneseName: '深夜大阪・酔っ払いダッシュ',
    stationShortName: 'Osaka Dotonbori · Namba (道頓堀・難波)',
    city: 'Osaka · Midnight',
    characterId: 'drunk_salaryman',
    characterName: 'Drunk Salaryman (酔っ払い社員)',
    totalMeters: 680,
    durationSeconds: 76,
    trainName: '23:40 NAMBA RAPID',
    departureTimeLabel: '23:40 DEPARTS',
    platformLabel: 'PLATFORM 3',
    shortPlatformLabel: 'Plat 3',
    onlyStaffFoul: false,
    isDrunkStage: true,
    playable: true,
    description:
      'Stagger 680m through midnight Osaka Dotonbori as the spinning Drunk Salaryman! Both platform edges drop onto live train tracks, going without sake intensifies wobbly drunk vision, and drinking 5 bottles in 18s triggers a 3s "bero bero" vomit stop!',
    rulesSummary:
      'Drunk Rule: Both L/R edges have lethal trains · Drink Sake to steady vision & survive (5 bottles in 18s = 3s Vomit Stop!) · Bump commuters & Chikan; avoid Staff & Schoolgirls!',
    accentColor: '#ea580c',
    zones: OSAKA_ZONES,
  },
  {
    id: 'shibuya-crossing',
    number: 5,
    name: 'Shibuya Crossing Chaos',
    japaneseName: '渋谷スクランブル暴走ダッシュ',
    stationShortName: 'Shibuya Crossing · Station (渋谷)',
    city: 'Tokyo · Shibuya',
    characterId: 'american_gaijin',
    characterName: 'American Gaijin (アメフト外人)',
    totalMeters: 720,
    durationSeconds: 78,
    trainName: '23:55 YAMANOTE FINAL',
    departureTimeLabel: '23:55 DEPARTS',
    platformLabel: 'PLATFORM 1',
    shortPlatformLabel: 'Plat 1',
    onlyStaffFoul: false,
    staffBumpable: true,
    isGaijinStage: true,
    playable: true,
    description:
      'Start outdoors at Shibuya Scramble Crossing, charge downstairs into Shibuya Station, and smash through EVERYTHING in football gear! Heavy hits knock armor pieces off, Sake/Beer ignite Rage Speed, Weed triggers Slow-Mo Super-Jumps — only live Yamanote trains can stop you!',
    rulesSummary:
      'Gaijin Rule: UNSTOPPABLE vs ALL NPCs · Sake/Beer = Rage Speed · Weed = Haze Slow-Mo & Super-Jump · ONLY Trains can stop you!',
    accentColor: '#dc2626',
    zones: SHIBUYA_ZONES,
  },
  {
    id: 'tokyo-underground',
    number: 6,
    name: 'Tokyo Underground Mall',
    japaneseName: '東京地下街',
    stationShortName: 'Otemachi Hub (大手町駅)',
    city: 'Tokyo',
    characterId: 'bumping_man',
    characterName: 'Bumping Man',
    totalMeters: 760,
    durationSeconds: 85,
    trainName: 'MARUNOUCHI LAST',
    departureTimeLabel: '23:55 DEPARTS',
    platformLabel: 'PLATFORM 2',
    shortPlatformLabel: 'Plat 2',
    onlyStaffFoul: false,
    playable: false,
    description:
      'Labyrinthine subterranean shopping corridors with tight corners and heavy patrols.',
    rulesSummary: 'Coming soon in next tour stop.',
    accentColor: '#7c3aed',
    zones: STATION_ZONES,
  },
];

export function getLevelById(id: LevelId): LevelDefinition {
  return GAME_LEVELS.find((lvl) => lvl.id === id) ?? GAME_LEVELS[0];
}

export type DailyConstraintId =
  | 'no_jumping'
  | 'one_life'
  | 'hyper_speed'
  | 'no_abilities'
  | 'staff_only_foul';

export type DailyObjectiveType = 'bumps' | 'combo' | 'score' | 'survive';

export interface DailyWorldOptions {
  seed: number;
  zones: StationZoneDef[];
  totalDistance: number;
  isNightTheme: boolean;
  accentColor: number;
  skyColor: number;
}

export interface DailyChallengeConfig {
  dateKey: string;
  seed: number;
  title: string;
  japaneseTitle: string;
  stationShortName: string;
  characterId: PlayerCharacterId;
  characterName: string;
  totalMeters: number;
  durationSeconds: number;
  trainName: string;
  departureTimeLabel: string;
  platformLabel: string;
  shortPlatformLabel: string;
  onlyStaffFoul: boolean;
  constraintId: DailyConstraintId;
  constraintLabel: string;
  constraintDescription: string;
  objectiveType: DailyObjectiveType;
  objectiveTarget: number;
  objectiveLabel: string;
  startLives: number;
  maxLives: number;
  noJumping: boolean;
  noAbilities: boolean;
  speedScale: number;
  scoreBonusPct: number;
  isNightTheme: boolean;
  skyColor: number;
  accentColor: number;
  accentHex: string;
  zones: StationZoneDef[];
}

export interface DailyChallengeRecord {
  dateKey: string;
  bestScore: number;
  attempts: number;
  completed: boolean;
  streak: number;
  lastCompletedDateKey: string | null;
}

export type QualityPreset = 'auto' | 'low' | 'medium' | 'high';
export type ResolvedQualityTier = 'low' | 'medium' | 'high';

export type RadioStationId = 'lofi-station' | 'city-pop' | 'festival-drums';

export interface RadioStationInfo {
  id: RadioStationId;
  frequency: string;
  shortName: string;
  name: string;
  japaneseName: string;
  subtitle: string;
  baseBpm: number;
  maxBpm: number;
}

export const RADIO_STATIONS: RadioStationInfo[] = [
  {
    id: 'lofi-station',
    frequency: '88.4 FM',
    shortName: 'EKI LO-FI',
    name: 'Eki Midnight Lo-Fi',
    japaneseName: '駅ローファイ',
    subtitle: 'Lo-Fi Train Station Beats',
    baseBpm: 86,
    maxBpm: 116,
  },
  {
    id: 'city-pop',
    frequency: '92.8 FM',
    shortName: 'CITY POP',
    name: 'Shibuya 1984 City Pop',
    japaneseName: '渋谷シティポップ',
    subtitle: 'High-Tempo City Pop',
    baseBpm: 128,
    maxBpm: 168,
  },
  {
    id: 'festival-drums',
    frequency: '104.2 FM',
    shortName: 'MATSURI',
    name: 'Matsuri Taiko Rush',
    japaneseName: '祭り太鼓ラッシュ',
    subtitle: 'Chaotic Festival Drums',
    baseBpm: 134,
    maxBpm: 212,
  },
];

export interface GameSettings {
  cameraSensitivity: number; // 0.4 to 1.8
  sfxVolume: number; // 0 to 1
  ambienceVolume: number; // 0 to 1
  voiceVolume: number; // 0 to 1
  showTargetIndicators: boolean;
  haptics: boolean;
  voiceOvers: boolean;
  qualityPreset: QualityPreset;
  showFpsCounter: boolean;
  radioStation: RadioStationId;
}

export const DEFAULT_SETTINGS: GameSettings = {
  cameraSensitivity: 1.0,
  sfxVolume: 0.85,
  ambienceVolume: 0.55,
  voiceVolume: 1.0,
  showTargetIndicators: true,
  haptics: true,
  voiceOvers: true,
  qualityPreset: 'auto',
  showFpsCounter: false,
  radioStation: 'city-pop',
};

export interface HighScoreEntry {
  id: string;
  score: number;
  bumps: number;
  maxCombo: number;
  perfectBumps: number;
  obstaclesDodged: number;
  levelId: string;
  outcome: 'caught_train' | 'missed_train' | 'caught';
  date: string;
}

export interface FloatingPopup {
  id: number;
  x: number; // screen px
  y: number; // screen px
  text: string;
  subtext?: string;
  variant: 'score' | 'combo' | 'perfect' | 'dodge' | 'warning' | 'danger' | 'sumo';
  createdAt: number;
  comboCount?: number;
  emphasis?: 'normal' | 'medium' | 'large' | 'chain';
}

export interface GameOverSummary {
  levelId: LevelId;
  levelNumber: number;
  levelName: string;
  characterId?: PlayerCharacterId;
  trainLabel: string;
  platformLabel: string;
  onlyStaffFoul: boolean;
  staffBumpable?: boolean;
  chikanInstantLose?: boolean;
  isKawaiiTheme?: boolean;
  isSamuraiStage?: boolean;
  isDrunkStage?: boolean;
  isGaijinStage?: boolean;
  isGoalFinish?: boolean;
  gearBrokenCount?: number;
  armorLostCount?: number;
  deflects?: number;
  pickupsConsumed?: number;
  isDailyChallenge?: boolean;
  dailyDateKey?: string;
  dailyConstraintLabel?: string;
  dailyObjectiveLabel?: string;
  dailyObjectiveProgress?: string;
  dailyObjectiveMet?: boolean;
  dailyCompleted?: boolean;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  bumps: number;
  chops?: number;
  sakeCollected?: number;
  maxCombo: number;
  perfectBumps: number;
  obstaclesDodged: number;
  distanceMeters: number;
  totalMeters: number;
  timeRemaining: number;
  outcome: 'caught_train' | 'missed_train' | 'caught';
  lossKind?: 'passed_out' | 'train_hit';
  trackFallSide?: 'left' | 'right';
  headline: string;
  reason: string;
  hitArchetype?: NpcArchetype;
}

export interface NpcBubble {
  npcId: number;
  x: number;
  y: number;
  jp: string;
  gloss: string;
  style: 'thought' | 'speech';
  isDangerous: boolean;
  isBump: boolean;
}

export interface HudSnapshot {
  levelId: LevelId;
  levelNumber: number;
  levelName: string;
  characterId: PlayerCharacterId;
  characterName: string;
  trainLabel: string;
  departureTimeLabel: string;
  platformLabel: string;
  shortPlatformLabel: string;
  onlyStaffFoul: boolean;
  staffBumpable?: boolean;
  chikanInstantLose?: boolean;
  isKawaiiTheme?: boolean;
  stage2ItemsLeft?: number;
  stage2OutfitLabel?: string;
  stage2CutePrintName?: string;
  isSamuraiStage?: boolean;
  samuraiArmor?: Record<SamuraiArmorPiece, boolean>;
  isDrunkStage?: boolean;
  isGaijinStage?: boolean;
  isGoalFinale?: boolean;
  finaleFadeRatio?: number;
  gaijinGear?: Record<GaijinGearPiece, boolean>;
  fumbleActive?: boolean;
  gaijinRageRatio?: number;
  gaijinWeedRatio?: number;
  trainCrossingAlert?: boolean;
  sakeMeter?: number;
  isDrunkSpinning?: boolean;
  nearTrackEdge?: boolean;
  nearTrackEdgeSide?: 'left' | 'right' | null;
  drunkLevelLabel?: string;
  recentSakeCount?: number;
  isVomiting?: boolean;
  vomitCooldownRemaining?: number;
  isStageIntro?: boolean;
  introCountdown?: number;
  introJapaneseLine?: string;
  introEnglishLine?: string;
  isDailyChallenge?: boolean;
  dailyDateKey?: string;
  dailyConstraintLabel?: string;
  dailyObjectiveLabel?: string;
  dailyObjectiveProgress?: string;
  dailyObjectiveMet?: boolean;
  dailyNoJump?: boolean;
  dailyNoAbilities?: boolean;
  score: number;
  bumps: number;
  combo: number;
  comboName: string | null;
  multiplier: number;
  comboTimerRatio: number; // 0 to 1
  maxCombo: number;
  perfectBumps: number;
  obstaclesDodged: number;
  timeRemaining: number; // seconds
  distanceMeters: number;
  totalMeters: number;
  progressRatio: number; // 0 to 1
  currentZoneName: string;
  currentZoneJapanese: string;
  lives: number;
  maxLives: number;
  dangerLevel: number; // 0 to 1 when near dangerous/chaser NPC
  nearestDangerLabel: string | null;
  chaserActive: boolean;
  isFinalSprint: boolean;
  warningMessage: string | null;
  comboBanner: string | null;
  dashCooldownRatio: number; // 0 = ready, 1 = cooling
  speedKmh: number;
  isJumping: boolean;
  isSliding: boolean;
  comboCharge: number; // 0 to 100
  feverActive: boolean;
  feverTimerRatio: number; // 0 to 1
  shieldActive: boolean;
  activePerkLabel: string | null;
  crashFlashRatio: number; // 0 to 1
  bumpFlashRatio: number; // 0 to 1
  samuraiSlashFlashRatio?: number; // 0 to 1
  kanjiBanner?: {
    kanji: string;
    romaji: string;
    sub: string;
    tone: 'hen' | 'saikou' | 'recover';
    ratio: number;
  } | null;
  impactShakePx: number;
  fps?: number;
  activeQualityTier?: ResolvedQualityTier;
  crowdDensityMultiplier?: number; // 1.0 to 2.35
  crowdDensityTier?: 'NORMAL' | 'BUSY' | 'CROWDED' | 'RUSH SURGE';
  crowdDensityRatio?: number; // 0 to 1
  radioStation?: RadioStationId;
  radioOnAir?: boolean;
  radioBpm?: number;
  speechBubbles: NpcBubble[];
}
