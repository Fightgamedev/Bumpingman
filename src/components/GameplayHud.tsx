import React from 'react';
import { AlertTriangle, Heart, Pause, TrainFront } from 'lucide-react';
import { FloatingPopup, HudSnapshot } from '../types/game';
import { ArcadeLogo } from './ArcadeLogo';

interface GameplayHudProps {
  hud: HudSnapshot;
  popups: FloatingPopup[];
  onPause: () => void;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const GameplayHud: React.FC<GameplayHudProps> = ({
  hud,
  popups,
  onPause,
}) => {
  const isLowTime = hud.timeRemaining <= 14;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {/* Top Bar: Left Score/Combo, Center Train Progress, Right Countdown/Pause */}
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-6 sm:pt-4">
        {/* Top-Left: Score, Combo, Multiplier, Fouls */}
        <div className="flex flex-col items-start gap-0.5 min-w-0">
          <div className="hidden sm:block">
            <ArcadeLogo compact />
          </div>

          <div className="flex flex-col items-start leading-tight">
            <div className="font-arcade text-2xl sm:text-4xl text-yellow-300 arcade-stroke tabular-nums">
              SCORE: {hud.score.toLocaleString()}
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div
                className={`font-arcade text-xl sm:text-3xl arcade-stroke tabular-nums ${
                  hud.combo >= 5
                    ? 'text-yellow-300 scale-105'
                    : hud.combo > 1
                      ? 'text-fuchsia-400'
                      : 'text-slate-200'
                }`}
              >
                {hud.combo > 0 ? `${hud.combo} HIT · x${hud.multiplier}` : 'COMBO: x1'}
              </div>
              <div
                className="flex items-center gap-1"
                aria-label={`Lives: ${hud.lives}`}
              >
                {Array.from({ length: Math.max(3, hud.lives) }).map((_, i) => {
                  const filled = i < hud.lives;
                  return (
                    <Heart
                      key={i}
                      className={`h-4 w-4 sm:h-5 sm:w-5 drop-shadow-[0_2px_0_#0f172a] ${
                        filled
                          ? 'fill-rose-500 text-rose-200'
                          : 'fill-slate-900/70 text-slate-500'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {hud.comboName && hud.combo > 0 && (
              <div className="font-hud text-[11px] sm:text-xs font-black uppercase tracking-wider text-amber-300 arcade-stroke-sm">
                {hud.comboName}
              </div>
            )}

            {hud.combo > 0 && (
              <div className="mt-0.5 h-2 w-32 sm:w-40 overflow-hidden rounded-full bg-slate-950/85 border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-500 to-yellow-300 transition-all duration-75"
                  style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Top-Center: 08:45 Shinkansen Distance Progress Bar + Station Zone */}
        <div className="hidden sm:flex flex-col items-center w-64 md:w-80 pt-1">
          <div className="flex w-full items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-white arcade-stroke-sm mb-1">
            <span className="truncate">{hud.currentZoneName}</span>
            <span className="tabular-nums text-sky-300">
              {hud.distanceMeters}m / {hud.totalMeters}m
            </span>
          </div>
          <div className="relative h-3.5 w-full overflow-hidden rounded-full border-2 border-slate-950 bg-slate-900/90 shadow">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-300 transition-all duration-100"
              style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
            />
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-slate-200 arcade-stroke-sm">
            <TrainFront className="h-3.5 w-3.5 text-sky-300" />
            <span>08:45 SHINKANSEN · PLATFORM 14 · {hud.currentZoneJapanese}</span>
          </div>
        </div>

        {/* Top-Right: Train Departure Countdown + Pause */}
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <svg
              width="34"
              height="34"
              viewBox="0 0 40 40"
              className="shrink-0 drop-shadow-[0_2px_0_#0f172a]"
              aria-hidden="true"
            >
              <rect x="16" y="2" width="8" height="4" rx="1" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
              <circle cx="20" cy="22" r="14" fill="#ffffff" stroke={isLowTime ? '#ef4444' : '#fbbf24'} strokeWidth="3.5" />
              <circle cx="20" cy="22" r="14" fill="none" stroke="#0f172a" strokeWidth="1.5" />
              <line x1="20" y1="22" x2="20" y2="13" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="20" y1="22" x2="26" y2="25" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            <div className="flex flex-col leading-none">
              <span className="font-hud text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-white arcade-stroke-sm">
                08:45 DEPARTS
              </span>
              <span
                className={`font-arcade text-2xl sm:text-3xl arcade-stroke tabular-nums ${
                  isLowTime ? 'text-red-400 animate-pulse' : 'text-yellow-300'
                }`}
              >
                {formatClock(hud.timeRemaining)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onPause();
            }}
            aria-label="Pause Game"
            className="relative z-30 cursor-pointer touch-manipulation flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-full border-3 border-white bg-gradient-to-b from-sky-400 to-blue-700 text-white shadow-[0_4px_0_#0f172a] transition-transform hover:scale-105 active:scale-95"
          >
            <Pause className="h-5 w-5 sm:h-6 sm:w-6 fill-white" />
          </button>
        </div>
      </div>

      {/* Compact Mobile Progress Bar directly under top bar on small screens */}
      <div className="sm:hidden px-3 pt-1.5">
        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-white arcade-stroke-sm mb-0.5">
          <span>{hud.currentZoneName}</span>
          <span className="tabular-nums text-sky-300">
            {hud.distanceMeters}m / {hud.totalMeters}m · Plat 14
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full border border-slate-950 bg-slate-900/90">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-300 transition-all duration-100"
            style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
          />
        </div>
      </div>

      {/* Special Combo Milestone / Sumo Smash Banner */}
      {hud.comboBanner && (
        <div className="pointer-events-none absolute top-24 sm:top-24 left-1/2 -translate-x-1/2 rounded-xl border-3 border-slate-950 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 px-5 py-1.5 font-arcade text-2xl sm:text-4xl tracking-wider text-slate-950 shadow-[0_6px_0_#0f172a] whitespace-nowrap">
          {hud.comboBanner}
        </div>
      )}

      {/* Final Sprint & Security Chaser Alerts */}
      {hud.isFinalSprint && !hud.comboBanner && (
        <div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 rounded-lg border-2 border-slate-950 bg-red-600 px-4 py-1 font-arcade text-xl sm:text-2xl tracking-wider text-yellow-300 shadow-lg animate-pulse whitespace-nowrap">
          FINAL SPRINT! CATCH THE 08:45 TRAIN!
        </div>
      )}

      {hud.chaserActive && (
        <div className="pointer-events-none absolute top-36 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-lg border-2 border-slate-950 bg-blue-700 px-3 py-1 font-hud text-xs font-extrabold uppercase tracking-wider text-white shadow-lg animate-warning-shake">
          <AlertTriangle className="h-4 w-4 text-yellow-300" />
          <span>SECURITY GUARD CHASING! SWITCH LANES!</span>
        </div>
      )}

      {/* Obstacle / Foul warning toast */}
      {hud.warningMessage && (
        <div className="pointer-events-none absolute top-44 left-1/2 -translate-x-1/2 rounded-lg bg-red-600 px-4 py-1 font-arcade text-xl tracking-wide text-white border-2 border-slate-950 shadow-lg whitespace-nowrap">
          {hud.warningMessage}
        </div>
      )}

      {/* Middle-Right: "NO!" Dangerous NPC Sign */}
      <div
        className={`fixed right-3 sm:right-6 top-[44%] -translate-y-1/2 flex flex-col items-center transition-all duration-150 ${
          hud.dangerLevel > 0.25 || hud.chaserActive
            ? 'scale-110 opacity-100 animate-warning-shake'
            : 'scale-85 opacity-80'
        }`}
      >
        <div className="relative h-16 w-16 sm:h-22 sm:w-22 rounded-full border-4 border-red-600 bg-white/95 shadow-[0_4px_14px_rgba(0,0,0,0.45)] flex items-center justify-center overflow-hidden">
          <svg width="56" height="56" viewBox="0 0 64 64" aria-hidden="true">
            <path d="M12 62 C12 46 52 46 52 62 Z" fill="#1d4ed8" stroke="#0f172a" strokeWidth="2" />
            <path d="M27 48 L32 60 L37 48 Z" fill="#ffffff" />
            <path d="M30 50 L34 50 L33 60 L31 60 Z" fill="#0f172a" />
            <circle cx="32" cy="32" r="13" fill="#f3c6a5" stroke="#0f172a" strokeWidth="2" />
            <rect x="22" y="29" width="8" height="6" rx="1" fill="#e0f2fe" stroke="#0f172a" strokeWidth="1.5" />
            <rect x="34" y="29" width="8" height="6" rx="1" fill="#e0f2fe" stroke="#0f172a" strokeWidth="1.5" />
            <line x1="30" y1="32" x2="34" y2="32" stroke="#0f172a" strokeWidth="1.5" />
            <circle cx="26" cy="32" r="1.5" fill="#0f172a" />
            <circle cx="38" cy="32" r="1.5" fill="#0f172a" />
            <line x1="27" y1="39" x2="37" y2="39" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" />
            <path d="M17 22 L47 22 L44 10 L20 10 Z" fill="#1e3a8a" stroke="#0f172a" strokeWidth="2" />
            <rect x="17" y="21" width="30" height="4" rx="1" fill="#0f172a" />
            <circle cx="32" cy="15" r="3.2" fill="#facc15" stroke="#0f172a" strokeWidth="1" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-2 w-24 rotate-45 bg-red-600/90" />
          </div>
        </div>

        <span className="font-arcade text-xl sm:text-2xl text-red-500 arcade-stroke -mt-2.5">
          NO!
        </span>

        {hud.nearestDangerLabel && (
          <div className="mt-0.5 rounded bg-red-600 px-2 py-0.5 font-hud text-[10px] sm:text-[11px] font-bold uppercase text-white shadow border border-slate-950 whitespace-nowrap">
            AVOID {hud.nearestDangerLabel}!
          </div>
        )}
      </div>

      {/* World-Projected NPC Japanese Thought & Speech Bubbles */}
      {hud.speechBubbles.map((b) => {
        const isThought = b.style === 'thought';
        const borderClass = b.isDangerous
          ? 'border-red-600 bg-red-50 text-slate-950'
          : b.isBump
            ? 'border-amber-500 bg-yellow-50 text-slate-950'
            : 'border-slate-900 bg-white/95 text-slate-950';

        return (
          <div
            key={b.npcId}
            style={{
              left: `${b.x}px`,
              top: `${b.y}px`,
              transform: 'translate(-50%, -100%)',
            }}
            className="pointer-events-none absolute flex flex-col items-center transition-[left,top] duration-75 ease-linear"
          >
            <div
              className={`max-w-[190px] px-2.5 py-1.5 text-center shadow-[0_3px_0_rgba(15,23,42,0.85)] border-2 ${
                isThought ? 'rounded-2xl' : 'rounded-xl'
              } ${borderClass}`}
            >
              <div className="font-hud text-xs sm:text-sm font-black leading-tight tracking-tight">
                {b.jp}
              </div>
              <div className="text-[10px] font-semibold text-slate-500 leading-tight mt-0.5">
                {b.gloss}
              </div>
            </div>

            {isThought ? (
              <div className="mt-0.5 flex flex-col items-center gap-0.5">
                <span className="h-2 w-2 rounded-full border border-slate-900 bg-white" />
                <span className="h-1.5 w-1.5 rounded-full border border-slate-900 bg-white" />
              </div>
            ) : (
              <div
                className={`-mt-1 h-2.5 w-2.5 rotate-45 border-r-2 border-b-2 ${
                  b.isDangerous
                    ? 'border-red-600 bg-red-50'
                    : b.isBump
                      ? 'border-amber-500 bg-yellow-50'
                      : 'border-slate-900 bg-white'
                }`}
              />
            )}
          </div>
        );
      })}

      {/* World-Projected Comic Floating Score Popups */}
      {popups.map((p) => {
        const colorClass =
          p.variant === 'sumo'
            ? 'text-yellow-300 text-5xl sm:text-6xl'
            : p.variant === 'perfect'
              ? 'text-yellow-300 text-4xl sm:text-5xl'
              : p.variant === 'dodge'
                ? 'text-emerald-300 text-2xl sm:text-3xl'
                : p.variant === 'danger' || p.variant === 'warning'
                  ? 'text-red-400 text-3xl'
                  : 'text-amber-300 text-3xl sm:text-4xl';
        return (
          <div
            key={p.id}
            style={{ left: p.x, top: p.y }}
            className="animate-pop-score pointer-events-none absolute flex flex-col items-center whitespace-nowrap"
          >
            <span className={`font-arcade arcade-stroke ${colorClass}`}>
              {p.text}
            </span>
            {p.subtext && (
              <span className="font-hud text-xs sm:text-sm font-extrabold text-white arcade-stroke-sm">
                {p.subtext}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
