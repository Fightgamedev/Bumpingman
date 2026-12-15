import React from 'react';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  Flame,
  Home,
  Lock,
  Play,
  Radio,
  RotateCcw,
  Settings,
  ShieldAlert,
  TrainFront,
  Trash2,
  Volume2,
  Wine,
  X,
} from 'lucide-react';
import {
  DailyChallengeConfig,
  DailyChallengeRecord,
  GAME_LEVELS,
  GameOverSummary,
  GameSettings,
  getLevelById,
  HighScoreEntry,
  LevelId,
  NPC_PROFILES,
  QualityPreset,
  RADIO_STATIONS,
  ResolvedQualityTier,
} from '../types/game';
import { haptics } from '../utils/haptics';
import { soundEngine } from '../audio/soundEngine';
import { voiceOverEngine, VoicePersona } from '../audio/voiceOverEngine';

const VOICE_PREVIEW_CYCLE: { persona: VoicePersona; label: string }[] = [
  { persona: 'default', label: 'Bumping Man' },
  { persona: 'kawaii', label: 'Kawaii Girl' },
  { persona: 'samurai', label: 'Samurai' },
  { persona: 'drunk', label: 'Drunk Boss' },
  { persona: 'gaijin', label: 'American Gaijin' },
];
let nextVoicePreviewIdx = 0;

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
                    <span className="text-sky-300 font-semibold">
                      {entry.levelId === 'daily-challenge'
                        ? 'Daily'
                        : `Stage ${getLevelById((entry.levelId as LevelId) || 'tokyo-station').number}`}
                    </span>{' '}
                    ·{' '}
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
const QUALITY_OPTIONS: { id: QualityPreset; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

export const SettingsModal: React.FC<{
  settings: GameSettings;
  detectedQualityTier?: ResolvedQualityTier;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}> = ({ settings, detectedQualityTier = 'medium', onChange, onClose }) => (
  <ModalShell
    title="SETTINGS"
    subtitle="Controls, graphics quality & Tokyo Station audio"
    onClose={onClose}
  >
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">Graphics Quality</span>
          <span className="text-xs font-bold uppercase text-amber-300">
            {settings.qualityPreset === 'auto'
              ? `Auto (${detectedQualityTier})`
              : settings.qualityPreset}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-lg bg-slate-900 p-1">
          {QUALITY_OPTIONS.map((opt) => {
            const active = settings.qualityPreset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ...settings, qualityPreset: opt.id })}
                className={`min-h-[40px] cursor-pointer touch-manipulation rounded-md px-2 py-1.5 text-xs font-extrabold uppercase tracking-wide transition-colors ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-slate-400">
          Low &amp; Med skip mirror floor, bloom &amp; soft shadows for smooth mobile FPS while keeping Stage 4/5 screen warp.
        </p>
      </div>

      <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 cursor-pointer">
        <div>
          <div className="text-sm font-bold">Show FPS Counter</div>
          <div className="text-xs text-slate-400">
            Display live frames per second in the top-right gameplay HUD
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.showFpsCounter}
          onChange={(e) =>
            onChange({ ...settings, showFpsCounter: e.target.checked })
          }
          className="h-5 w-5 accent-amber-400"
        />
      </label>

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

      <div>
        <div className="mb-1.5 flex items-center justify-between text-sm font-bold">
          <span>Voice Volume (Main Cast &amp; NPCs)</span>
          <span className="text-amber-300 tabular-nums">
            {Math.round((settings.voiceVolume ?? 1) * 100)}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.voiceVolume ?? 1}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              onChange({ ...settings, voiceVolume: v });
              voiceOverEngine.setVolume(v);
              soundEngine.setVolumes(settings.sfxVolume, settings.ambienceVolume, v);
            }}
            className="flex-1 accent-amber-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
          />
          <button
            type="button"
            onClick={() => {
              const next = VOICE_PREVIEW_CYCLE[nextVoicePreviewIdx % VOICE_PREVIEW_CYCLE.length];
              nextVoicePreviewIdx = (nextVoicePreviewIdx + 1) % VOICE_PREVIEW_CYCLE.length;
              const vol = Math.max(0.2, settings.voiceVolume ?? 1);
              voiceOverEngine.setVolume(vol);
              soundEngine.setVolumes(settings.sfxVolume, settings.ambienceVolume, vol);
              voiceOverEngine.previewVoice(next.persona);
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-400/15 px-3 py-1.5 text-xs font-extrabold text-amber-200 transition-colors hover:bg-amber-400/25"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Test Voice</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-bold">
            <Radio className="h-4 w-4 text-fuchsia-300" />
            <span>Tokyo Radio Station</span>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Press R in-game
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {RADIO_STATIONS.map((st) => {
            const active = (settings.radioStation ?? 'city-pop') === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onChange({ ...settings, radioStation: st.id })}
                className={`cursor-pointer rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-fuchsia-400 bg-fuchsia-950/45 text-white'
                    : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span className={active ? 'text-fuchsia-300' : 'text-slate-400'}>
                    {st.frequency}
                  </span>
                  <span className="text-slate-400">{st.baseBpm} BPM</span>
                </div>
                <div className="mt-0.5 text-xs font-extrabold">{st.shortName}</div>
                <div className="text-[10px] text-slate-400 truncate">{st.subtitle}</div>
              </button>
            );
          })}
        </div>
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

      <label className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 cursor-pointer">
        <div>
          <div className="text-sm font-bold">Mobile Vibration Feedback</div>
          <div className="text-xs text-slate-400">
            Haptic pulses for major impacts, crashes, armor breaks, chain hits &amp; game over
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
          className="h-5 w-5 shrink-0 accent-amber-400"
        />
      </label>

      <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 cursor-pointer">
        <div>
          <div className="text-sm font-bold">Japanese Comedy Voices</div>
          <div className="text-xs text-slate-400">
            All 5 main characters &amp; NPCs shout funny Japanese lines during runs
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

/* ---------------- TARGET GUIDE MODAL (ALL 13 NPC TYPES) ---------------- */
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
      subtitle="All 15 station characters — Stages 1–5 rules!"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-pink-400/50 bg-pink-950/35 p-3 text-xs text-slate-200">
          <div className="font-extrabold uppercase tracking-wider text-pink-300">
            Stage 2 Rule · Kawaii Schoolgirl (原宿・新宿)
          </div>
          <p className="mt-1 leading-snug text-slate-300">
            In Kawaii Stage 2, you can bump{' '}
            <strong className="text-amber-300">EVERYONE including Station Staff</strong>,
            Schoolgirls &amp; Elderly! Only{' '}
            <strong className="text-red-300">Chikan Otoko (INSTANT LOSE!)</strong> &amp;
            Cargo Carts must be avoided!
          </p>
        </div>

        <div className="rounded-xl border border-amber-400/50 bg-red-950/35 p-3 text-xs text-slate-200">
          <div className="font-extrabold uppercase tracking-wider text-amber-300">
            Stage 3 Rule · Kyoto Samurai (京都侍駅)
          </div>
          <p className="mt-1 leading-snug text-slate-300">
            Wield your katana to{' '}
            <strong className="text-sky-300">CHOP targets &amp; darting Ninjas (+350) into 3 FLYING PIECES</strong>!
            Watch out for <strong className="text-sky-300">Ninja Shurikens</strong> &amp;{' '}
            <strong className="text-amber-300">Police Koban Blasters</strong> — time your <strong className="text-cyan-300">Dash</strong> to parry shots (+100)! Hits knock off your 4 armor pieces (<strong className="text-white">Kabuto, Cuirass, Sode, Shins</strong>) down to polka-dot fundoshi!
          </p>
        </div>

        <div className="rounded-xl border border-orange-400/50 bg-amber-950/35 p-3 text-xs text-slate-200">
          <div className="font-extrabold uppercase tracking-wider text-orange-300">
            Stage 4 Rule · Drunk Salaryman (大阪・道頓堀なんば)
          </div>
          <p className="mt-1 leading-snug text-slate-300">
            Watch <strong className="text-red-300">BOTH left &amp; right open platform edges</strong>! Going too long without a <strong className="text-amber-300">Sake Bottle</strong> intensifies your wobbly chromatic vision, while drinking <strong className="text-lime-300">5 bottles in 18s</strong> triggers a <strong className="text-lime-300">3s Bero-Bero vomit stop</strong>! Bump commuters &amp; Chikan; avoid Staff &amp; Schoolgirls!
          </p>
        </div>

        <div className="rounded-xl border border-red-500/55 bg-red-950/45 p-3 text-xs text-slate-200">
          <div className="font-extrabold uppercase tracking-wider text-red-300">
            Stage 5 Rule · American Football Gaijin (渋谷スクランブル · 渋谷駅)
          </div>
          <p className="mt-1 leading-snug text-slate-300">
            Start outside at <strong className="text-amber-300">Shibuya Scramble</strong>, charge down the staircase into <strong className="text-sky-300">Underground Shibuya Station</strong>! Smash <strong className="text-amber-300">EVERYONE including Sumo, Guards &amp; Carts</strong> — your 4-piece gear (<strong className="text-white">Helmet, Pads, Jersey, Cleats</strong>) pops off randomly on heavy hits, yet you stay <strong className="text-red-300">100% UNSTOPPABLE</strong>! Grab <strong className="text-amber-300">Sake/Beer</strong> for Rage speed boost &amp; <strong className="text-emerald-300">Weed</strong> for Slow-Mo + Super-Jump. Only <strong className="text-red-300">Yamanote crossing trains &amp; open Platform 1 tracks</strong> can stop you!
          </p>
        </div>

        <div className="rounded-xl border border-sky-400/45 bg-slate-950/80 p-3 text-xs text-slate-200">
          <div className="font-extrabold uppercase tracking-wider text-sky-300">
            6 NPC Physics &amp; AI Classes
          </div>
          <p className="mt-1 leading-snug text-slate-300">
            <strong className="text-yellow-300">Lightweight</strong> commuters bowl into crowds for up to <strong className="text-yellow-300">3x Chain Combos</strong> · <strong className="text-amber-300">Heavyweight</strong> Sumos &amp; Cargo Carts slow normal bumps unless you <strong className="text-cyan-300">Dash</strong> · <strong className="text-rose-300">Aggressive</strong> Guards telegraph tackle lunges · <strong className="text-fuchsia-300">Nervous</strong> targets panic &amp; juke across lanes!
          </p>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>Valid & Bonus Targets (Yellow/Gold/Cyan/Magenta Ring)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {bumpables.map((t) => (
              <div
                key={t.archetype}
                className={`rounded-xl border p-3 ${
                  t.archetype === 'chikan_otoko'
                    ? 'border-fuchsia-500/60 bg-fuchsia-950/35'
                    : t.archetype === 'ninja'
                      ? 'border-sky-500/55 bg-sky-950/35'
                      : 'border-emerald-500/30 bg-slate-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-sm text-white">{t.label}</span>
                  <span className="font-hud text-xs font-bold text-amber-300 tabular-nums">
                    +{t.basePoints}
                    {t.archetype === 'chikan_otoko' ? ' · S2 LOSE!' : ''}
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
  onPlayLevel: (levelId: LevelId) => void;
  onClose: () => void;
}> = ({ onPlayLevel, onClose }) => (
  <ModalShell
    title="JAPAN TOUR STAGES"
    subtitle="Stages 1–5 playable now · More cities coming soon"
    onClose={onClose}
  >
    <div className="space-y-2.5">
      {GAME_LEVELS.map((lvl) => (
        <div
          key={lvl.id}
          className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
            lvl.playable
              ? lvl.id === 'shinjuku-express'
                ? 'border-pink-400/65 bg-slate-950/85'
                : lvl.id === 'kyoto-samurai'
                  ? 'border-amber-400/65 bg-slate-950/85'
                  : lvl.id === 'osaka-dotonbori'
                    ? 'border-orange-400/65 bg-slate-950/85'
                    : lvl.id === 'shibuya-crossing'
                      ? 'border-red-500/70 bg-slate-950/85'
                      : 'border-emerald-500/50 bg-slate-950/85'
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
              {lvl.japaneseName} · {lvl.city} · {lvl.characterName}
            </div>
            <p className="mt-1 text-xs text-slate-400">{lvl.description}</p>
            {lvl.playable && (
              <p className="mt-0.5 text-[11px] font-bold text-amber-300">
                {lvl.rulesSummary}
              </p>
            )}
          </div>

          {lvl.playable ? (
            <button
              type="button"
              onClick={() => onPlayLevel(lvl.id)}
              className={`cursor-pointer touch-manipulation shrink-0 rounded-xl px-4 py-2 font-arcade text-lg text-slate-950 ${
                lvl.id === 'shinjuku-express'
                  ? 'bg-pink-400 hover:bg-pink-300'
                  : lvl.id === 'kyoto-samurai'
                    ? 'bg-amber-400 hover:bg-amber-300'
                    : lvl.id === 'osaka-dotonbori'
                      ? 'bg-orange-400 hover:bg-orange-300'
                      : lvl.id === 'shibuya-crossing'
                        ? 'bg-red-500 hover:bg-red-400 text-white'
                        : 'bg-emerald-500 hover:bg-emerald-400'
              }`}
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
  trainLabel?: string;
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}> = ({ trainLabel = '08:45 SHINKANSEN', onResume, onRestart, onSettings, onMainMenu }) => (
  <ModalShell title="PAUSED" subtitle={`Catch your breath — the ${trainLabel} awaits`}>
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

/* ---------------- DAILY CHALLENGE BRIEFING MODAL ---------------- */
export const DailyChallengeModal: React.FC<{
  daily: DailyChallengeConfig;
  record: DailyChallengeRecord;
  resetCountdown: string;
  onPlayDaily: () => void;
  onClose: () => void;
}> = ({ daily, record, resetCountdown, onPlayDaily, onClose }) => (
  <ModalShell
    title="DAILY CHALLENGE"
    subtitle={`${daily.dateKey} · Resets in ${resetCountdown} (UTC)`}
    onClose={onClose}
  >
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-400/45 bg-slate-950/85 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-hud text-base font-extrabold text-white">
            {daily.stationShortName}
          </span>
          <span className="text-xs font-bold text-amber-300 tabular-nums">
            {daily.totalMeters}m · {daily.durationSeconds}s
          </span>
        </div>
        <div className="text-xs font-semibold text-slate-300">
          Runner: <strong className="text-white">{daily.characterName}</strong> ·{' '}
          {daily.trainName} ({daily.platformLabel})
        </div>
        {daily.onlyStaffFoul && (
          <div className="text-xs font-bold text-rose-300">
            School Kid Rule: Bump everyone except Station Staff, Security &amp; Carts!
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Active Constraint</span>
          </div>
          <div className="mt-1 font-arcade text-xl text-white">
            {daily.constraintLabel}
          </div>
          <p className="mt-0.5 text-xs text-slate-300 leading-snug">
            {daily.constraintDescription}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Mission Objective</span>
          </div>
          <div className="mt-1 font-arcade text-xl text-white">
            {daily.objectiveLabel}
          </div>
          <p className="mt-0.5 text-xs text-slate-300 leading-snug">
            +{daily.scoreBonusPct}% score multiplier on all bumps today.
          </p>
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">
          Today&apos;s Procedural 7-Zone Layout
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {daily.zones.map((z, idx) => (
            <div
              key={`${z.id}-${idx}`}
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs"
            >
              <span className="font-semibold text-slate-200">
                {idx + 1}. {z.name}
              </span>
              <span className="text-slate-400 tabular-nums">
                {z.startDist}m–{z.endDist}m
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-slate-300 tabular-nums">
          <Flame className="h-4 w-4 text-amber-400" />
          <span>
            Streak: <strong className="text-white">{record.streak}d</strong> ·
            Attempts: <strong className="text-white">{record.attempts}</strong>
          </span>
        </div>
        <div className="font-bold text-amber-300 tabular-nums">
          {record.completed
            ? `✓ Cleared · Best ${record.bestScore.toLocaleString()}`
            : record.bestScore > 0
              ? `Best: ${record.bestScore.toLocaleString()}`
              : 'Unattempted'}
        </div>
      </div>

      <button
        type="button"
        onClick={onPlayDaily}
        className="cursor-pointer touch-manipulation flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-950 bg-gradient-to-b from-yellow-300 to-amber-500 py-3 font-arcade text-2xl text-slate-950 shadow-[0_4px_0_#0f172a] hover:brightness-105"
      >
        <Play className="h-5 w-5 fill-slate-950" />
        <span>PLAY DAILY CHALLENGE</span>
      </button>
    </div>
  </ModalShell>
);

/* ---------------- GAME OVER MODAL ---------------- */
export const GameOverModal: React.FC<{
  summary: GameOverSummary;
  onRetry: () => void;
  onNextLevel?: () => void;
  onMainMenu: () => void;
}> = ({ summary, onRetry, onNextLevel, onMainMenu }) => {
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
            ) : summary.lossKind === 'passed_out' ? (
              <Wine className="h-7 w-7 text-yellow-300" />
            ) : summary.lossKind === 'train_hit' ? (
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

          {summary.isDailyChallenge && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                summary.dailyCompleted
                  ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200'
                  : 'border-amber-500/45 bg-amber-950/30 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between font-extrabold uppercase tracking-wider">
                <span>Daily Mission · {summary.dailyDateKey}</span>
                <span>{summary.dailyCompleted ? '✓ CLEARED' : 'INCOMPLETE'}</span>
              </div>
              <div className="mt-1 text-slate-200">
                Constraint: <strong>{summary.dailyConstraintLabel}</strong> ·
                Goal: <strong>{summary.dailyObjectiveLabel}</strong> (
                <span className="tabular-nums">{summary.dailyObjectiveProgress}</span>)
              </div>
            </div>
          )}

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
              <div className="text-xs text-slate-400">
                {summary.characterId === 'samurai' ? 'Katana 3-Piece Chops' : 'Bumps'}
              </div>
              <div className="font-hud text-lg font-bold tabular-nums">
                {summary.characterId === 'samurai'
                  ? `${summary.chops ?? summary.bumps} Split (${summary.perfectBumps} Perfect)`
                  : `${summary.bumps} (${summary.perfectBumps} Perfect)`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/60 p-2.5 border border-slate-800">
              <div className="text-xs text-slate-400">
                {summary.isDrunkStage
                  ? 'Sake Bottles Drunk'
                  : summary.isGaijinStage
                    ? 'Gear Lost · Pickups'
                    : summary.isSamuraiStage
                      ? 'Armor Lost · Parries'
                      : 'Dodged Obstacles'}
              </div>
              <div className="font-hud text-lg font-bold text-emerald-400 tabular-nums">
                {summary.isDrunkStage
                  ? `${summary.sakeCollected ?? 0} Bottles`
                  : summary.isGaijinStage
                    ? `${summary.gearBrokenCount ?? 0}/4 · ${summary.pickupsConsumed ?? 0} Boosts`
                    : summary.isSamuraiStage
                      ? `${summary.armorLostCount ?? 0}/4 · ${summary.deflects ?? 0} Parries`
                      : summary.obstaclesDodged}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {isWin && onNextLevel && (
              <button
                type="button"
                onClick={onNextLevel}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-950 bg-gradient-to-r from-pink-400 via-fuchsia-400 to-amber-300 py-3 font-arcade text-2xl text-slate-950 shadow-[0_4px_0_#0f172a] hover:brightness-105 active:translate-y-0.5"
              >
                <Play className="h-5 w-5 fill-slate-950" />
                <span>
                  {summary.levelId === 'osaka-dotonbori'
                    ? 'NEXT STAGE 5: SHIBUYA AMERICAN GAIJIN →'
                    : summary.levelId === 'kyoto-samurai'
                      ? 'NEXT STAGE 4: OSAKA DRUNK SALARYMAN →'
                      : summary.levelId === 'shinjuku-express'
                        ? 'NEXT STAGE 3: KYOTO SAMURAI →'
                        : 'NEXT STAGE 2: KAWAII SHINJUKU →'}
                </span>
              </button>
            )}
            <div className="flex gap-3">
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
    </div>
  );
};
