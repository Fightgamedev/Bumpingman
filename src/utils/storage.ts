import {
  DailyChallengeRecord,
  DEFAULT_SETTINGS,
  GameSettings,
  HighScoreEntry,
  QualityPreset,
  RadioStationId,
} from '../types/game';
import { getPreviousUtcKey, getTodayUtcKey } from '../game/dailyChallenge';

const HIGH_SCORES_KEY = 'bumping_man_high_scores_v1';
const SETTINGS_KEY = 'bumping_man_settings_v1';
const DAILY_RECORD_KEY = 'bumping_man_daily_v1';

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isHighScoreEntry(value: unknown): value is HighScoreEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<HighScoreEntry>;
  return (
    typeof entry.id === 'string' &&
    isFiniteNonNegative(entry.score) &&
    isFiniteNonNegative(entry.bumps) &&
    isFiniteNonNegative(entry.maxCombo) &&
    isFiniteNonNegative(entry.perfectBumps) &&
    isFiniteNonNegative(entry.obstaclesDodged) &&
    typeof entry.levelId === 'string' &&
    (entry.outcome === 'caught_train' ||
      entry.outcome === 'missed_train' ||
      entry.outcome === 'caught') &&
    typeof entry.date === 'string'
  );
}

function sanitizeHighScoreEntry(entry: HighScoreEntry): HighScoreEntry {
  return {
    id: entry.id.slice(0, 80),
    score: Math.floor(clamp(entry.score, 0, 999_999_999)),
    bumps: Math.floor(clamp(entry.bumps, 0, 999_999)),
    maxCombo: Math.floor(clamp(entry.maxCombo, 0, 999_999)),
    perfectBumps: Math.floor(clamp(entry.perfectBumps, 0, 999_999)),
    obstaclesDodged: Math.floor(clamp(entry.obstaclesDodged, 0, 999_999)),
    levelId: entry.levelId.slice(0, 80),
    outcome: entry.outcome,
    date: entry.date.slice(0, 80),
  };
}

function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS;
  const value = raw as Partial<GameSettings>;
  const qualityPresets: QualityPreset[] = ['auto', 'low', 'medium', 'high'];
  const radioStations: RadioStationId[] = ['lofi-station', 'city-pop', 'festival-drums'];

  return {
    cameraSensitivity:
      typeof value.cameraSensitivity === 'number' && Number.isFinite(value.cameraSensitivity)
        ? clamp(value.cameraSensitivity, 0.4, 1.8)
        : DEFAULT_SETTINGS.cameraSensitivity,
    sfxVolume:
      typeof value.sfxVolume === 'number' && Number.isFinite(value.sfxVolume)
        ? clamp(value.sfxVolume, 0, 1)
        : DEFAULT_SETTINGS.sfxVolume,
    ambienceVolume:
      typeof value.ambienceVolume === 'number' && Number.isFinite(value.ambienceVolume)
        ? clamp(value.ambienceVolume, 0, 1)
        : DEFAULT_SETTINGS.ambienceVolume,
    voiceVolume:
      typeof value.voiceVolume === 'number' && Number.isFinite(value.voiceVolume)
        ? clamp(value.voiceVolume, 0, 1)
        : DEFAULT_SETTINGS.voiceVolume,
    showTargetIndicators:
      typeof value.showTargetIndicators === 'boolean'
        ? value.showTargetIndicators
        : DEFAULT_SETTINGS.showTargetIndicators,
    haptics:
      typeof value.haptics === 'boolean' ? value.haptics : DEFAULT_SETTINGS.haptics,
    voiceOvers:
      typeof value.voiceOvers === 'boolean' ? value.voiceOvers : DEFAULT_SETTINGS.voiceOvers,
    qualityPreset:
      typeof value.qualityPreset === 'string' && qualityPresets.includes(value.qualityPreset)
        ? value.qualityPreset
        : DEFAULT_SETTINGS.qualityPreset,
    showFpsCounter:
      typeof value.showFpsCounter === 'boolean'
        ? value.showFpsCounter
        : DEFAULT_SETTINGS.showFpsCounter,
    radioStation:
      typeof value.radioStation === 'string' && radioStations.includes(value.radioStation)
        ? value.radioStation
        : DEFAULT_SETTINGS.radioStation,
  };
}

function isDailyChallengeRecord(value: unknown): value is DailyChallengeRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<DailyChallengeRecord>;
  return (
    typeof record.dateKey === 'string' &&
    isFiniteNonNegative(record.bestScore) &&
    isFiniteNonNegative(record.attempts) &&
    typeof record.completed === 'boolean' &&
    isFiniteNonNegative(record.streak) &&
    (record.lastCompletedDateKey === null ||
      typeof record.lastCompletedDateKey === 'string')
  );
}

function sanitizeDailyRecord(record: DailyChallengeRecord): DailyChallengeRecord {
  return {
    dateKey: record.dateKey.slice(0, 10),
    bestScore: Math.floor(clamp(record.bestScore, 0, 999_999_999)),
    attempts: Math.floor(clamp(record.attempts, 0, 999_999)),
    completed: Boolean(record.completed),
    streak: Math.floor(clamp(record.streak, 0, 999_999)),
    lastCompletedDateKey:
      record.lastCompletedDateKey === null
        ? null
        : record.lastCompletedDateKey.slice(0, 10),
  };
}

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(HIGH_SCORES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isHighScoreEntry)
      .slice(0, 50)
      .map(sanitizeHighScoreEntry)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function saveHighScore(entry: HighScoreEntry): HighScoreEntry[] {
  if (!isHighScoreEntry(entry)) return loadHighScores();
  const existing = loadHighScores();
  const next = [...existing, sanitizeHighScoreEntry(entry)]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  try {
    localStorage.setItem(HIGH_SCORES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearHighScores(): HighScoreEntry[] {
  try {
    localStorage.removeItem(HIGH_SCORES_KEY);
  } catch {
    // ignore
  }
  return [];
}

export function getBestScore(): number {
  const list = loadHighScores();
  return list.length > 0 ? list[0].score : 0;
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // ignore
  }
}

export function loadDailyRecord(todayKey = getTodayUtcKey()): DailyChallengeRecord {
  const prevKey = getPreviousUtcKey(todayKey);
  try {
    const raw = localStorage.getItem(DAILY_RECORD_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isDailyChallengeRecord(parsed)) {
        const record = sanitizeDailyRecord(parsed);
        if (record.dateKey === todayKey) {
          return record;
        }
        // New 24-hour day: reset today's bestScore/attempts/completed while preserving streak if completed yesterday
        const keepStreak = record.lastCompletedDateKey === prevKey ? record.streak : 0;
        const fresh: DailyChallengeRecord = {
          dateKey: todayKey,
          bestScore: 0,
          attempts: 0,
          completed: false,
          streak: keepStreak,
          lastCompletedDateKey: record.lastCompletedDateKey,
        };
        localStorage.setItem(DAILY_RECORD_KEY, JSON.stringify(fresh));
        return fresh;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    dateKey: todayKey,
    bestScore: 0,
    attempts: 0,
    completed: false,
    streak: 0,
    lastCompletedDateKey: null,
  };
}

export function recordDailyAttempt(
  dateKey: string,
  score: number,
  dailyCompleted: boolean
): DailyChallengeRecord {
  const safeDateKey = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey)
    ? dateKey
    : getTodayUtcKey();
  const safeScore = isFiniteNonNegative(score)
    ? Math.floor(clamp(score, 0, 999_999_999))
    : 0;
  const current = loadDailyRecord(safeDateKey);
  const prevKey = getPreviousUtcKey(safeDateKey);
  let nextStreak = current.streak;
  let nextLastCompleted = current.lastCompletedDateKey;

  if (dailyCompleted && !current.completed) {
    nextStreak = current.lastCompletedDateKey === prevKey ? current.streak + 1 : 1;
    nextLastCompleted = safeDateKey;
  }

  const next: DailyChallengeRecord = {
    dateKey: safeDateKey,
    bestScore: Math.max(current.bestScore, safeScore),
    attempts: Math.min(999_999, current.attempts + 1),
    completed: current.completed || dailyCompleted,
    streak: nextStreak,
    lastCompletedDateKey: nextLastCompleted,
  };

  try {
    localStorage.setItem(DAILY_RECORD_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
