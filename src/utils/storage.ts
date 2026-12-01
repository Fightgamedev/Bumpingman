import { DEFAULT_SETTINGS, GameSettings, HighScoreEntry } from '../types/game';

const HIGH_SCORES_KEY = 'bumping_man_high_scores_v1';
const SETTINGS_KEY = 'bumping_man_settings_v1';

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
