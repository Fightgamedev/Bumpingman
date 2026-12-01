import React from 'react';
import { Award, BookOpen, MapPin, Play, Settings } from 'lucide-react';
import { ArcadeLogo } from './ArcadeLogo';

interface MainMenuProps {
  bestScore: number;
  onPlay: () => void;
  onOpenHighScores: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onOpenLevels: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  bestScore,
  onPlay,
  onOpenHighScores,
  onOpenSettings,
  onOpenGuide,
  onOpenLevels,
}) => {
  return (
    <div className="fixed inset-0 z-30 overflow-y-auto touch-pan-y bg-gradient-to-b from-slate-950/75 via-slate-950/40 to-slate-950/88">
      <div className="min-h-full flex flex-col items-center justify-center gap-5 px-4 py-6 sm:py-8">
        {/* Top Location Line (unboxed text, zero pills) */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-bold text-slate-200 tracking-wide">
          <MapPin className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Level 1: Tokyo Train Station (東京駅)</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Best Score: {bestScore.toLocaleString()}</span>
        </div>

        {/* Center Hero Logo & Primary Actions */}
        <div className="flex w-full max-w-md flex-col items-center gap-5">
          <ArcadeLogo />

          <p className="max-w-sm text-center text-sm sm:text-base font-medium text-slate-100 drop-shadow">
            Sprint 520m across Tokyo Station to catch the 08:45 Shinkansen! Shoulder-bump valid commuters, bust Chikan Otoko (+1 Life!), smash Sumo wrestlers, and dodge security!
          </p>

          {/* Primary PLAY CTA */}
          <button
            type="button"
            onClick={onPlay}
            className="relative z-10 cursor-pointer touch-manipulation select-none group flex w-full max-w-xs items-center justify-center gap-3 rounded-2xl border-4 border-slate-950 bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 px-8 py-4 font-arcade text-4xl tracking-wider text-slate-950 shadow-[0_6px_0_#0f172a,0_12px_28px_rgba(0,0,0,0.5)] transition-transform hover:scale-[1.03] active:translate-y-1 active:shadow-[0_2px_0_#0f172a]"
          >
            <Play className="h-8 w-8 fill-slate-950" />
            <span>PLAY</span>
          </button>

          {/* Secondary Menu Actions */}
          <div className="relative z-10 grid w-full max-w-sm grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenHighScores}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-3 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Award className="h-4 w-4 text-amber-400 shrink-0" />
              <span>High Scores</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-3 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Settings className="h-4 w-4 text-sky-400 shrink-0" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={onOpenGuide}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-3 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Crowd Guide</span>
            </button>

            <button
              type="button"
              onClick={onOpenLevels}
              className="cursor-pointer touch-manipulation flex items-center justify-center gap-2 rounded-xl border-2 border-white/25 bg-slate-900/85 px-4 py-3 font-hud text-sm font-bold uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <MapPin className="h-4 w-4 text-rose-400 shrink-0" />
              <span>Stages (5)</span>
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
