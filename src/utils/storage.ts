import {
  DailyChallengeRecord,
  DEFAULT_SETTINGS,
  GameSettings,
  HighScoreEntry,
} from '../types/game';
import { getPreviousUtcKey, getTodayUtcKey } from '../game/dailyChallenge';

const HIGH_SCORES_KEY = 'bumping_man_high_scores_v1';
const SETTINGS_KEY = 'bumping_man_settings_v1';
const DAILY_RECORD_KEY = 'bumping_man_daily_v1';

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(HIGH_SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHighScore(entry: HighScoreEntry): HighScoreEntry[] {
  const existing = loadHighScores();
  const next = [...existing, entry]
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
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadDailyRecord(todayKey = getTodayUtcKey()): DailyChallengeRecord {
  const prevKey = getPreviousUtcKey(todayKey);
  try {
    const raw = localStorage.getItem(DAILY_RECORD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyChallengeRecord;
      if (parsed.dateKey === todayKey) {
        return parsed;
      }
      // New 24-hour day: reset today's bestScore/attempts/completed while preserving streak if completed yesterday
      const keepStreak = parsed.lastCompletedDateKey === prevKey ? parsed.streak : 0;
      const fresh: DailyChallengeRecord = {
        dateKey: todayKey,
        bestScore: 0,
        attempts: 0,
        completed: false,
        streak: keepStreak,
        lastCompletedDateKey: parsed.lastCompletedDateKey ?? null,
      };
      localStorage.setItem(DAILY_RECORD_KEY, JSON.stringify(fresh));
      return fresh;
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
  const current = loadDailyRecord(dateKey);
  const prevKey = getPreviousUtcKey(dateKey);
  let nextStreak = current.streak;
  let nextLastCompleted = current.lastCompletedDateKey;

  if (dailyCompleted && !current.completed) {
    nextStreak = current.lastCompletedDateKey === prevKey ? current.streak + 1 : 1;
    nextLastCompleted = dateKey;
  }

  const next: DailyChallengeRecord = {
    dateKey,
    bestScore: Math.max(current.bestScore, score),
    attempts: current.attempts + 1,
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
