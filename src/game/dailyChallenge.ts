import {
  DailyChallengeConfig,
  DailyConstraintId,
  DailyObjectiveType,
  DailyWorldOptions,
  PlayerCharacterId,
  StationZoneDef,
  StationZoneId,
} from '../types/game';

export function hashString32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayUtcKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousUtcKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return getTodayUtcKey(dt);
}

export function getMsUntilNextDailyReset(now = new Date()): number {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, nextMidnight - now.getTime());
}

export function formatCountdownUntilReset(now = new Date()): string {
  const totalSec = Math.ceil(getMsUntilNextDailyReset(now) / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface HubTheme {
  stationShortName: string;
  japaneseName: string;
  trainPrefix: string;
  isNightTheme: boolean;
  skyColor: number;
  accentColor: number;
  accentHex: string;
  zoneNames: Record<StationZoneId, { name: string; jp: string; floorColor: number; accent: number }>;
}

const DAILY_HUB_THEMES: HubTheme[] = [
  {
    stationShortName: 'Shibuya Hub (渋谷駅)',
    japaneseName: '渋谷スクランブル特急',
    trainPrefix: 'NARITA EXPRESS',
    isNightTheme: true,
    skyColor: 0x0b1026,
    accentColor: 0xf43f5e,
    accentHex: '#f43f5e',
    zoneNames: {
      entrance: { name: 'Hachiko Plaza Gate', jp: 'ハチ公口ゲート', floorColor: 0xd1d5db, accent: 0xf43f5e },
      ticket_gates: { name: 'Yamanote Transfer Gates', jp: '山手線・乗換改札', floorColor: 0xcbd5e1, accent: 0x22c55e },
      shopping_corridor: { name: 'Center-Gai Concourse', jp: 'センター街・地下道', floorColor: 0xd6d3d1, accent: 0xe879f9 },
      concourse: { name: 'Scramble Sky Atrium', jp: 'スクランブルアトリウム', floorColor: 0xe2e8f0, accent: 0x06b6d4 },
      escalators: { name: 'Fukutoshin Deep Shaft', jp: '副都心・高速通路', floorColor: 0x94a3b8, accent: 0x8b5cf6 },
      long_corridor: { name: 'Hikarie Skybridge', jp: 'ヒカリエ連絡橋', floorColor: 0xdbeafe, accent: 0xf59e0b },
      platform: { name: 'Shibuya Rapid Platform', jp: '特急ホーム', floorColor: 0xd6d3d1, accent: 0xf43f5e },
    },
  },
  {
    stationShortName: 'Ikebukuro Cross (池袋駅)',
    japaneseName: '池袋・特快チャレンジ',
    trainPrefix: 'LAVIEW EXPRESS',
    isNightTheme: false,
    skyColor: 0x0f172a,
    accentColor: 0xf59e0b,
    accentHex: '#f59e0b',
    zoneNames: {
      entrance: { name: 'Ikebukuro East Gate', jp: '池袋・東口入口', floorColor: 0xddd7ca, accent: 0xf59e0b },
      ticket_gates: { name: 'Seibu Transfer Gates', jp: '西武線・自動改札', floorColor: 0xd5dbe3, accent: 0x0ea5e9 },
      shopping_corridor: { name: 'Sunshine Ramen Alley', jp: 'サンシャイン横丁', floorColor: 0xe7dfd3, accent: 0xea580c },
      concourse: { name: 'Owl Atrium Hall', jp: 'いけふくろう広場', floorColor: 0xddd7ca, accent: 0x16a34a },
      escalators: { name: 'Marunouchi Escalators', jp: '丸ノ内・加速通路', floorColor: 0xcbd5e1, accent: 0x2563eb },
      long_corridor: { name: 'Tobu Express Tunnel', jp: '東武連絡ロング通路', floorColor: 0xdbeafe, accent: 0x7c3aed },
      platform: { name: 'Ikebukuro Express Track', jp: '特急ホーム', floorColor: 0xd6d3d1, accent: 0xf59e0b },
    },
  },
  {
    stationShortName: 'Shinagawa Hub (品川駅)',
    japaneseName: '品川・超特急デイリー',
    trainPrefix: 'NOZOMI SUPER',
    isNightTheme: false,
    skyColor: 0x0d1b2a,
    accentColor: 0x06b6d4,
    accentHex: '#06b6d4',
    zoneNames: {
      entrance: { name: 'Konan Sky Entrance', jp: '品川・港南口', floorColor: 0xdbeafe, accent: 0x06b6d4 },
      ticket_gates: { name: 'Shinkansen South Gates', jp: '新幹線・南乗換口', floorColor: 0xd5dbe3, accent: 0x2563eb },
      shopping_corridor: { name: 'Ecute Ekiben Arcade', jp: 'エキュート駅弁通り', floorColor: 0xe7dfd3, accent: 0xf59e0b },
      concourse: { name: 'Rainbow Concourse', jp: '中央自由通路', floorColor: 0xe2e8f0, accent: 0x0ea5e9 },
      escalators: { name: 'Keikyu Turbo Walkway', jp: '京急・高速エスカレーター', floorColor: 0xcbd5e1, accent: 0xe11d48 },
      long_corridor: { name: 'Linear Transfer Gallery', jp: 'リニア連絡回廊', floorColor: 0xdbeafe, accent: 0x6366f1 },
      platform: { name: 'Shinagawa Bullet Track', jp: '新幹線・臨時ホーム', floorColor: 0xd6d3d1, accent: 0x06b6d4 },
    },
  },
  {
    stationShortName: 'Akihabara Electric (秋葉原駅)',
    japaneseName: '秋葉原・電脳ラッシュ',
    trainPrefix: 'TSUKUBA RAPID',
    isNightTheme: true,
    skyColor: 0x0a0d22,
    accentColor: 0xd946ef,
    accentHex: '#d946ef',
    zoneNames: {
      entrance: { name: 'Electric Town Gate', jp: '電気街口', floorColor: 0xcbd5e1, accent: 0xd946ef },
      ticket_gates: { name: 'Sobu Overpass Gates', jp: '総武線・連絡改札', floorColor: 0xd1d5db, accent: 0xfacc15 },
      shopping_corridor: { name: 'Neon Retro Arcade', jp: 'ネオン商店街', floorColor: 0xd6d3d1, accent: 0xe879f9 },
      concourse: { name: 'UDX Central Atrium', jp: '中央コンコース', floorColor: 0xcbd5e1, accent: 0x38bdf8 },
      escalators: { name: 'Tsukuba Deep Escalators', jp: 'つくば・高速通路', floorColor: 0x94a3b8, accent: 0x8b5cf6 },
      long_corridor: { name: 'Radio Kaikan Corridor', jp: '連絡スカイ通路', floorColor: 0xe2e8f0, accent: 0xf43f5e },
      platform: { name: 'Akihabara Rapid Track', jp: '快速ホーム', floorColor: 0xd6d3d1, accent: 0xd946ef },
    },
  },
];

interface ConstraintDef {
  id: DailyConstraintId;
  label: string;
  description: string;
  noJumping: boolean;
  noAbilities: boolean;
  startLives: number;
  maxLives: number;
  speedScale: number;
  onlyStaffFoul?: boolean;
  scoreBonusPct: number;
}

const CONSTRAINTS: ConstraintDef[] = [
  {
    id: 'no_jumping',
    label: 'NO JUMPING',
    description: 'Jumping is locked! Weave lanes and slide cleanly under overhead beams.',
    noJumping: true,
    noAbilities: false,
    startLives: 3,
    maxLives: 5,
    speedScale: 1.0,
    scoreBonusPct: 25,
  },
  {
    id: 'one_life',
    label: '1-LIFE SUDDEN DEATH',
    description: 'Zero fouls allowed! A single foul against restricted NPCs ends the run.',
    noJumping: false,
    noAbilities: false,
    startLives: 1,
    maxLives: 1,
    speedScale: 1.04,
    scoreBonusPct: 40,
  },
  {
    id: 'hyper_speed',
    label: 'BULLET SPEED (+22%)',
    description: 'Supercharged run speed from gate to platform! React fast to lane hazards.',
    noJumping: false,
    noAbilities: false,
    startLives: 3,
    maxLives: 5,
    speedScale: 1.22,
    scoreBonusPct: 35,
  },
  {
    id: 'no_abilities',
    label: 'PURE SKILL (NO FEVER)',
    description: 'Fever Blast and Bumper Shield are disabled. Pure shoulder-bump technique!',
    noJumping: false,
    noAbilities: true,
    startLives: 3,
    maxLives: 5,
    speedScale: 1.05,
    scoreBonusPct: 30,
  },
  {
    id: 'staff_only_foul',
    label: 'NO-MERCY RUSH (STAFF ONLY)',
    description: 'You can bump everyone in the station EXCEPT Station Staff & Security!',
    noJumping: false,
    noAbilities: false,
    startLives: 2,
    maxLives: 4,
    speedScale: 1.08,
    onlyStaffFoul: true,
    scoreBonusPct: 30,
  },
];

export function getDailyChallenge(dateKey = getTodayUtcKey()): DailyChallengeConfig {
  const seed = hashString32(`bumping-man-daily:${dateKey}`);
  const rng = createSeededRng(seed);

  const theme = DAILY_HUB_THEMES[Math.floor(rng() * DAILY_HUB_THEMES.length)];
  const constraint = CONSTRAINTS[Math.floor(rng() * CONSTRAINTS.length)];

  const charRoll = rng();
  const characterId: PlayerCharacterId = constraint.onlyStaffFoul
    ? 'school_kid'
    : charRoll < 0.34
      ? 'school_kid'
      : charRoll < 0.67
        ? 'samurai'
        : 'bumping_man';
  const characterName =
    characterId === 'school_kid'
      ? 'Kawaii Schoolgirl (カワイイ女子高生)'
      : characterId === 'samurai'
        ? 'Samurai (サムライ剣豪)'
        : 'Bumping Man (ぶつかり男)';
  const onlyStaffFoul =
    constraint.onlyStaffFoul ?? characterId === 'school_kid';

  // Procedurally shuffle the 5 interior station zone types each day
  const middleTypes: StationZoneId[] = [
    'ticket_gates',
    'shopping_corridor',
    'concourse',
    'escalators',
    'long_corridor',
  ];
  for (let i = middleTypes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [middleTypes[i], middleTypes[j]] = [middleTypes[j], middleTypes[i]];
  }
  const orderedZoneIds: StationZoneId[] = ['entrance', ...middleTypes, 'platform'];

  // Procedural segment distances totaling 540m..630m
  const weights = orderedZoneIds.map((id) =>
    id === 'entrance' || id === 'platform' ? 58 + Math.floor(rng() * 14) : 76 + Math.floor(rng() * 24)
  );
  const rawTotal = weights.reduce((sum, w) => sum + w, 0);
  // Snap cleanly to multiple of 15 for tidy chunking
  const totalMeters = Math.round(rawTotal / 15) * 15;
  const scale = totalMeters / rawTotal;

  let cursor = 0;
  const zones: StationZoneDef[] = orderedZoneIds.map((id, idx) => {
    const meta = theme.zoneNames[id];
    const segLen =
      idx === orderedZoneIds.length - 1
        ? totalMeters - cursor
        : Math.round(weights[idx] * scale);
    const startDist = cursor;
    const endDist = cursor + segLen;
    cursor = endDist;
    return {
      id,
      name: meta.name,
      japaneseName: meta.jp,
      startDist,
      endDist,
      floorColor: meta.floorColor,
      accentColor: meta.accent,
    };
  });

  // Calibrate timer fairly for track length & speed modifier
  const baseSeconds = Math.round((totalMeters / 8.8) * (1 / constraint.speedScale) + 6);
  const durationSeconds = Math.max(52, Math.min(76, baseSeconds));

  // Procedural departure time & platform number
  const hour = 6 + Math.floor(rng() * 17);
  const minute = Math.floor(rng() * 12) * 5;
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const platNum = 1 + Math.floor(rng() * 18);

  // Pick a matching objective alongside catching the train
  const objRoll = rng();
  let objectiveType: DailyObjectiveType = 'bumps';
  let objectiveTarget = 16;
  let objectiveLabel = 'Catch Train + 16 Bumps';

  if (constraint.id === 'one_life') {
    objectiveType = 'survive';
    objectiveTarget = totalMeters;
    objectiveLabel = 'Catch Train w/ 1 Life';
  } else if (objRoll < 0.38) {
    objectiveType = 'bumps';
    objectiveTarget = 16 + Math.floor(rng() * 7); // 16..22
    objectiveLabel = `Catch Train + ${objectiveTarget} Bumps`;
  } else if (objRoll < 0.72) {
    objectiveType = 'combo';
    objectiveTarget = 6 + Math.floor(rng() * 4); // 6..9
    objectiveLabel = `Catch Train + ${objectiveTarget}-Hit Combo`;
  } else {
    objectiveType = 'score';
    objectiveTarget = (36 + Math.floor(rng() * 15)) * 100; // 3600..5000
    objectiveLabel = `Catch Train + ${objectiveTarget.toLocaleString()} Score`;
  }

  return {
    dateKey,
    seed,
    title: `Daily: ${theme.stationShortName.split(' (')[0]}`,
    japaneseTitle: theme.japaneseName,
    stationShortName: theme.stationShortName,
    characterId,
    characterName,
    totalMeters,
    durationSeconds,
    trainName: `${hhmm} ${theme.trainPrefix}`,
    departureTimeLabel: `${hhmm} DEPARTS`,
    platformLabel: `PLATFORM ${platNum}`,
    shortPlatformLabel: `Plat ${platNum}`,
    onlyStaffFoul,
    constraintId: constraint.id,
    constraintLabel: constraint.label,
    constraintDescription: constraint.description,
    objectiveType,
    objectiveTarget,
    objectiveLabel,
    startLives: constraint.startLives,
    maxLives: constraint.maxLives,
    noJumping: constraint.noJumping,
    noAbilities: constraint.noAbilities,
    speedScale: constraint.speedScale,
    scoreBonusPct: constraint.scoreBonusPct,
    isNightTheme: theme.isNightTheme,
    skyColor: theme.skyColor,
    accentColor: theme.accentColor,
    accentHex: theme.accentHex,
    zones,
  };
}

export function toDailyWorldOptions(daily: DailyChallengeConfig): DailyWorldOptions {
  return {
    seed: daily.seed,
    zones: daily.zones,
    totalDistance: daily.totalMeters,
    isNightTheme: daily.isNightTheme,
    accentColor: daily.accentColor,
    skyColor: daily.skyColor,
  };
}
