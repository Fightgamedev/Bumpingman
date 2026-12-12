import React from 'react';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Gamepad2,
  MapPin,
  Play,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import { ArcadeLogo } from './ArcadeLogo';
import { StageCardArt } from './StageCardArt';
import {
  DailyChallengeConfig,
  DailyChallengeRecord,
  GAME_LEVELS,
  getLevelById,
  LevelId,
} from '../types/game';

interface MainMenuProps {
  selectedLevelId: LevelId;
  onSelectLevel: (id: LevelId) => void;
  bestScore: number;
  dailyChallenge: DailyChallengeConfig;
  dailyRecord: DailyChallengeRecord;
  dailyResetCountdown: string;
  onPlay: () => void;
  onPlayDaily: () => void;
  onOpenDailyModal: () => void;
  onOpenHighScores: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onOpenLevels: () => void;
}

interface StageCardTheme {
  shortLabel: string;
  numColor: string;
  selectedBorder: string;
  idleBorder: string;
}

const STAGE_CARD_THEMES: Record<string, StageCardTheme> = {
  'tokyo-station': {
    shortLabel: 'Tokyo Station',
    numColor: 'text-amber-300',
    selectedBorder:
      'border-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.75),0_0_18px_rgba(245,158,11,0.45)] bg-amber-950/60',
    idleBorder:
      'border-amber-400/35 hover:border-amber-400/75 bg-[#081024]/85',
  },
  'shinjuku-express': {
    shortLabel: 'Harajuku Shinjuku',
    numColor: 'text-pink-400',
    selectedBorder:
      'border-pink-400 shadow-[0_0_0_1px_rgba(244,114,182,0.75),0_0_18px_rgba(236,72,153,0.45)] bg-pink-950/60',
    idleBorder:
      'border-pink-400/35 hover:border-pink-400/75 bg-[#081024]/85',
  },
  'kyoto-samurai': {
    shortLabel: 'Kyoto Samurai',
    numColor: 'text-emerald-400',
    selectedBorder:
      'border-emerald-400 shadow-[0_0_0_1px_rgba(52,211,153,0.75),0_0_18px_rgba(16,185,129,0.45)] bg-emerald-950/60',
    idleBorder:
      'border-emerald-400/35 hover:border-emerald-400/75 bg-[#081024]/85',
  },
  'osaka-dotonbori': {
    shortLabel: 'Osaka Dotonbori',
    numColor: 'text-sky-400',
    selectedBorder:
      'border-sky-400 shadow-[0_0_0_1px_rgba(56,189,248,0.75),0_0_18px_rgba(14,165,233,0.45)] bg-sky-950/60',
    idleBorder:
      'border-sky-400/35 hover:border-sky-400/75 bg-[#081024]/85',
  },
  'shibuya-crossing': {
    shortLabel: 'Shibuya Crossing',
    numColor: 'text-purple-400',
    selectedBorder:
      'border-purple-400 shadow-[0_0_0_1px_rgba(192,132,252,0.75),0_0_18px_rgba(168,85,247,0.45)] bg-purple-950/60',
    idleBorder:
      'border-purple-400/35 hover:border-purple-400/75 bg-[#081024]/85',
  },
};

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedLevelId,
  onSelectLevel,
  bestScore,
  dailyChallenge,
  dailyRecord,
  dailyResetCountdown,
  onPlay,
  onPlayDaily,
  onOpenDailyModal,
  onOpenHighScores,
  onOpenSettings,
  onOpenGuide,
  onOpenLevels,
}) => {
  const isDailySelected = selectedLevelId === 'daily-challenge';
  const activeLevel = getLevelById(
    isDailySelected ? 'tokyo-station' : selectedLevelId
  );
  const playableLevels = GAME_LEVELS.filter((lvl) => lvl.playable);

  return (
    <div className="fixed inset-0 z-30 h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#04091a]/72 via-[#07132f]/28 to-[#020612]/88">
      {/* Subtle atmospheric Tokyo night edge glow keeping the 3D station canvas visible */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(56,189,248,0.14),transparent_55%),radial-gradient(ellipse_at_50%_82%,rgba(251,191,36,0.08),transparent_55%)]"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-md md:max-w-3xl lg:max-w-4xl flex-col justify-evenly sm:justify-between gap-2 sm:gap-3 [@media(max-height:700px)]:justify-between [@media(max-height:700px)]:gap-1 px-3 sm:px-6 pt-[max(10px,env(safe-area-inset-top))] pb-[max(10px,env(safe-area-inset-bottom))]">
        {/* 1. Compact Top Bar: Active Station Location & Best Score */}
        <header className="flex justify-center">
          <div className="flex w-full sm:w-auto max-w-full items-center justify-between sm:justify-center gap-2 sm:gap-4 rounded-xl border border-sky-400/40 bg-[#060d20]/84 px-3 py-1.5 backdrop-blur-md shadow-[0_4px_18px_rgba(2,6,23,0.7)]">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] sm:text-sm font-bold text-slate-100">
              <MapPin className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-400 shrink-0" />
              <span className="truncate">
                {isDailySelected
                  ? `Daily Run: ${dailyChallenge.stationShortName}`
                  : `Stage ${activeLevel.number}: ${activeLevel.stationShortName}`}
              </span>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-slate-500">
              ·
            </span>
            <div className="shrink-0 text-[11px] sm:text-sm font-extrabold text-slate-200 tabular-nums">
              Best:{' '}
              <span className="text-amber-300 font-black">
                {bestScore.toLocaleString()}
              </span>
            </div>
          </div>
        </header>

        {/* 2. Hero Arcade Title & Japanese Subtitle */}
        <div className="flex flex-col items-center justify-center py-0.5 [@media(max-height:700px)]:py-0">
          <ArcadeLogo />
        </div>

        {/* 3. Five Compact Stage-Selection Cards in ONE Horizontal Row */}
        <section aria-label="Stage Selection" className="w-full">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
            {playableLevels.map((lvl) => {
              const selected = lvl.id === selectedLevelId;
              const theme =
                STAGE_CARD_THEMES[lvl.id] ?? STAGE_CARD_THEMES['tokyo-station'];
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => onSelectLevel(lvl.id)}
                  aria-pressed={selected}
                  aria-label={`Stage ${lvl.number}: ${lvl.stationShortName} — ${lvl.characterName} (${lvl.totalMeters}m, ${lvl.durationSeconds}s)`}
                  title={`Stage ${lvl.number}: ${lvl.stationShortName} (${lvl.totalMeters}m · ${lvl.durationSeconds}s)`}
                  className={`group relative cursor-pointer touch-manipulation flex flex-col items-center overflow-hidden rounded-xl border-2 p-1 sm:p-1.5 text-center transition-all backdrop-blur-md active:scale-95 ${
                    selected
                      ? `${theme.selectedBorder} -translate-y-0.5`
                      : theme.idleBorder
                  }`}
                >
                  {/* Stage Number */}
                  <span
                    className={`font-arcade text-xl sm:text-2xl [@media(max-height:700px)]:text-lg leading-none arcade-stroke-sm ${theme.numColor}`}
                  >
                    {lvl.number}
                  </span>

                  {/* Station Artwork */}
                  <div className="mt-0.5 h-12 sm:h-14 md:h-16 [@media(max-height:700px)]:h-8 w-full overflow-hidden rounded-lg border border-white/15 bg-slate-950">
                    <StageCardArt levelId={lvl.id} />
                  </div>

                  {/* Concise Location Name */}
                  <span className="mt-1 font-hud text-[9.5px] sm:text-[11px] font-extrabold leading-[1.1] text-white line-clamp-2 min-h-[21px] sm:min-h-[24px] flex items-center justify-center">
                    {theme.shortLabel}
                  </span>

                  {/* Desktop-only distance & time line */}
                  <span className="hidden md:block mt-0.5 text-[10px] font-bold text-amber-300/90 tabular-nums">
                    {lvl.totalMeters}m · {lvl.durationSeconds}s
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Stage Summary Strip (preserves full character, rules & meters cleanly) */}
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-lg border border-sky-400/20 bg-[#050b1c]/82 px-2.5 py-1 text-center text-[10.5px] sm:text-xs text-slate-200 backdrop-blur-sm">
            <span className="font-bold text-sky-300 truncate max-w-full">
              {isDailySelected
                ? dailyChallenge.characterName
                : activeLevel.characterName}
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-bold text-amber-300 tabular-nums shrink-0">
              {isDailySelected
                ? `${dailyChallenge.totalMeters}m · ${dailyChallenge.durationSeconds}s`
                : `${activeLevel.totalMeters}m · ${activeLevel.durationSeconds}s`}
            </span>
            <span className="hidden md:inline text-slate-400">·</span>
            <span className="hidden md:inline text-slate-300 truncate max-w-xl">
              {isDailySelected
                ? `${dailyChallenge.constraintLabel} · ${dailyChallenge.objectiveLabel}`
                : activeLevel.rulesSummary}
            </span>
          </div>
        </section>

        {/* Responsive Lower Area: Stacked vertically on mobile, balanced 2-col on md+ desktop */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 sm:gap-3 [@media(max-height:700px)]:gap-1.5 items-stretch">
          {/* 4. Compact Daily Challenge Panel */}
          <section
            aria-label="Daily Challenge"
            className="md:col-span-6 flex flex-col justify-between rounded-xl border border-amber-400/55 bg-[#070f23]/90 px-3 py-2 sm:p-3 [@media(max-height:700px)]:py-1.5 backdrop-blur-md shadow-[0_8px_24px_rgba(2,6,23,0.72)]"
          >
            {/* Header Row */}
            <div className="flex items-center justify-between gap-2 text-[10.5px] sm:text-xs font-bold">
              <div className="flex items-center gap-1.5 text-amber-300 truncate">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                <span className="uppercase tracking-wider truncate">
                  Daily Challenge · {dailyChallenge.dateKey}
                </span>
              </div>
              <span className="tabular-nums text-sky-200/90 shrink-0 font-semibold">
                Resets {dailyResetCountdown}
              </span>
            </div>

            {/* Challenge & Reward Row */}
            <div className="mt-1 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-hud text-xs sm:text-sm font-extrabold text-white truncate">
                  {dailyChallenge.stationShortName} · {dailyChallenge.totalMeters}m
                </div>
                <div className="mt-0.5 flex items-start gap-1 text-[10px] sm:text-xs font-semibold text-slate-300 leading-snug">
                  <Trophy className="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    {dailyChallenge.constraintLabel} · {dailyChallenge.objectiveLabel}
                  </span>
                </div>
              </div>

              {/* Reward / Best Box */}
              <div className="shrink-0 rounded-lg border border-amber-400/45 bg-amber-950/60 px-2.5 py-1 text-center">
                {dailyRecord.completed ? (
                  <div className="flex items-center gap-1 text-[10.5px] font-extrabold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Cleared</span>
                  </div>
                ) : (
                  <div className="leading-tight">
                    <div className="font-arcade text-sm sm:text-base text-amber-300 leading-none">
                      +{dailyChallenge.scoreBonusPct}%
                    </div>
                    <div className="mt-0.5 text-[9.5px] font-bold text-amber-100/95 tracking-normal whitespace-nowrap">
                      Score Bonus
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Daily Action Buttons + Record */}
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <div className="text-[10px] sm:text-[11px] font-semibold text-slate-300 tabular-nums truncate">
                {dailyRecord.bestScore > 0
                  ? `Best: ${dailyRecord.bestScore.toLocaleString()}`
                  : dailyChallenge.characterName}
                {dailyRecord.streak > 0 ? ` · ${dailyRecord.streak}d Streak` : ''}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenDailyModal}
                  className="cursor-pointer touch-manipulation min-h-[32px] sm:min-h-[36px] rounded-lg border border-sky-400/40 bg-slate-900/95 px-2.5 py-1 font-hud text-[11px] sm:text-xs font-bold text-sky-100 hover:bg-slate-800 whitespace-nowrap transition-colors"
                >
                  Briefing
                </button>
                <button
                  type="button"
                  onClick={onPlayDaily}
                  className="cursor-pointer touch-manipulation min-h-[32px] sm:min-h-[36px] rounded-lg bg-gradient-to-b from-yellow-300 to-amber-500 px-3 py-1 font-arcade text-sm sm:text-base tracking-wide text-slate-950 hover:brightness-105 whitespace-nowrap shadow-[0_2px_0_#92400e]"
                >
                  PLAY DAILY
                </button>
              </div>
            </div>
          </section>

          {/* 5 & 6. Prominent PLAY CTA + 2x2 Utility Navigation Grid */}
          <div className="md:col-span-6 flex flex-col justify-between gap-2 [@media(max-height:700px)]:gap-1.5">
            {/* 5. Large Prominent PLAY STAGE Button */}
            <button
              type="button"
              onClick={isDailySelected ? onPlayDaily : onPlay}
              className="relative cursor-pointer touch-manipulation select-none group flex w-full min-h-[52px] sm:min-h-[58px] [@media(max-height:700px)]:min-h-[46px] items-center justify-center gap-2.5 rounded-2xl border-2 border-yellow-200/80 bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 px-6 py-2 font-arcade text-3xl sm:text-4xl [@media(max-height:700px)]:text-[26px] tracking-wider text-slate-950 shadow-[0_5px_0_#92400e,0_0_26px_rgba(251,191,36,0.45)] transition-transform hover:scale-[1.015] active:translate-y-0.5 active:shadow-[0_2px_0_#92400e] whitespace-nowrap"
            >
              <Play className="h-6 w-6 sm:h-7 sm:w-7 fill-slate-950 shrink-0" />
              <span>
                {isDailySelected
                  ? 'PLAY DAILY'
                  : `PLAY STAGE ${activeLevel.number}`}
              </span>
            </button>

            {/* 6. 2x2 Secondary Navigation Grid */}
            <nav
              aria-label="Game Navigation"
              className="grid grid-cols-2 gap-1.5 sm:gap-2"
            >
              <button
                type="button"
                onClick={onOpenHighScores}
                className="cursor-pointer touch-manipulation flex min-h-[42px] sm:min-h-[46px] [@media(max-height:700px)]:min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-[#071024]/88 px-3 py-1.5 font-hud text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-[0_4px_12px_rgba(2,6,23,0.6)] backdrop-blur-md transition-colors hover:border-amber-300 hover:bg-[#0d1936] whitespace-nowrap"
              >
                <Award className="h-4 w-4 text-amber-400 shrink-0" />
                <span>High Scores</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="cursor-pointer touch-manipulation flex min-h-[42px] sm:min-h-[46px] [@media(max-height:700px)]:min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-[#071024]/88 px-3 py-1.5 font-hud text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-[0_4px_12px_rgba(2,6,23,0.6)] backdrop-blur-md transition-colors hover:border-sky-300 hover:bg-[#0d1936] whitespace-nowrap"
              >
                <Settings className="h-4 w-4 text-sky-400 shrink-0" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={onOpenGuide}
                className="cursor-pointer touch-manipulation flex min-h-[42px] sm:min-h-[46px] [@media(max-height:700px)]:min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-[#071024]/88 px-3 py-1.5 font-hud text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-[0_4px_12px_rgba(2,6,23,0.6)] backdrop-blur-md transition-colors hover:border-emerald-300 hover:bg-[#0d1936] whitespace-nowrap"
              >
                <Users className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Crowd Guide</span>
              </button>

              <button
                type="button"
                onClick={onOpenLevels}
                className="cursor-pointer touch-manipulation flex min-h-[42px] sm:min-h-[46px] [@media(max-height:700px)]:min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-pink-400/50 bg-[#071024]/88 px-3 py-1.5 font-hud text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-[0_4px_12px_rgba(2,6,23,0.6)] backdrop-blur-md transition-colors hover:border-pink-300 hover:bg-[#0d1936] whitespace-nowrap"
              >
                <MapPin className="h-4 w-4 text-pink-400 shrink-0" />
                <span>All Stages</span>
              </button>
            </nav>
          </div>
        </div>

        {/* 7. Compact Bottom Control Instructions */}
        <footer className="flex justify-center">
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/20 bg-[#050b1c]/82 px-3 py-1 text-center text-[10px] sm:text-xs font-medium text-slate-300 backdrop-blur-sm">
            <Gamepad2 className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span className="sm:hidden">
              Joystick: Steer / ▲ Jump / ▼ Slide · BUMP! · WASD / Space
            </span>
            <span className="hidden sm:inline">
              Joystick (Steer, ▲ Jump, ▼ Slide) + BUMP! on mobile · WASD / Arrows + Space (Bump) + E (Fever) on keyboard
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};
