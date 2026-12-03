import React from 'react';
import { ArrowRight, Home, RotateCcw, Trophy } from 'lucide-react';
import { GameOverSummary } from '../types/game';

interface SuperFinishGoalModalProps {
  summary: GameOverSummary;
  onRetry: () => void;
  onNextLevel?: () => void;
  onMainMenu: () => void;
}

export const SuperFinishGoalModal: React.FC<SuperFinishGoalModalProps> = ({
  summary,
  onRetry,
  onNextLevel,
  onMainMenu,
}) => {
  const stageMeta = summary.isDailyChallenge
    ? `DAILY CHALLENGE · ${summary.dailyDateKey} · ${summary.trainLabel}`
    : `STAGE ${summary.levelNumber} · ${summary.trainLabel} · ${summary.platformLabel}`;

  const specialStat = summary.isSamuraiStage
    ? {
        label: 'Samurai Armor & Parries',
        value: `${Math.max(0, 4 - (summary.armorLostCount ?? 0))}/4 Intact · ${summary.deflects ?? 0} Parries`,
        tone: 'text-amber-300',
      }
    : summary.isGaijinStage
      ? {
          label: 'Football Gear & Pickups',
          value: `${Math.max(0, 4 - (summary.gearBrokenCount ?? 0))}/4 Gear · ${summary.pickupsConsumed ?? 0} Pickups`,
          tone: 'text-amber-300',
        }
      : summary.isDrunkStage
        ? {
            label: 'Sake Bottles Collected',
            value: `${summary.sakeCollected ?? 0} Bottles`,
            tone: 'text-amber-300',
          }
        : {
            label: 'Distance & Dodges',
            value: `${summary.distanceMeters}m · ${summary.obstaclesDodged} Dodged`,
            tone: 'text-sky-300',
          };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="super-finish-goal-heading"
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-sm"
    >
      <div className="animate-goal-reveal w-full max-w-md overflow-hidden rounded-2xl border-2 border-amber-400/70 bg-slate-900 text-white shadow-2xl">
        {/* Hero Goal Header */}
        <div className="border-b border-white/10 bg-gradient-to-b from-amber-950/45 via-slate-900 to-slate-900 px-6 pt-6 pb-5 text-center">
          <div className="mb-2 flex items-center justify-center gap-2 text-xs font-hud font-bold uppercase tracking-[0.16em] text-amber-300">
            <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate">{stageMeta}</span>
          </div>

          <h2
            id="super-finish-goal-heading"
            className="font-arcade text-6xl sm:text-7xl leading-none tracking-wider text-amber-300 arcade-stroke"
          >
            {summary.headline || 'GOAL!'}
          </h2>

          <p className="mt-2.5 text-xs sm:text-sm font-medium text-slate-200">
            {summary.reason}
          </p>
        </div>

        {/* Single-Elevation Score & Run Summary */}
        <div className="divide-y divide-white/10 px-6">
          <div className="flex items-end justify-between py-4">
            <div>
              <div className="text-[11px] font-hud font-bold uppercase tracking-widest text-slate-400">
                Final Score
              </div>
              <div className="font-arcade text-5xl leading-none text-amber-300 tabular-nums">
                {summary.score.toLocaleString()}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-hud font-bold uppercase tracking-widest text-slate-400">
                Best Score
              </div>
              <div className="font-arcade text-3xl leading-none text-white tabular-nums">
                {summary.bestScore.toLocaleString()}
              </div>
              {summary.isNewBest && (
                <div className="mt-1 text-[11px] font-hud font-bold uppercase tracking-wider text-emerald-400">
                  NEW HIGH SCORE
                </div>
              )}
            </div>
          </div>

          {summary.isDailyChallenge && (
            <div className="py-3 text-xs">
              <div className="flex items-center justify-between font-hud font-bold uppercase tracking-wider text-amber-300">
                <span>Daily Objective · {summary.dailyConstraintLabel}</span>
                <span className={summary.dailyCompleted ? 'text-emerald-400' : 'text-slate-300'}>
                  {summary.dailyCompleted ? 'CLEARED' : 'TRAIN CAUGHT'}
                </span>
              </div>
              <div className="mt-0.5 text-slate-300 tabular-nums">
                {summary.dailyObjectiveLabel} ({summary.dailyObjectiveProgress})
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 divide-x divide-white/10">
            <div className="py-3.5 pr-4">
              <div className="text-[11px] font-hud font-bold uppercase tracking-wider text-slate-400">
                Best Combo
              </div>
              <div className="mt-0.5 font-hud text-xl font-bold text-rose-300 tabular-nums">
                {summary.maxCombo} HIT
              </div>
            </div>
            <div className="py-3.5 pl-4">
              <div className="text-[11px] font-hud font-bold uppercase tracking-wider text-slate-400">
                Clock Remaining
              </div>
              <div className="mt-0.5 font-hud text-xl font-bold text-emerald-400 tabular-nums">
                {summary.timeRemaining.toFixed(1)}s
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-white/10">
            <div className="py-3.5 pr-4">
              <div className="text-[11px] font-hud font-bold uppercase tracking-wider text-slate-400">
                {summary.isSamuraiStage ? 'Crowd Chopped' : 'Crowd Bumped'}
              </div>
              <div className="mt-0.5 font-hud text-xl font-bold text-white tabular-nums">
                {summary.bumps} ({summary.perfectBumps} Perfect)
              </div>
            </div>
            <div className="py-3.5 pl-4">
              <div className="text-[11px] font-hud font-bold uppercase tracking-wider text-slate-400">
                {specialStat.label}
              </div>
              <div className={`mt-0.5 font-hud text-base font-bold leading-snug tabular-nums ${specialStat.tone}`}>
                {specialStat.value}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 border-t border-white/10 bg-slate-950/60 px-6 py-4">
          {onNextLevel && (
            <button
              type="button"
              onClick={onNextLevel}
              className="cursor-pointer touch-manipulation flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-950 bg-gradient-to-b from-emerald-300 to-green-500 py-3 font-arcade text-3xl text-slate-950 shadow-[0_4px_0_#0f172a] hover:brightness-105 active:translate-y-0.5"
            >
              <span>NEXT STAGE</span>
              <ArrowRight className="h-6 w-6" />
            </button>
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="cursor-pointer touch-manipulation flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-slate-950 bg-gradient-to-b from-yellow-300 to-amber-500 py-2.5 font-arcade text-2xl text-slate-950 shadow-[0_4px_0_#0f172a] hover:brightness-105 active:translate-y-0.5"
            >
              <RotateCcw className="h-5 w-5" />
              <span>PLAY AGAIN</span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="cursor-pointer touch-manipulation flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-2.5 font-arcade text-2xl text-white hover:bg-slate-700"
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
