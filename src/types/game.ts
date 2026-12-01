export type GameScreen = 'menu' | 'playing' | 'paused' | 'gameover';

export type NpcArchetype =
  | 'salaryman'
  | 'headphone_guy'
  | 'tourist'
  | 'sleeping_salaryman'
  | 'sumo'
  | 'schoolgirl'
  | 'elderly_woman'
  | 'security_guard'
  | 'delivery_worker'
  | 'ramen_customer'
  | 'chikan_otoko';

export type NpcCategory = 'target' | 'bonus' | 'dangerous' | 'chaser' | 'obstacle';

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
  chikan_otoko: {
    archetype: 'chikan_otoko',
    category: 'bonus',
    label: 'Chikan Otoko',
    japaneseLabel: '痴漢男',
    basePoints: 1000,
    speed: 2.6,
    description: 'Rare trenchcoat creep weaving lanes. Highest points (+1000) & grants +1 EXTRA LIFE!',
  },
  schoolgirl: {
    archetype: 'schoolgirl',
    category: 'dangerous',
    label: 'Schoolgirl',
    japaneseLabel: '女子高生',
    basePoints: 0,
    speed: 2.3,
    description: 'Sailor uniform & red ribbon. Avoid! Resets combo & adds foul.',
    gameOverHeadline: 'EXPELLED FROM TOKYO STATION!',
    gameOverReason:
      'Too many fouls! Bumping school students brought station security down on you.',
  },
  elderly_woman: {
    archetype: 'elderly_woman',
    category: 'dangerous',
    label: 'Elderly Woman',
    japaneseLabel: 'おばあちゃん',
    basePoints: 0,
    speed: 1.1,
    description: 'Cardigan & walking cane. Avoid! Resets combo & adds foul.',
    gameOverHeadline: 'SHAMEFUL FOUL!',
    gameOverReason:
      'You bumped too many elderly passengers! Every commuter in Tokyo glared you out of the station.',
  },
  security_guard: {
    archetype: 'security_guard',
    category: 'chaser',
    label: 'Station Security Guard',
    japaneseLabel: '駅警備員',
    basePoints: 0,
    speed: 4.8,
    description: 'Blue uniform & whistle. Actively chases you across lanes! Instant bust if caught.',
    gameOverHeadline: 'BUSTED BY STATION SECURITY!',
    gameOverReason:
      'A Tokyo Station Security Guard tracked you down and tackled you before the train departed!',
  },
  delivery_worker: {
    archetype: 'delivery_worker',
    category: 'obstacle',
    label: 'Delivery Worker',
    japaneseLabel: '配達員',
    basePoints: 0,
    speed: 3.0,
    description: 'Pushing a tall parcel cart. Moving obstacle — switch lanes or jump!',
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
  startDist: number; // meters from start (0 to 520)
  endDist: number;
  floorColor: number;
  accentColor: number;
}

export const STATION_ZONES: StationZoneDef[] = [
  {
    id: 'entrance',
    name: 'Station Entrance',
    japaneseName: '中央口エントランス',
    startDist: 0,
    endDist: 70,
    floorColor: 0xddd7ca,
    accentColor: 0x16a34a,
  },
  {
    id: 'ticket_gates',
    name: 'Ticket Gates',
    japaneseName: '自動改札エリア',
    startDist: 70,
    endDist: 145,
    floorColor: 0xd5dbe3,
    accentColor: 0x0ea5e9,
  },
  {
    id: 'shopping_corridor',
    name: 'Underground Shopping',
    japaneseName: '東京地下街モール',
    startDist: 145,
    endDist: 225,
    floorColor: 0xe7dfd3,
    accentColor: 0xea580c,
  },
  {
    id: 'concourse',
    name: 'Busy Concourse',
    japaneseName: '中央コンコース',
    startDist: 225,
    endDist: 315,
    floorColor: 0xddd7ca,
    accentColor: 0x16a34a,
  },
  {
    id: 'escalators',
    name: 'Station Escalators',
    japaneseName: 'エスカレーター通路',
    startDist: 315,
    endDist: 395,
    floorColor: 0xcbd5e1,
    accentColor: 0x2563eb,
  },
  {
    id: 'long_corridor',
    name: 'Express Corridor',
    japaneseName: '連絡ロング通路',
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

export const TOTAL_TRACK_DISTANCE = 520;
export const TRAIN_DEPARTURE_SECONDS = 65;

export interface LevelDefinition {
  id: string;
  number: number;
  name: string;
  japaneseName: string;
  city: string;
  durationSeconds: number;
  playable: boolean;
  description: string;
  accentColor: string;
}

export const GAME_LEVELS: LevelDefinition[] = [
  {
    id: 'tokyo-station',
    number: 1,
    name: 'Tokyo Station Express Dash',
    japaneseName: '東京駅・新幹線ダッシュ',
    city: 'Tokyo',
    durationSeconds: TRAIN_DEPARTURE_SECONDS,
    playable: true,
    description:
      '520m nonstop sprint from Station Entrance through Ticket Gates, Shopping Mall, Concourse, Escalators & Corridors to Platform 14 before the 08:45 train departs!',
    accentColor: '#16a34a',
  },
  {
    id: 'shibuya-crossing',
    number: 2,
    name: 'Shibuya Scramble Crossing',
    japaneseName: '渋谷スクランブル交差点',
    city: 'Tokyo',
    durationSeconds: 75,
    playable: false,
    description:
      'Diagonal crosswalk chaos under neon billboards with countdown traffic lights.',
    accentColor: '#0284c7',
  },
  {
    id: 'osaka-dotonbori',
    number: 3,
    name: 'Osaka Dotonbori',
    japaneseName: '大阪・道頓堀',
    city: 'Osaka',
    durationSeconds: 75,
    playable: false,
    description:
      'Canal-side food stalls, giant crab signs, and bustling Kansai crowds.',
    accentColor: '#ea580c',
  },
  {
    id: 'kyoto-shopping',
    number: 4,
    name: 'Kyoto Shopping Streets',
    japaneseName: '京都・錦市場',
    city: 'Kyoto',
    durationSeconds: 80,
    playable: false,
    description:
      'Narrow covered arcade streets filled with tourists, lanterns, and rickshaws.',
    accentColor: '#b91c1c',
  },
  {
    id: 'tokyo-underground',
    number: 5,
    name: 'Tokyo Underground Mall',
    japaneseName: '東京地下街',
    city: 'Tokyo',
    durationSeconds: 85,
    playable: false,
    description:
      'Labyrinthine subterranean shopping corridors with tight corners and heavy patrols.',
    accentColor: '#7c3aed',
  },
];

export interface GameSettings {
  cameraSensitivity: number; // 0.4 to 1.8
  sfxVolume: number; // 0 to 1
  ambienceVolume: number; // 0 to 1
  showTargetIndicators: boolean;
  haptics: boolean;
  voiceOvers: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  cameraSensitivity: 1.0,
  sfxVolume: 0.85,
  ambienceVolume: 0.55,
  showTargetIndicators: true,
  haptics: true,
  voiceOvers: true,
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
}

export interface GameOverSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  bumps: number;
  maxCombo: number;
  perfectBumps: number;
  obstaclesDodged: number;
  distanceMeters: number;
  totalMeters: number;
  timeRemaining: number;
  outcome: 'caught_train' | 'missed_train' | 'caught';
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
  speechBubbles: NpcBubble[];
}
