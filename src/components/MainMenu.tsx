import React from 'react';
import {
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Play,
  Settings,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  Wine,
} from 'lucide-react';
import { ArcadeLogo } from './ArcadeLogo';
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
    <div className="fixed inset-0 z-30 overflow-y-auto touch-pan-y bg-gradient-to-b from-slate-950/78 via-slate-950/42 to-slate-950/90">
      <div className="min-h-full flex flex-col items-center justify-center gap-3 px-4 py-4 sm:py-6">
        {/* Top Location Line (unboxed text, zero pills) */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-bold text-slate-200 tracking-wide">
          <MapPin className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            {isDailySelected
              ? `Daily Run: ${dailyChallenge.stationShortName}`
              : `Stage ${activeLevel.number}: ${activeLevel.stationShortName}`}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Best Score: {bestScore.toLocaleString()}
          </span>
        </div>

        {/* Center Hero Logo & Primary Actions */}
        <div className="flex w-full max-w-xl flex-col items-center gap-3">
          <ArcadeLogo />

          {/* Playable Stage 1–5 Selector */}
          <div className="relative z-10 grid w-full grid-cols-1 sm:grid-cols-2 gap-2">
            {playableLevels.map((lvl) => {
              const selected = lvl.id === selectedLevelId;
              const isKawaii = lvl.id === 'shinjuku-express';
              const isSamurai = lvl.id === 'kyoto-samurai';
              const isDrunk = lvl.id === 'osaka-dotonbori';
              const isGaijin = lvl.id === 'shibuya-crossing';
              const selectedStyle = isKawaii
                ? 'border-pink-400 bg-pink-950/80 shadow-[0_0_0_2px_rgba(244,114,182,0.45),0_6px_16px_rgba(0,0,0,0.45)]'
                : isSamurai
                  ? 'border-amber-400 bg-red-950/80 shadow-[0_0_0_2px_rgba(251,191,36,0.45),0_6px_16px_rgba(0,0,0,0.45)]'
                  : isDrunk
                    ? 'border-orange-400 bg-amber-950/80 shadow-[0_0_0_2px_rgba(251,146,60,0.45),0_6px_16px_rgba(0,0,0,0.45)]'
                    : isGaijin
                      ? 'border-red-500 bg-red-950/85 shadow-[0_0_0_2px_rgba(239,68,68,0.5),0_6px_16px_rgba(0,0,0,0.45)]'
                      : 'border-emerald-400 bg-emerald-950/80 shadow-[0_0_0_2px_rgba(52,211,153,0.4),0_6px_16px_rgba(0,0,0,0.45)]';
              const titleColor = isKawaii
                ? 'text-pink-300'
                : isSamurai
                  ? 'text-amber-300'
                  : isDrunk
                    ? 'text-orange-300'
                    : isGaijin
                      ? 'text-red-300'
                      : 'text-emerald-300';
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => onSelectLevel(lvl.id)}
                  className={`cursor-pointer touch-manipulation rounded-xl border-2 p-2.5 text-left transition-all ${
                    selected
                      ? selectedStyle
                      : 'border-white/20 bg-slate-900/80 hover:border-white/40 hover:bg-slate-900/95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`font-arcade text-lg leading-none ${titleColor}`}>
                      STAGE {lvl.number}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase text-amber-300 tabular-nums">
                      {lvl.totalMeters}m · {lvl.durationSeconds}s
                    </span>
                  </div>
                  <div className="mt-1 font-hud text-xs font-extrabold text-white truncate">
                    {lvl.stationShortName}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-slate-300 truncate">
                    {isKawaii ? (
                      <Sparkles className="h-3 w-3 shrink-0 text-pink-300" />
                    ) : isSamurai ? (
                      <Swords className="h-3 w-3 shrink-0 text-amber-300" />
                    ) : isDrunk ? (
                      <Wine className="h-3 w-3 shrink-0 text-orange-300" />
                    ) : isGaijin ? (
                      <Shield className="h-3 w-3 shrink-0 text-red-300" />
                    ) : (
                      <UserCheck className="h-3 w-3 shrink-0 text-sky-300" />
                    )}
                    <span className="truncate">{lvl.characterName}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 24-Hour Procedural Daily Challenge Card */}
          <div className="relative z-10 w-full rounded-xl border-2 border-amber-400/65 bg-slate-900/90 p-3 shadow-lg">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-300">
              <div className="flex items-center gap-1.5 truncate">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                <span className="uppercase tracking-wider">
                  Daily Challenge · {dailyChallenge.dateKey}
                </span>
              </div>
              <span className="tabular-nums text-slate-300 shrink-0">
                Resets {dailyResetCountdown}
              </span>
            </div>

            <div className="mt-1 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-hud text-sm font-extrabold text-white truncate">
                  {dailyChallenge.stationShortName} ·{' '}
                  {dailyChallenge.totalMeters}m
                </div>
                <div className="text-[11px] font-semibold text-slate-300 truncate">
                  {dailyChallenge.constraintLabel} ·{' '}
                  {dailyChallenge.objectiveLabel}
                </div>
              </div>
              {dailyRecord.completed && (
                <div className="flex items-center gap-1 text-xs font-extrabold text-emerald-400 shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Cleared</span>
                </div>
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold text-slate-400 tabular-nums">
                {dailyRecord.bestScore > 0
                  ? `Today's Best: ${dailyRecord.bestScore.toLocaleString()}`
                  : `+${dailyChallenge.scoreBonusPct}% Score Bonus`}
                {dailyRecord.streak > 0
                  ? ` · ${dailyRecord.streak}d Streak`
                  : ''}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenDailyModal}
                  className="cursor-pointer touch-manipulation rounded-lg border border-white/20 bg-slate-800 px-3 py-1.5 font-hud text-xs font-bold text-white hover:bg-slate-700 whitespace-nowrap"
                >
                  Briefing
                </button>
                <button
                  type="button"
                  onClick={onPlayDaily}
                  className="cursor-pointer touch-manipulation rounded-lg bg-amber-400 px-3.5 py-1.5 font-arcade text-base tracking-wide text-slate-950 hover:bg-amber-300 whitespace-nowrap"
                >
                  PLAY DAILY
                </button>
              </div>
            </div>
          </div>

          <p className="max-w-sm text-center text-xs sm:text-sm font-medium text-slate-100 drop-shadow leading-snug">
            {isDailySelected
              ? dailyChallenge.constraintDescription
              : activeLevel.description}{' '}
            <span className="font-bold text-amber-300">
              {isDailySelected
                ? `${dailyChallenge.constraintLabel} · ${dailyChallenge.objectiveLabel}`
                : activeLevel.rulesSummary}
            </span>
          </p>

          {/* Primary PLAY CTA */}
          <button
            type="button"
            onClick={isDailySelected ? onPlayDaily : onPlay}
            className="relative z-10 cursor-pointer touch-manipulation select-none group flex w-full max-w-xs items-center justify-center gap-3 rounded-2xl border-4 border-slate-950 bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 px-8 py-3 font-arcade text-3xl sm:text-4xl tracking-wider text-slate-950 shadow-[0_6px_0_#0f172a,0_12px_28px_rgba(0,0,0,0.5)] transition-transform hover:scale-[1.03] active:translate-y-1 active:shadow-[0_2px_0_#0f172a] whitespace-nowrap"
          >
            <Play className="h-7 w-7 sm:h-8 sm:w-8 fill-slate-950 shrink-0" />
            <span>
              {isDailySelected
                ? 'PLAY DAILY'
                : `PLAY STAGE ${activeLevel.number}`}
            </span>
          </button>

          {/* Secondary Menu Actions */}
          <div className="relative z-10 grid w-full max-w-sm grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenHighScores}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-2.5 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Award className="h-4 w-4 text-amber-400 shrink-0" />
              <span>High Scores</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-2.5 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Settings className="h-4 w-4 text-sky-400 shrink-0" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={onOpenGuide}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-2.5 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Crowd Guide</span>
            </button>

            <button
              type="button"
              onClick={onOpenLevels}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-2.5 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <MapPin className="h-4 w-4 text-rose-400 shrink-0" />
              <span>All Stages</span>
            </button>
          </div>
        </div>

        {/* Bottom Controls Hint */}
        <div className="text-center text-xs font-medium text-slate-300">
          Joystick (Steer, Jump ▲, Slide ▼) + BUMP! on mobile · WASD / Arrows + Space on keyboard
        </div>
      </div>
    </div>
  );
};
