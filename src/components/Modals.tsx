import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Home,
  Lock,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react';
import {
  GAME_LEVELS,
  GameOverSummary,
  GameSettings,
  HighScoreEntry,
  NPC_PROFILES,
} from '../types/game';
import { haptics } from '../utils/haptics';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 touch-pan-y">
    <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-slate-700 bg-slate-900 text-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <h2 className="font-arcade text-3xl tracking-wide text-amber-300">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs font-medium text-slate-400">{subtitle}</p>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer touch-manipulation flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="overflow-y-auto touch-pan-y p-5">{children}</div>
    </div>
  </div>
);

/* ---------------- HIGH SCORES MODAL ---------------- */
export const HighScoresModal: React.FC<{
  scores: HighScoreEntry[];
  onClear: () => void;
  onClose: () => void;
}> = ({ scores, onClear, onClose }) => (
  <ModalShell
    title="HIGH SCORES"
    subtitle="Saved locally on this device"
    onClose={onClose}
  >
    {scores.length === 0 ? (
      <div className="py-10 text-center text-slate-400">
        <Award className="mx-auto mb-3 h-10 w-10 text-slate-600" />
        <p className="text-sm font-semibold text-slate-300">
          No runs recorded yet.
        </p>
        <p className="mt-1 text-xs">
          Hit PLAY and race through Tokyo Station to catch the 08:45 Express!
        </p>
      </div>
    ) : (
      <div className="space-y-2">
        {scores.map((entry, idx) => {
          const outcomeLabel =
            entry.outcome === 'caught_train'
              ? 'Caught Train!'
              : entry.outcome === 'missed_train'
                ? 'Missed Train'
                : 'Busted';
          return (
            <div
              key={entry.id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`font-arcade text-2xl w-7 text-center ${
                    idx === 0
                      ? 'text-yellow-300'
                      : idx === 1
                        ? 'text-slate-300'
                        : idx === 2
                          ? 'text-amber-600'
                          : 'text-slate-500'
                  }`}
                >
                  #{idx + 1}
                </span>
                <div>
                  <div className="font-hud text-lg font-bold text-white tabular-nums">
                    {entry.score.toLocaleString()} pts
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {entry.bumps} bumps · Max {Math.max(1, entry.maxCombo)} hits ·{' '}
                    <span
                      className={
                        entry.outcome === 'caught_train'
                          ? 'text-emerald-400 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      {outcomeLabel}
                    </span>
                  </div>
                </div>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {new Date(entry.date).toLocaleDateString()}
              </span>
            </div>
          );
        })}
        <div className="pt-3 flex justify-end">
          <button
            type="button"
            onClick={onClear}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-950/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Reset Scores</span>
          </button>
        </div>
      </div>
    )}
  </ModalShell>
);

/* ---------------- SETTINGS MODAL ---------------- */
export const SettingsModal: React.FC<{
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}> = ({ settings, onChange, onClose }) => (
  <ModalShell
    title="SETTINGS"
    subtitle="Controls, camera & Tokyo Station audio"
    onClose={onClose}
  >
    <div className="space-y-5">
      <div>
        <div className="mb-1.5 flex justify-between text-sm font-bold">
          <span>Camera Sensitivity</span>
          <span className="text-amber-300 tabular-nums">
            {settings.cameraSensitivity.toFixed(1)}x
          </span>
        </div>
        <input
          type="range"
          min="0.4"
          max="1.8"
          step="0.1"
          value={settings.cameraSensitivity}
          onChange={(e) =>
            onChange({
              ...settings,
              cameraSensitivity: parseFloat(e.target.value),
            })
          }
          className="w-full accent-amber-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
        />
      </div>

      <div>
        <div className="mb-1.5 flex justify-between text-sm font-bold">
          <span>SFX Volume (Bumps, Whistles, Gates)</span>
          <span className="text-amber-300 tabular-nums">
            {Math.round(settings.sfxVolume * 100)}%
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.sfxVolume}
          onChange={(e) =>
            onChange({ ...settings, sfxVolume: parseFloat(e.target.value) })
          }
          className="w-full accent-amber-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
        />
      </div>

      <div>
        <div className="mb-1.5 flex justify-between text-sm font-bold">
          <span>Music, Ambience & Train Chimes</span>
          <span className="text-amber-300 tabular-nums">
            {Math.round(settings.ambienceVolume * 100)}%
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.ambienceVolume}
          onChange={(e) =>
            onChange({
              ...settings,
              ambienceVolume: parseFloat(e.target.value),
            })
          }
          className="w-full accent-amber-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
        />
      </div>

      <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 cursor-pointer">
        <div>
          <div className="text-sm font-bold">Target / Danger Floor Rings</div>
          <div className="text-xs text-slate-400">
            Show yellow (bump), orange (obstacle) & red (avoid) rings under NPCs
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.showTargetIndicators}
          onChange={(e) =>
            onChange({ ...settings, showTargetIndicators: e.target.checked })
          }
          className="h-5 w-5 accent-amber-400"
        />
      </label>

      <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 cursor-pointer">
        <div>
          <div className="text-sm font-bold">Mobile Vibration Feedback</div>
          <div className="text-xs text-slate-400">
            Haptic pulses on bumps, jumps, slides, Sumo smashes & game over
            {!haptics.isSupported() ? ' (not supported on this browser)' : ''}
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.haptics}
          onChange={(e) => {
            const enabled = e.target.checked;
            haptics.setEnabled(enabled);
            if (enabled) haptics.uiConfirm();
            onChange({ ...settings, haptics: enabled });
          }}
          className="h-5 w-5 accent-amber-400"
        />
      </label>

      <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 cursor-pointer">
        <div>
          <div className="text-sm font-bold">Japanese Combo Voice-Overs</div>
          <div className="text-xs text-slate-400">
            Arcade Japanese shouts (&ldquo;Sugoi!&rdquo;, &ldquo;Bumping Master!&rdquo;) on high combos
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.voiceOvers}
          onChange={(e) =>
            onChange({ ...settings, voiceOvers: e.target.checked })
          }
          className="h-5 w-5 accent-amber-400"
        />
      </label>

      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-xl bg-amber-400 py-3 font-arcade text-2xl text-slate-950 hover:bg-amber-300"
      >
        DONE
      </button>
    </div>
  </ModalShell>
);

/* ---------------- TARGET GUIDE MODAL (ALL 10 NPC TYPES) ---------------- */
export const TargetGuideModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const allProfiles = Object.values(NPC_PROFILES);
  const bumpables = allProfiles.filter(
    (p) => p.category === 'target' || p.category === 'bonus'
  );
  const hazards = allProfiles.filter(
    (p) =>
      p.category === 'dangerous' ||
      p.category === 'chaser' ||
      p.category === 'obstacle'
  );

  return (
    <ModalShell
      title="CROWD & TARGET GUIDE"
      subtitle="All 11 Tokyo Station characters — know who to bump vs avoid!"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>Valid & Bonus Targets (Yellow/Gold/Magenta Ring)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {bumpables.map((t) => (
              <div
                key={t.archetype}
                className={`rounded-xl border p-3 ${
                  t.archetype === 'chikan_otoko'
                    ? 'border-fuchsia-500/60 bg-fuchsia-950/35'
                    : 'border-emerald-500/30 bg-slate-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-sm text-white">{t.label}</span>
                  <span className="font-hud text-xs font-bold text-amber-300 tabular-nums">
                    +{t.basePoints}{t.archetype === 'chikan_otoko' ? ' · +1 LIFE' : ''}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {t.japaneseLabel} · {t.description}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-red-400">
            <ShieldAlert className="h-4 w-4" />
            <span>Dangers, Chasers & Moving Obstacles</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {hazards.map((p) => (
              <div
                key={p.archetype}
                className={`rounded-xl border p-3 ${
                  p.category === 'obstacle'
                    ? 'border-orange-500/40 bg-slate-950/70'
                    : 'border-red-500/40 bg-slate-950/70'
                }`}
              >
                <div
                  className={`font-bold text-sm ${
                    p.category === 'obstacle' ? 'text-orange-300' : 'text-red-300'
                  }`}
                >
                  {p.label}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {p.japaneseLabel} · {p.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};

/* ---------------- STAGES / PROGRESSION MODAL ---------------- */
export const LevelsModal: React.FC<{
  onPlayLevelOne: () => void;
  onClose: () => void;
}> = ({ onPlayLevelOne, onClose }) => (
  <ModalShell
    title="JAPAN TOUR STAGES"
    subtitle="Level 1 playable now · Future cities planned"
    onClose={onClose}
  >
    <div className="space-y-2.5">
      {GAME_LEVELS.map((lvl) => (
        <div
          key={lvl.id}
          className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
            lvl.playable
              ? 'border-emerald-500/50 bg-slate-950/85'
              : 'border-slate-800 bg-slate-950/40 opacity-75'
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="font-arcade text-xl text-amber-300">
                STAGE {lvl.number}: {lvl.name}
              </span>
            </div>
            <div className="text-xs font-bold text-slate-300">
              {lvl.japaneseName} · {lvl.city}
            </div>
            <p className="mt-1 text-xs text-slate-400">{lvl.description}</p>
          </div>

          {lvl.playable ? (
            <button
              type="button"
              onClick={onPlayLevelOne}
              className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2 font-arcade text-lg text-slate-950 hover:bg-emerald-400"
            >
              PLAY
            </button>
          ) : (
            <div className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-400">
              <Lock className="h-3.5 w-3.5" />
              <span>Soon</span>
            </div>
          )}
        </div>
      ))}
    </div>
  </ModalShell>
);

/* ---------------- PAUSE MODAL ---------------- */
export const PauseModal: React.FC<{
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}> = ({ onResume, onRestart, onSettings, onMainMenu }) => (
  <ModalShell title="PAUSED" subtitle="Catch your breath — the 08:45 train awaits">
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={onResume}
        className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 font-arcade text-2xl text-slate-950 hover:bg-amber-300"
      >
        <Play className="h-5 w-5 fill-slate-950" />
        <span>RESUME</span>
      </button>
      <button
        type="button"
        onClick={onRestart}
        className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 font-hud text-sm font-bold uppercase tracking-wider text-white hover:bg-slate-700"
      >
        <RotateCcw className="h-4 w-4" />
        <span>Restart Run</span>
      </button>
      <button
        type="button"
        onClick={onSettings}
        className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 font-hud text-sm font-bold uppercase tracking-wider text-white hover:bg-slate-700"
      >
        <Settings className="h-4 w-4" />
        <span>Settings</span>
      </button>
      <button
        type="button"
        onClick={onMainMenu}
        className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950 py-3 font-hud text-sm font-bold uppercase tracking-wider text-slate-300 hover:bg-slate-800"
      >
        <Home className="h-4 w-4" />
        <span>Main Menu</span>
      </button>
    </div>
  </ModalShell>
);

/* ---------------- GAME OVER MODAL ---------------- */
export const GameOverModal: React.FC<{
  summary: GameOverSummary;
  onRetry: () => void;
  onMainMenu: () => void;
}> = ({ summary, onRetry, onMainMenu }) => {
  const isCaught = summary.outcome === 'caught';
  const isWin = summary.outcome === 'caught_train';

  const headerGrad = isWin
    ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600'
    : isCaught
      ? 'bg-gradient-to-r from-red-700 via-red-600 to-orange-600'
      : 'bg-gradient-to-r from-amber-600 via-orange-600 to-rose-700';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border-4 border-slate-950 bg-slate-900 text-white shadow-2xl">
        <div className={`px-5 py-4 text-center ${headerGrad}`}>
          <div className="flex items-center justify-center gap-2">
            {isWin ? (
              <TrainFront className="h-7 w-7 text-yellow-300" />
            ) : isCaught ? (
              <AlertTriangle className="h-7 w-7 text-yellow-300" />
            ) : (
              <Award className="h-7 w-7 text-yellow-300" />
            )}
            <h2 className="font-arcade text-3xl sm:text-4xl tracking-wide text-white arcade-stroke-sm">
              {summary.headline}
            </h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm font-semibold text-white/95">
            {summary.reason}
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Final Score
              </div>
              <div className="font-arcade text-4xl text-yellow-300 tabular-nums">
                {summary.score.toLocaleString()}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Best Score
              </div>
              <div className="font-arcade text-3xl text-white tabular-nums">
                {summary.bestScore.toLocaleString()}
              </div>
              {summary.isNewBest && (
                <div className="text-[11px] font-black uppercase text-emerald-400">
                  NEW HIGH SCORE!
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800">
              <div className="text-xs text-slate-400">Distance</div>
              <div className="font-hud text-lg font-bold text-sky-300 tabular-nums">
                {summary.distanceMeters}m / {summary.totalMeters}m
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800">
              <div className="text-xs text-slate-400">Best Combo</div>
              <div className="font-hud text-lg font-bold text-fuchsia-400 tabular-nums">
                {Math.max(1, summary.maxCombo)} hits
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800">
              <div className="text-xs text-slate-400">Bumps</div>
              <div className="font-hud text-lg font-bold tabular-nums">
                {summary.bumps} ({summary.perfectBumps} Perfect)
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800">
              <div className="text-xs text-slate-400">Dodged Obstacles</div>
              <div className="font-hud text-lg font-bold text-emerald-400 tabular-nums">
                {summary.obstaclesDodged}
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onRetry}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-slate-950 bg-gradient-to-b from-yellow-300 to-amber-500 py-3 font-arcade text-2xl text-slate-950 shadow-[0_4px_0_#0f172a] hover:brightness-105 active:translate-y-0.5"
            >
              <RotateCcw className="h-5 w-5" />
              <span>RETRY</span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-slate-700 bg-slate-800 py-3 font-arcade text-2xl text-white hover:bg-slate-700"
            >
              <Home className="h-5 w-5" />
              <span>MENU</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
