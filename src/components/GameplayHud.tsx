import React from 'react';
import { AlertTriangle, Heart, Pause, Shield, TrainFront, Wine, Zap } from 'lucide-react';
import { FloatingPopup, HudSnapshot } from '../types/game';
import { ArcadeLogo } from './ArcadeLogo';

interface GameplayHudProps {
  hud: HudSnapshot;
  popups: FloatingPopup[];
  onPause: () => void;
  onSkipIntro?: () => void;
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
  onSkipIntro,
}) => {
  const isLowTime = hud.timeRemaining <= 14;
  const shakeX = hud.impactShakePx > 0 ? Math.sin(hud.distanceMeters * 9 + hud.bumps * 7) * hud.impactShakePx : 0;
  const shakeY = hud.impactShakePx > 0 ? Math.cos(hud.distanceMeters * 11 + hud.bumps * 5) * hud.impactShakePx * 0.7 : 0;

  return (
    <div
      style={
        hud.impactShakePx > 0
          ? { transform: `translate(${shakeX}px, ${shakeY}px)` }
          : undefined
      }
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden transition-transform duration-75"
    >
      {/* Screen-edge impact vignettes (crimson crash / golden bump & fever flash / Rage & Herb Haze) */}
      {(hud.gaijinWeedRatio ?? 0) > 0.01 && (
        <div
          style={{
            opacity: Math.min(0.68, 0.25 + (hud.gaijinWeedRatio ?? 0) * 0.43),
            background:
              'radial-gradient(circle at center, rgba(16,185,129,0.04) 45%, rgba(16,185,129,0.34) 100%)',
          }}
          className="pointer-events-none fixed inset-0 border-[8px] sm:border-[14px] border-emerald-400/75 shadow-[inset_0_0_80px_rgba(34,197,94,0.45)]"
        />
      )}
      {(hud.gaijinRageRatio ?? 0) > 0.01 && (
        <div
          style={{
            opacity: Math.min(0.6, 0.2 + (hud.gaijinRageRatio ?? 0) * 0.4),
          }}
          className="pointer-events-none fixed inset-0 border-[6px] sm:border-[12px] border-amber-400/75 shadow-[inset_0_0_72px_rgba(245,158,11,0.45)]"
        />
      )}
      {hud.crashFlashRatio > 0.02 && (
        <div
          style={{ opacity: hud.crashFlashRatio * 0.78 }}
          className="pointer-events-none fixed inset-0 border-[10px] sm:border-[16px] border-red-500/80 shadow-[inset_0_0_80px_rgba(239,68,68,0.65)]"
        />
      )}
      {(hud.bumpFlashRatio > 0.02 || hud.feverActive) && (
        <div
          style={{
            opacity: hud.feverActive ? 0.55 : hud.bumpFlashRatio * 0.55,
          }}
          className={`pointer-events-none fixed inset-0 border-[6px] sm:border-[10px] ${
            hud.feverActive
              ? 'border-fuchsia-400/75 shadow-[inset_0_0_64px_rgba(244,114,182,0.45)]'
              : 'border-amber-300/70 shadow-[inset_0_0_50px_rgba(250,204,21,0.35)]'
          }`}
        />
      )}
      {(hud.samuraiSlashFlashRatio ?? 0) > 0.01 && (
        <div
          style={{
            opacity: Math.min(0.88, (hud.samuraiSlashFlashRatio ?? 0) * 0.85),
          }}
          className="pointer-events-none fixed inset-0 overflow-hidden bg-gradient-to-br from-white/75 via-sky-100/45 to-cyan-300/30 border-[6px] sm:border-[12px] border-cyan-100/90 shadow-[inset_0_0_90px_rgba(224,242,254,0.85)]"
        >
          <div
            style={{
              transform: `rotate(-20deg) scaleY(${0.65 + (hud.samuraiSlashFlashRatio ?? 0) * 0.65})`,
            }}
            className="absolute -left-1/4 top-1/2 h-4 sm:h-7 w-[150%] -translate-y-1/2 bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_32px_rgba(125,211,252,0.95)]"
          />
        </div>
      )}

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
              {hud.isGaijinStage ? (
                <div className="flex items-center gap-1 rounded border border-red-400/70 bg-red-950/90 px-2 py-0.5 text-[10px] sm:text-xs font-black uppercase tracking-wider text-amber-300 shadow">
                  <Shield className="h-3.5 w-3.5 fill-amber-400 text-amber-200 shrink-0" />
                  <span>UNSTOPPABLE · TRAINS ONLY</span>
                </div>
              ) : (
                <div
                  className="flex items-center gap-1"
                  aria-label={`Lives: ${hud.lives}`}
                >
                  {Array.from({ length: Math.max(hud.maxLives === 1 ? 1 : 3, hud.lives) }).map((_, i) => {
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
              )}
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

            {(hud.activePerkLabel || hud.shieldActive) && (
              <div className="mt-1 flex items-center gap-1.5 rounded-md border border-slate-950 bg-slate-900/90 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-cyan-300 shadow">
                {hud.shieldActive ? (
                  <Shield className="h-3.5 w-3.5 fill-cyan-400 text-cyan-200" />
                ) : (
                  <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                )}
                <span>{hud.activePerkLabel}</span>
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
                className={`h-full transition-all duration-100 ${
                  hud.isKawaiiTheme
                    ? 'bg-gradient-to-r from-pink-400 via-fuchsia-400 to-amber-300'
                    : hud.isSamuraiStage
                      ? 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300'
                      : hud.isDrunkStage
                        ? 'bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-300'
                        : hud.isGaijinStage
                          ? 'bg-gradient-to-r from-red-600 via-amber-400 to-yellow-300'
                          : 'bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-300'
                }`}
                style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
              />
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-slate-200 arcade-stroke-sm">
            <TrainFront className="h-3.5 w-3.5 text-sky-300" />
            <span>
              {hud.trainLabel} · {hud.platformLabel} · {hud.currentZoneJapanese}
            </span>
          </div>
          {hud.isSamuraiStage && hud.samuraiArmor && (
            <div className="mt-1.5 grid w-full grid-cols-4 gap-1 rounded-lg border border-amber-400/55 bg-slate-950/90 p-1 shadow">
              {(
                [
                  ['kabuto', 'KABUTO'],
                  ['do', 'CUIRASS'],
                  ['sode', 'SODE'],
                  ['suneate', 'SHINS'],
                ] as const
              ).map(([piece, label]) => {
                const intact = hud.samuraiArmor?.[piece] ?? false;
                return (
                  <div
                    key={piece}
                    className={`rounded px-1 py-0.5 text-center text-[9px] font-black uppercase tracking-wider ${
                      intact
                        ? 'bg-red-600/30 text-amber-200 border border-amber-400/65'
                        : 'bg-slate-900/80 text-slate-500 line-through border border-slate-800'
                    }`}
                  >
                    {label}
                  </div>
                );
              })}
            </div>
          )}
          {hud.isGaijinStage && hud.gaijinGear && (
            <div className="mt-1.5 flex w-full flex-col gap-1">
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-red-500/50 bg-slate-950/90 p-1 shadow">
                {(['helmet', 'pads', 'jersey', 'cleats'] as const).map((piece) => {
                  const intact = hud.gaijinGear?.[piece] ?? false;
                  return (
                    <div
                      key={piece}
                      className={`rounded px-1 py-0.5 text-center text-[9px] font-black uppercase tracking-wider ${
                        intact
                          ? 'bg-amber-400/20 text-amber-200 border border-amber-400/60'
                          : 'bg-slate-900/80 text-slate-500 line-through border border-slate-800'
                      }`}
                    >
                      {piece}
                    </div>
                  );
                })}
              </div>
              {((hud.gaijinRageRatio ?? 0) > 0.01 || (hud.gaijinWeedRatio ?? 0) > 0.01) && (
                <div className="flex items-center gap-1.5">
                  {(hud.gaijinRageRatio ?? 0) > 0.01 && (
                    <div className="flex flex-1 items-center gap-1.5 rounded border border-amber-400/60 bg-slate-950/90 px-2 py-0.5">
                      <span className="text-[9px] font-black uppercase text-amber-300">RAGE</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-gradient-to-r from-orange-500 to-yellow-300"
                          style={{ width: `${Math.round((hud.gaijinRageRatio ?? 0) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {(hud.gaijinWeedRatio ?? 0) > 0.01 && (
                    <div className="flex flex-1 items-center gap-1.5 rounded border border-emerald-400/60 bg-slate-950/90 px-2 py-0.5">
                      <span className="text-[9px] font-black uppercase text-emerald-300">
                        SLOW-MO+JUMP
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-lime-300"
                          style={{ width: `${Math.round((hud.gaijinWeedRatio ?? 0) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {hud.isDrunkStage && typeof hud.sakeMeter === 'number' && (
            <div className="mt-1.5 flex w-full items-center gap-2 rounded-lg border border-amber-400/55 bg-slate-950/90 px-2.5 py-1 shadow">
              <Wine
                className={`h-3.5 w-3.5 shrink-0 ${
                  hud.isVomiting
                    ? 'text-lime-400 animate-bounce'
                    : hud.sakeMeter < 30
                      ? 'text-red-400 animate-pulse'
                      : (hud.recentSakeCount ?? 0) >= 4
                        ? 'text-lime-300 animate-pulse'
                        : 'text-amber-300'
                }`}
              />
              <span
                className={`text-[10px] font-black uppercase tracking-wider shrink-0 ${
                  hud.isVomiting || (hud.recentSakeCount ?? 0) >= 4
                    ? 'text-lime-300'
                    : 'text-amber-200'
                }`}
              >
                {hud.isVomiting
                  ? 'BERO!'
                  : hud.sakeMeter < 30
                    ? 'DRINK!'
                    : (hud.recentSakeCount ?? 0) >= 4
                      ? '4/5!'
                      : hud.drunkLevelLabel || 'SAKE'}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800 border border-slate-950">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.isVomiting
                      ? 'bg-gradient-to-r from-lime-500 to-emerald-400 animate-pulse'
                      : hud.sakeMeter < 30
                        ? 'bg-gradient-to-r from-red-600 to-orange-400 animate-pulse'
                        : (hud.recentSakeCount ?? 0) >= 4
                          ? 'bg-gradient-to-r from-amber-400 to-lime-400'
                          : 'bg-gradient-to-r from-amber-500 via-yellow-300 to-emerald-400'
                  }`}
                  style={{ width: `${hud.sakeMeter}%` }}
                />
              </div>
              <span
                className={`font-arcade text-sm leading-none tabular-nums ${
                  hud.isVomiting
                    ? 'text-lime-400'
                    : hud.sakeMeter < 30
                      ? 'text-red-400'
                      : 'text-yellow-300'
                }`}
              >
                {hud.sakeMeter}%
              </span>
            </div>
          )}
          {hud.isDailyChallenge && (
            <div
              className={`mt-1 flex items-center gap-2 rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide shadow ${
                hud.dailyObjectiveMet
                  ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-300'
                  : 'border-amber-400/60 bg-slate-950/85 text-amber-300'
              }`}
            >
              <span>DAILY: {hud.dailyConstraintLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {hud.dailyObjectiveMet ? '✓ ' : ''}
                {hud.dailyObjectiveProgress}
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Optional FPS + Train Departure Countdown + Pause */}
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 shrink-0">
          {typeof hud.fps === 'number' && (
            <div
              aria-label={`Frames per second: ${hud.fps}`}
              className="font-hud text-xs sm:text-sm font-extrabold tabular-nums text-emerald-300 arcade-stroke-sm whitespace-nowrap"
            >
              {hud.fps} FPS
            </div>
          )}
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
                {hud.departureTimeLabel}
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
            {hud.distanceMeters}m / {hud.totalMeters}m · {hud.shortPlatformLabel}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full border border-slate-950 bg-slate-900/90">
          <div
            className={`h-full transition-all duration-100 ${
              hud.isKawaiiTheme
                ? 'bg-gradient-to-r from-pink-400 via-fuchsia-400 to-amber-300'
                : hud.isSamuraiStage
                  ? 'bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300'
                  : hud.isDrunkStage
                    ? 'bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-300'
                    : hud.isGaijinStage
                      ? 'bg-gradient-to-r from-red-600 via-amber-400 to-yellow-300'
                      : 'bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-300'
            }`}
            style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
          />
        </div>
        {hud.isSamuraiStage && hud.samuraiArmor && (
          <div className="mt-1 flex items-center gap-1">
            {(
              [
                ['kabuto', 'KABUTO'],
                ['do', 'CUIRASS'],
                ['sode', 'SODE'],
                ['suneate', 'SHINS'],
              ] as const
            ).map(([piece, label]) => {
              const intact = hud.samuraiArmor?.[piece] ?? false;
              return (
                <span
                  key={piece}
                  className={`flex-1 rounded px-1 py-0.5 text-center text-[8px] font-black uppercase ${
                    intact
                      ? 'bg-red-600/35 text-amber-200 border border-amber-400/65'
                      : 'bg-slate-900/80 text-slate-500 line-through border border-slate-800'
                  }`}
                >
                  {label}
                </span>
              );
            })}
          </div>
        )}
        {hud.isGaijinStage && hud.gaijinGear && (
          <div className="mt-1 flex items-center gap-1">
            {(['helmet', 'pads', 'jersey', 'cleats'] as const).map((piece) => {
              const intact = hud.gaijinGear?.[piece] ?? false;
              return (
                <span
                  key={piece}
                  className={`flex-1 rounded px-1 py-0.5 text-center text-[8px] font-black uppercase ${
                    intact
                      ? 'bg-amber-400/25 text-amber-200 border border-amber-400/60'
                      : 'bg-slate-900/80 text-slate-500 line-through border border-slate-800'
                  }`}
                >
                  {piece}
                </span>
              );
            })}
            {(hud.gaijinRageRatio ?? 0) > 0.01 && (
              <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[8px] font-black text-slate-950">
                RAGE
              </span>
            )}
            {(hud.gaijinWeedRatio ?? 0) > 0.01 && (
              <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[8px] font-black text-slate-950">
                HAZE
              </span>
            )}
          </div>
        )}
        {hud.isDrunkStage && typeof hud.sakeMeter === 'number' && (
          <div className="mt-1 flex items-center gap-1.5">
            <Wine
              className={`h-3.5 w-3.5 shrink-0 ${
                hud.isVomiting
                  ? 'text-lime-400 animate-bounce'
                  : hud.sakeMeter < 30
                    ? 'text-red-400 animate-pulse'
                    : 'text-amber-300'
              }`}
            />
            <span className="text-[10px] font-black uppercase text-amber-200 arcade-stroke-sm">
              {hud.isVomiting
                ? 'BERO!'
                : hud.sakeMeter < 30
                  ? 'DRINK!'
                  : (hud.recentSakeCount ?? 0) >= 4
                    ? '4/5!'
                    : hud.drunkLevelLabel || 'SAKE'}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full border border-slate-950 bg-slate-900/90">
              <div
                className={`h-full transition-all duration-100 ${
                  hud.isVomiting
                    ? 'bg-gradient-to-r from-lime-500 to-emerald-400 animate-pulse'
                    : hud.sakeMeter < 30
                      ? 'bg-gradient-to-r from-red-600 to-orange-400 animate-pulse'
                      : 'bg-gradient-to-r from-amber-500 via-yellow-300 to-emerald-400'
                }`}
                style={{ width: `${hud.sakeMeter}%` }}
              />
            </div>
            <span
              className={`font-arcade text-xs tabular-nums arcade-stroke-sm ${
                hud.isVomiting
                  ? 'text-lime-400'
                  : hud.sakeMeter < 30
                    ? 'text-red-400'
                    : 'text-yellow-300'
              }`}
            >
              {hud.sakeMeter}%
            </span>
          </div>
        )}
        {hud.isDailyChallenge && (
          <div
            className={`mt-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide arcade-stroke-sm ${
              hud.dailyObjectiveMet ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            <span>DAILY · {hud.dailyConstraintLabel}</span>
            <span className="tabular-nums">
              {hud.dailyObjectiveMet ? '✓ ' : ''}
              {hud.dailyObjectiveProgress}
            </span>
          </div>
        )}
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
          FINAL SPRINT! CATCH THE {hud.trainLabel}!
        </div>
      )}

      {hud.chaserActive && (
        <div className="pointer-events-none absolute top-36 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-lg border-2 border-slate-950 bg-blue-700 px-3 py-1 font-hud text-xs font-extrabold uppercase tracking-wider text-white shadow-lg animate-warning-shake">
          <AlertTriangle className="h-4 w-4 text-yellow-300" />
          <span>SECURITY GUARD CHASING! SWITCH LANES!</span>
        </div>
      )}

      {hud.isVomiting && (
        <div className="pointer-events-none absolute top-28 sm:top-32 left-1/2 -translate-x-1/2 w-[min(90vw,360px)] rounded-2xl border-3 border-slate-950 bg-gradient-to-b from-lime-400 to-emerald-600 px-4 py-2.5 text-center shadow-[0_6px_0_#0f172a]">
          <div className="font-arcade text-2xl sm:text-3xl tracking-wider text-slate-950">
            BERO BERO!! VOMITING!
          </div>
          <div className="text-xs font-black text-slate-950/90">
            「ベロベロ〜…おえっぷ…飲み過ぎた〜！」
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-slate-950 bg-slate-950/75">
              <div
                className="h-full bg-yellow-300 transition-all duration-75"
                style={{
                  width: `${Math.min(100, Math.round(((hud.vomitCooldownRemaining ?? 0) / 3) * 100))}%`,
                }}
              />
            </div>
            <span className="font-arcade text-lg text-slate-950 tabular-nums">
              {(hud.vomitCooldownRemaining ?? 0).toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      {hud.trainCrossingAlert && (
        <div className="pointer-events-none absolute top-28 sm:top-32 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-xl border-3 border-slate-950 bg-red-600 px-4 py-1.5 font-arcade text-lg sm:text-2xl tracking-wider text-yellow-300 shadow-[0_5px_0_#0f172a] animate-warning-shake whitespace-nowrap">
          <TrainFront className="h-5 w-5 text-yellow-300 shrink-0" />
          <span>YAMANOTE CROSSING AHEAD — TIME IT OR JUMP!</span>
        </div>
      )}

      {hud.nearTrackEdge && !hud.isVomiting && !hud.trainCrossingAlert && (
        <div className="pointer-events-none absolute top-36 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-lg border-2 border-slate-950 bg-red-600 px-3.5 py-1 font-arcade text-lg sm:text-xl tracking-wider text-yellow-300 shadow-lg animate-warning-shake whitespace-nowrap">
          <AlertTriangle className="h-4 w-4 text-yellow-300 shrink-0" />
          <span>
            {hud.nearTrackEdgeSide === 'left'
              ? 'LEFT TRACK EDGE! STEER RIGHT →'
              : '← RIGHT TRACK EDGE! STEER LEFT'}
          </span>
        </div>
      )}

      {hud.isDrunkSpinning && !hud.nearTrackEdge && !hud.isVomiting && (
        <div className="pointer-events-none absolute top-36 left-1/2 -translate-x-1/2 rounded-lg border-2 border-slate-950 bg-amber-500 px-3.5 py-0.5 font-arcade text-lg tracking-wider text-slate-950 shadow-lg animate-pulse whitespace-nowrap">
          DIZZY SPIN! COUNTER-STEER!
        </div>
      )}

      {/* Stage 4 Pre-Run Japanese Male Warning Intro Overlay */}
      {hud.isStageIntro && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/55 p-4 pb-8">
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-400/70 bg-slate-950/96 p-4 sm:p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                STAGE 4 · DRUNK SALARYMAN WARNING
              </span>
              <span className="font-arcade text-2xl text-yellow-300 tabular-nums">
                {hud.introCountdown || 1}
              </span>
            </div>

            <div className="mt-2.5 rounded-xl border border-orange-500/40 bg-slate-900/90 p-3">
              <div className="font-hud text-sm sm:text-base font-black text-amber-200 leading-snug">
                {hud.introJapaneseLine}
              </div>
              <div className="mt-1 text-xs text-slate-300 leading-snug">
                {hud.introEnglishLine}
              </div>
            </div>

            <div className="mt-3 space-y-1.5 text-xs text-slate-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <span>
                  <strong className="text-red-300">BOTH LEFT &amp; RIGHT EDGES</strong> drop onto live train tracks!
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Wine className="h-4 w-4 shrink-0 text-lime-400 mt-0.5" />
                <span>
                  More sake = wilder wobble! Going without sake warps your vision, and drinking <strong className="text-lime-300">5 bottles in 18s</strong> triggers a <strong className="text-lime-300">3s vomit stop</strong>!
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkipIntro}
              className="mt-4 w-full cursor-pointer touch-manipulation rounded-xl border-2 border-slate-950 bg-gradient-to-b from-yellow-300 to-amber-500 py-2.5 font-arcade text-2xl text-slate-950 shadow-[0_4px_0_#0f172a] hover:brightness-105 active:translate-y-0.5"
            >
              RUN NOW!
            </button>
          </div>
        </div>
      )}

      {/* Obstacle / Foul warning toast */}
      {hud.warningMessage && (
        <div className="pointer-events-none absolute top-44 left-1/2 -translate-x-1/2 rounded-lg bg-red-600 px-4 py-1 font-arcade text-xl tracking-wide text-white border-2 border-slate-950 shadow-lg whitespace-nowrap">
          {hud.warningMessage}
        </div>
      )}

      {/* Middle-Right: "NO!" / "STAFF ONLY!" Dangerous NPC Sign (hidden on Stage 5 where no NPC can stop you) */}
      {!hud.isGaijinStage && (
        <div
          className={`fixed right-3 sm:right-6 top-[44%] -translate-y-1/2 flex flex-col items-center transition-all duration-150 ${
            hud.dangerLevel > 0.25 || hud.chaserActive
              ? 'scale-110 opacity-100 animate-warning-shake'
              : 'scale-85 opacity-80'
          }`}
        >
          <div className="relative h-16 w-16 sm:h-22 sm:w-22 rounded-full border-4 border-red-600 bg-white/95 shadow-[0_4px_14px_rgba(0,0,0,0.45)] flex items-center justify-center overflow-hidden">
            {hud.chikanInstantLose ? (
              <svg width="56" height="56" viewBox="0 0 64 64" aria-hidden="true">
                <path
                  d="M12 62 C12 46 52 46 52 62 Z"
                  fill="#581c87"
                  stroke="#0f172a"
                  strokeWidth="2"
                />
                <circle cx="32" cy="33" r="13" fill="#e8b896" stroke="#0f172a" strokeWidth="2" />
                <rect x="19" y="29" width="11" height="6" rx="1.5" fill="#090d16" />
                <rect x="34" y="29" width="11" height="6" rx="1.5" fill="#090d16" />
                <line x1="30" y1="32" x2="34" y2="32" stroke="#0f172a" strokeWidth="2" />
                <path d="M13 24 L51 24 L49 20 L15 20 Z" fill="#18181b" stroke="#0f172a" strokeWidth="1.5" />
                <path d="M20 20 L44 20 L41 10 L23 10 Z" fill="#27272a" stroke="#0f172a" strokeWidth="1.5" />
                <rect x="20" y="18" width="24" height="3" fill="#e879f9" />
              </svg>
            ) : (
              <svg width="56" height="56" viewBox="0 0 64 64" aria-hidden="true">
                <path
                  d="M12 62 C12 46 52 46 52 62 Z"
                  fill={hud.onlyStaffFoul ? '#065f46' : '#1d4ed8'}
                  stroke="#0f172a"
                  strokeWidth="2"
                />
                <path d="M27 48 L32 60 L37 48 Z" fill="#ffffff" />
                <path
                  d="M30 50 L34 50 L33 60 L31 60 Z"
                  fill={hud.onlyStaffFoul ? '#10b981' : '#0f172a'}
                />
                <circle cx="32" cy="32" r="13" fill="#f3c6a5" stroke="#0f172a" strokeWidth="2" />
                <rect x="22" y="29" width="8" height="6" rx="1" fill="#e0f2fe" stroke="#0f172a" strokeWidth="1.5" />
                <rect x="34" y="29" width="8" height="6" rx="1" fill="#e0f2fe" stroke="#0f172a" strokeWidth="1.5" />
                <line x1="30" y1="32" x2="34" y2="32" stroke="#0f172a" strokeWidth="1.5" />
                <circle cx="26" cy="32" r="1.5" fill="#0f172a" />
                <circle cx="38" cy="32" r="1.5" fill="#0f172a" />
                <line x1="27" y1="39" x2="37" y2="39" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" />
                <path
                  d="M17 22 L47 22 L44 10 L20 10 Z"
                  fill={hud.onlyStaffFoul ? '#047857' : '#1e3a8a'}
                  stroke="#0f172a"
                  strokeWidth="2"
                />
                <rect x="17" y="21" width="30" height="4" rx="1" fill="#0f172a" />
                <circle cx="32" cy="15" r="3.2" fill="#facc15" stroke="#0f172a" strokeWidth="1" />
              </svg>
            )}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-2 w-24 rotate-45 bg-red-600/90" />
            </div>
          </div>

          <span className="font-arcade text-xl sm:text-2xl text-red-500 arcade-stroke -mt-2.5">
            {hud.chikanInstantLose ? 'CHIKAN!' : hud.onlyStaffFoul ? 'STAFF!' : 'NO!'}
          </span>

          {hud.nearestDangerLabel && (
            <div className="mt-0.5 rounded bg-red-600 px-2 py-0.5 font-hud text-[10px] sm:text-[11px] font-bold uppercase text-white shadow border border-slate-950 whitespace-nowrap">
              AVOID {hud.nearestDangerLabel}!
            </div>
          )}
        </div>
      )}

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
