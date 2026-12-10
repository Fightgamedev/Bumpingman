import React from 'react';
import { AlertTriangle, Heart, Pause, Radio, Shield, Wine } from 'lucide-react';
import {
  FloatingPopup,
  HudSnapshot,
  RADIO_STATIONS,
  RadioStationId,
} from '../types/game';

interface GameplayHudProps {
  hud: HudSnapshot;
  popups: FloatingPopup[];
  onPause: () => void;
  onCycleRadio?: () => void;
  onSkipIntro?: () => void;
}

interface PriorityAlert {
  text: string;
  tone: 'critical' | 'warn' | 'toxic' | 'sprint' | 'milestone';
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function selectPriorityAlert(hud: HudSnapshot): PriorityAlert | null {
  if (hud.isGoalFinale) {
    return {
      text: hud.comboBanner || `GOAL!! CATCHING ${hud.trainLabel}!`,
      tone: 'milestone',
    };
  }
  if (hud.fumbleActive) {
    return {
      text: 'FUMBLE!! GRAB THE BOUNCING FOOTBALL!',
      tone: 'critical',
    };
  }
  if (hud.trainCrossingAlert) {
    return {
      text: 'TRAIN CROSSING AHEAD — TIME IT OR JUMP',
      tone: 'critical',
    };
  }
  if (hud.nearTrackEdge) {
    return {
      text:
        hud.nearTrackEdgeSide === 'left'
          ? 'LEFT TRACK EDGE — STEER RIGHT →'
          : '← RIGHT TRACK EDGE — STEER LEFT',
      tone: 'critical',
    };
  }
  if (hud.isVomiting) {
    return {
      text: `BERO BERO! VOMITING (${(hud.vomitCooldownRemaining ?? 0).toFixed(1)}s)`,
      tone: 'toxic',
    };
  }
  if (hud.isDrunkSpinning) {
    return {
      text: 'DIZZY SPIN — COUNTER-STEER',
      tone: 'warn',
    };
  }
  if (hud.warningMessage) {
    return {
      text: hud.warningMessage,
      tone: 'critical',
    };
  }
  if (hud.chaserActive) {
    return {
      text: 'SECURITY CHASING — SWITCH LANES',
      tone: 'critical',
    };
  }
  if (hud.isFinalSprint) {
    return {
      text: `FINAL SPRINT — ${hud.trainLabel}`,
      tone: 'sprint',
    };
  }
  if (hud.comboBanner) {
    return {
      text: hud.comboBanner,
      tone: 'milestone',
    };
  }
  return null;
}

function getContextBarState(hud: HudSnapshot): {
  label: string;
  labelTone: string;
  fillClass: string;
  subBarRatio: number | null;
  subBarClass: string;
} {
  if (hud.isDrunkStage && hud.isVomiting) {
    return {
      label: `BERO VOMIT · ${(hud.vomitCooldownRemaining ?? 0).toFixed(1)}s`,
      labelTone: 'text-lime-300',
      fillClass: 'from-lime-400 to-emerald-400',
      subBarRatio: Math.min(1, (hud.vomitCooldownRemaining ?? 0) / 3),
      subBarClass: 'bg-lime-300',
    };
  }
  if (hud.isDrunkStage && typeof hud.sakeMeter === 'number' && hud.sakeMeter < 35) {
    return {
      label: `LOW SAKE ${hud.sakeMeter}% · DRINK`,
      labelTone: 'text-red-300',
      fillClass: 'from-red-500 to-orange-400',
      subBarRatio: hud.sakeMeter / 100,
      subBarClass: 'bg-red-400',
    };
  }
  if (hud.isGaijinStage && (hud.gaijinWeedRatio ?? 0) > 0.01) {
    return {
      label: 'HERB HAZE · SLOW-MO',
      labelTone: 'text-emerald-300',
      fillClass: 'from-emerald-400 to-lime-300',
      subBarRatio: hud.gaijinWeedRatio ?? 0,
      subBarClass: 'bg-emerald-300',
    };
  }
  if (hud.isGaijinStage && (hud.gaijinRageRatio ?? 0) > 0.01) {
    return {
      label: 'RAGE SPEED BOOST',
      labelTone: 'text-amber-300',
      fillClass: 'from-orange-500 to-yellow-300',
      subBarRatio: hud.gaijinRageRatio ?? 0,
      subBarClass: 'bg-amber-300',
    };
  }
  if (hud.feverActive) {
    return {
      label: 'FEVER RUSH',
      labelTone: 'text-fuchsia-300',
      fillClass: 'from-fuchsia-400 via-pink-400 to-yellow-300',
      subBarRatio: hud.feverTimerRatio,
      subBarClass: 'bg-fuchsia-300',
    };
  }
  if ((hud.crowdDensityRatio ?? 0) >= 0.45 && hud.crowdDensityTier) {
    return {
      label: `${hud.crowdDensityTier} · ${(hud.crowdDensityMultiplier ?? 1).toFixed(1)}x`,
      labelTone:
        hud.crowdDensityTier === 'RUSH SURGE' ? 'text-rose-300' : 'text-orange-300',
      fillClass:
        hud.crowdDensityTier === 'RUSH SURGE'
          ? 'from-rose-500 via-orange-400 to-yellow-300'
          : 'from-orange-500 via-amber-400 to-yellow-300',
      subBarRatio: hud.isDrunkStage && typeof hud.sakeMeter === 'number' ? hud.sakeMeter / 100 : null,
      subBarClass: 'bg-amber-300',
    };
  }
  if (hud.shieldActive) {
    return {
      label: 'SHIELD READY',
      labelTone: 'text-cyan-300',
      fillClass: 'from-cyan-400 to-sky-300',
      subBarRatio: hud.isDrunkStage && typeof hud.sakeMeter === 'number' ? hud.sakeMeter / 100 : null,
      subBarClass: 'bg-amber-300',
    };
  }
  if (hud.isDailyChallenge && hud.dailyConstraintLabel) {
    return {
      label: `DAILY · ${hud.dailyConstraintLabel}`,
      labelTone: hud.dailyObjectiveMet ? 'text-emerald-300' : 'text-amber-200',
      fillClass: 'from-amber-400 via-yellow-300 to-emerald-400',
      subBarRatio: null,
      subBarClass: 'bg-amber-300',
    };
  }

  return {
    label: hud.shortPlatformLabel,
    labelTone: 'text-slate-100',
    fillClass: hud.isKawaiiTheme
      ? 'from-pink-400 via-fuchsia-400 to-amber-300'
      : hud.isSamuraiStage
        ? 'from-red-500 via-amber-400 to-yellow-300'
        : hud.isDrunkStage
          ? 'from-amber-500 via-orange-400 to-yellow-300'
          : hud.isGaijinStage
            ? 'from-red-600 via-amber-400 to-yellow-300'
            : 'from-cyan-400 via-sky-300 to-emerald-400',
    subBarRatio: hud.isDrunkStage && typeof hud.sakeMeter === 'number' ? hud.sakeMeter / 100 : null,
    subBarClass: 'bg-amber-300',
  };
}

const ContextProgressBar: React.FC<{ hud: HudSnapshot }> = ({ hud }) => {
  const ctx = getContextBarState(hud);
  const progressPct = Math.min(100, Math.max(0, Math.round(hud.progressRatio * 100)));

  return (
    <div className="w-full flex flex-col items-center">
      <div className="w-full rounded-xl border border-white/15 bg-slate-950/84 px-3 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
        <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold tracking-wide leading-none mb-1">
          <span className={`truncate uppercase ${ctx.labelTone}`}>{ctx.label}</span>

        <div className="flex items-center gap-2 shrink-0 tabular-nums text-slate-200">
          {hud.isSamuraiStage && hud.samuraiArmor && (
            <span className="flex items-center gap-1" aria-label="Samurai Armor">
              {(
                [
                  ['kabuto', 'K'],
                  ['do', 'D'],
                  ['sode', 'S'],
                  ['suneate', 'G'],
                ] as const
              ).map(([piece, code]) => (
                <span
                  key={piece}
                  className={
                    hud.samuraiArmor?.[piece]
                      ? 'text-amber-300 font-extrabold'
                      : 'text-slate-500 line-through'
                  }
                >
                  {code}
                </span>
              ))}
            </span>
          )}

          {hud.characterId === 'school_kid' && hud.stage2OutfitLabel && (
            <span
              className={
                (hud.stage2ItemsLeft ?? 0) === 0
                  ? 'text-pink-300 font-extrabold uppercase'
                  : (hud.stage2ItemsLeft ?? 5) <= 2
                    ? 'text-sky-300 font-extrabold uppercase'
                    : 'text-fuchsia-200 uppercase'
              }
            >
              {hud.stage2OutfitLabel}
              {(hud.stage2ItemsLeft ?? 0) > 0 ? ` (${hud.stage2ItemsLeft}/5)` : ''}
            </span>
          )}

          {hud.isGaijinStage && hud.gaijinGear && (
            <span className="flex items-center gap-1" aria-label="Football Gear">
              {(
                [
                  ['helmet', 'H'],
                  ['pads', 'P'],
                  ['jersey', 'J'],
                  ['cleats', 'C'],
                ] as const
              ).map(([piece, code]) => (
                <span
                  key={piece}
                  className={
                    hud.gaijinGear?.[piece]
                      ? 'text-amber-300 font-extrabold'
                      : 'text-slate-500 line-through'
                  }
                >
                  {code}
                </span>
              ))}
            </span>
          )}

          {hud.isDrunkStage && typeof hud.sakeMeter === 'number' && (
            <span
              className={
                hud.sakeMeter < 30
                  ? 'text-red-300 font-extrabold'
                  : (hud.recentSakeCount ?? 0) >= 4
                    ? 'text-lime-300 font-extrabold'
                    : 'text-amber-200'
              }
            >
              {(hud.recentSakeCount ?? 0) >= 4
                ? `SAKE ${hud.sakeMeter}% (4/5)`
                : `SAKE ${hud.sakeMeter}%`}
            </span>
          )}

          {hud.isDailyChallenge && hud.dailyObjectiveProgress && (
            <span className={hud.dailyObjectiveMet ? 'text-emerald-300' : 'text-amber-200'}>
              {hud.dailyObjectiveMet ? '✓ ' : ''}
              {hud.dailyObjectiveProgress}
            </span>
          )}

          <span className="text-sky-300">
            {hud.distanceMeters}/{hud.totalMeters}m
          </span>
        </div>
      </div>

        <div className="relative h-2 sm:h-2.5 w-full overflow-hidden rounded-full bg-slate-900/95 border border-white/10">
          <div
            className={`h-full bg-gradient-to-r transition-all duration-100 ${ctx.fillClass}`}
            style={{ width: `${progressPct}%` }}
          />
          {ctx.subBarRatio !== null && (
            <div
              className={`absolute bottom-0 left-0 h-[2px] transition-all duration-100 ${ctx.subBarClass}`}
              style={{ width: `${Math.round(Math.min(1, Math.max(0, ctx.subBarRatio)) * 100)}%` }}
            />
          )}
        </div>
      </div>
      {/* Curved glowing emerald bottom accent arc */}
      <svg
        viewBox="0 0 320 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none -mt-0.5 h-2.5 w-[97%] drop-shadow-[0_0_6px_rgba(16,185,129,0.9)]"
      >
        <path
          d="M 6 10 Q 160 1 314 10"
          fill="none"
          stroke="#10b981"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

export const GameplayHud: React.FC<GameplayHudProps> = ({
  hud,
  popups,
  onPause,
  onCycleRadio,
  onSkipIntro,
}) => {
  const isLowTime = hud.timeRemaining <= 14;
  const shakeX =
    hud.impactShakePx > 0
      ? Math.sin(hud.distanceMeters * 9 + hud.bumps * 7) * hud.impactShakePx
      : 0;
  const shakeY =
    hud.impactShakePx > 0
      ? Math.cos(hud.distanceMeters * 11 + hud.bumps * 5) * hud.impactShakePx * 0.7
      : 0;

  const priorityAlert = selectPriorityAlert(hud);
  const showCompactDanger =
    !hud.isGaijinStage && (hud.dangerLevel > 0.35 || hud.chaserActive);

  // Restrain world-space overlays so center sightline stays open during high-density bursts
  const visiblePopups = popups.slice(-3);
  const suppressAmbientBubbles =
    (hud.crowdDensityRatio ?? 0) >= 0.45 || priorityAlert?.tone === 'critical';
  const candidateBubbles = suppressAmbientBubbles
    ? hud.speechBubbles.filter((b) => b.isDangerous || b.isBump)
    : hud.speechBubbles;
  const prioritizedBubble =
    candidateBubbles.find((b) => b.isDangerous) ??
    candidateBubbles.find((b) => b.isBump) ??
    candidateBubbles[0];

  return (
    <div
      style={
        hud.impactShakePx > 0
          ? { transform: `translate(${shakeX}px, ${shakeY}px)` }
          : undefined
      }
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden transition-transform duration-75"
    >
      {/* Edge-weighted impact & status vignettes */}
      {(hud.gaijinWeedRatio ?? 0) > 0.01 && (
        <div
          style={{
            opacity: Math.min(0.55, 0.2 + (hud.gaijinWeedRatio ?? 0) * 0.35),
          }}
          className="pointer-events-none fixed inset-0 border-[8px] sm:border-[12px] border-emerald-400/70 shadow-[inset_0_0_64px_rgba(34,197,94,0.38)]"
        />
      )}
      {(hud.gaijinRageRatio ?? 0) > 0.01 && (
        <div
          style={{
            opacity: Math.min(0.52, 0.18 + (hud.gaijinRageRatio ?? 0) * 0.34),
          }}
          className="pointer-events-none fixed inset-0 border-[6px] sm:border-[10px] border-amber-400/70 shadow-[inset_0_0_56px_rgba(245,158,11,0.38)]"
        />
      )}
      {hud.crashFlashRatio > 0.02 && (
        <div
          style={{ opacity: hud.crashFlashRatio * 0.72 }}
          className="pointer-events-none fixed inset-0 border-[10px] sm:border-[14px] border-red-500/80 shadow-[inset_0_0_72px_rgba(239,68,68,0.6)]"
        />
      )}
      {(hud.bumpFlashRatio > 0.02 || hud.feverActive) && (
        <div
          style={{
            opacity: hud.feverActive ? 0.45 : hud.bumpFlashRatio * 0.45,
          }}
          className={`pointer-events-none fixed inset-0 border-[5px] sm:border-[8px] ${
            hud.feverActive
              ? 'border-fuchsia-400/70 shadow-[inset_0_0_52px_rgba(244,114,182,0.35)]'
              : 'border-amber-300/65 shadow-[inset_0_0_40px_rgba(250,204,21,0.28)]'
          }`}
        />
      )}
      {(hud.samuraiSlashFlashRatio ?? 0) > 0.01 && (
        <div
          style={{
            opacity: Math.min(0.68, (hud.samuraiSlashFlashRatio ?? 0) * 0.68),
          }}
          className="pointer-events-none fixed inset-0 overflow-hidden bg-gradient-to-br from-white/60 via-sky-100/35 to-cyan-300/25 border-[6px] sm:border-[10px] border-cyan-100/90 shadow-[inset_0_0_84px_rgba(224,242,254,0.8)]"
        >
          <div
            style={{
              transform: `rotate(-20deg) scaleY(${0.65 + (hud.samuraiSlashFlashRatio ?? 0) * 0.6})`,
            }}
            className="absolute -left-1/4 top-1/2 h-3.5 sm:h-6 w-[150%] -translate-y-1/2 bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_28px_rgba(125,211,252,0.9)]"
          />
        </div>
      )}

      {/* Minimal Top HUD Band */}
      <div className="px-3 pt-2 sm:px-5 sm:pt-3">
        <div className="flex items-start justify-between gap-2 sm:gap-4">
          {/* Top-Left: Score, Combo/Multiplier + Decay Bar, Lives */}
          <div className="flex flex-col items-start min-w-0">
            <div className="font-arcade italic text-3xl sm:text-4xl leading-none text-amber-300 arcade-stroke tabular-nums">
              {hud.score.toLocaleString()}
            </div>

            <div className="mt-0.5 flex items-center gap-2">
              <span
                key={hud.levelId === 'tokyo-station' ? `c-${hud.combo}` : undefined}
                className={`font-arcade italic text-base sm:text-xl leading-none arcade-stroke-sm tabular-nums whitespace-nowrap ${
                  hud.levelId === 'tokyo-station' && hud.combo >= 8
                    ? 'animate-combo-tier-pop text-yellow-300 drop-shadow-[0_0_10px_rgba(244,114,182,0.85)]'
                    : hud.levelId === 'tokyo-station' && hud.combo >= 3
                      ? 'animate-combo-tier-pop text-cyan-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                      : hud.combo >= 5
                        ? 'text-yellow-300'
                        : hud.combo > 1
                          ? 'text-fuchsia-300'
                          : 'text-white'
                }`}
              >
                {hud.combo > 0 ? `${hud.combo} HIT · X${hud.multiplier}` : 'X1'}
              </span>

              {hud.isGaijinStage ? (
                <span className="flex items-center gap-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-300 arcade-stroke-sm whitespace-nowrap">
                  <Shield className="h-3.5 w-3.5 fill-amber-400 text-amber-100 shrink-0" />
                  <span>TRAINS ONLY</span>
                </span>
              ) : (
                <div className="flex items-center gap-0.5" aria-label={`Lives: ${hud.lives}`}>
                  {Array.from({ length: Math.max(hud.maxLives === 1 ? 1 : 3, hud.lives) }).map(
                    (_, i) => {
                      const filled = i < hud.lives;
                      return (
                        <Heart
                          key={i}
                          className={`h-3.5 w-3.5 sm:h-4 sm:w-4 drop-shadow-[0_1px_0_#0f172a] ${
                            filled
                              ? 'fill-pink-500 text-pink-200'
                              : 'fill-slate-900/75 text-slate-500'
                          }`}
                        />
                      );
                    }
                  )}
                </div>
              )}
            </div>

            {hud.combo > 0 && (
              <div className="mt-1 h-1 w-24 sm:w-32 overflow-hidden rounded-full bg-slate-950/80">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.levelId === 'tokyo-station' && hud.combo >= 8
                      ? 'bg-gradient-to-r from-pink-500 via-yellow-300 to-cyan-300'
                      : hud.levelId === 'tokyo-station' && hud.combo >= 3
                        ? 'bg-gradient-to-r from-cyan-400 via-sky-300 to-yellow-300'
                        : 'bg-gradient-to-r from-fuchsia-400 to-yellow-300'
                  }`}
                  style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                />
              </div>
            )}

            {onCycleRadio && (() => {
              const stationId: RadioStationId = hud.radioStation ?? 'city-pop';
              const station =
                RADIO_STATIONS.find((s) => s.id === stationId) ?? RADIO_STATIONS[1];
              const isOnAir = Boolean(hud.radioOnAir);
              const toneClass =
                station.id === 'lofi-station'
                  ? 'border-emerald-400/50 text-emerald-100 hover:border-emerald-300'
                  : station.id === 'city-pop'
                    ? 'border-fuchsia-400/50 text-fuchsia-100 hover:border-fuchsia-300'
                    : 'border-amber-400/55 text-amber-100 hover:border-amber-300';
              const eqBarClass =
                station.id === 'lofi-station'
                  ? 'bg-emerald-400'
                  : station.id === 'city-pop'
                    ? 'bg-fuchsia-400'
                    : 'bg-amber-400';

              return (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCycleRadio();
                  }}
                  title={`Radio: ${station.name} (${station.subtitle}) — Tap or press R to switch station`}
                  aria-label={`Radio Station ${station.frequency} ${station.name}. ${isOnAir ? 'On Air' : 'Off Air'}. Tap to switch station.`}
                  className={`pointer-events-auto mt-1.5 inline-flex max-w-full cursor-pointer touch-manipulation items-center gap-1.5 rounded-xl border bg-slate-950/86 px-2.5 py-1 shadow-sm transition-all active:scale-95 ${toneClass}`}
                >
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest ${
                      isOnAir
                        ? 'border border-red-500/50 bg-red-950/90 text-red-300'
                        : 'border border-slate-600/50 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isOnAir
                          ? 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]'
                          : 'bg-slate-500'
                      }`}
                    />
                    <span>{isOnAir ? 'ON AIR' : 'MUTED'}</span>
                  </span>

                  <Radio className="h-3 w-3 shrink-0 opacity-85" />

                  <span className="truncate font-hud text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide">
                    {station.frequency} · {station.shortName}
                  </span>

                  {typeof hud.radioBpm === 'number' && hud.radioBpm > 0 && isOnAir && (
                    <span className="hidden sm:inline text-[10px] font-bold tabular-nums text-slate-300">
                      {hud.radioBpm} BPM
                    </span>
                  )}

                  {isOnAir && (
                    <span className="flex items-end gap-[2px] h-2.5 shrink-0" aria-hidden="true">
                      <span className={`w-[2px] h-1.5 rounded-full ${eqBarClass}`} />
                      <span className={`w-[2px] h-2.5 rounded-full ${eqBarClass}`} />
                      <span className={`w-[2px] h-2 rounded-full ${eqBarClass}`} />
                    </span>
                  )}

                  <span className="hidden md:inline rounded border border-white/15 bg-white/5 px-1 text-[9px] font-bold text-slate-300">
                    R
                  </span>
                </button>
              );
            })()}
          </div>

          {/* Top-Center (Desktop/Tablet): Single Context-Aware Progress Bar */}
          <div className="hidden sm:block w-72 md:w-96 shrink-0">
            <ContextProgressBar hud={hud} />
          </div>

          {/* Top-Right: Optional FPS, Countdown Clock, Pause & Compact Danger Indicator */}
          <div className="flex flex-col items-end gap-1 shrink-0">
            <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
              {typeof hud.fps === 'number' && (
                <span
                  aria-label={`Frames per second: ${hud.fps}`}
                  className="font-hud text-xs font-extrabold tabular-nums text-emerald-300 arcade-stroke-sm whitespace-nowrap"
                >
                  {hud.fps} FPS
                </span>
              )}

              <span
                className={`font-arcade italic text-3xl sm:text-4xl leading-none arcade-stroke tabular-nums whitespace-nowrap ${
                  isLowTime ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {formatClock(hud.timeRemaining)}
              </span>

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
                className="relative z-30 cursor-pointer touch-manipulation flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/90 bg-slate-950/82 text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
              >
                <Pause className="h-5 w-5 fill-white" />
              </button>
            </div>

            {showCompactDanger && (
              <div className="flex items-center gap-1 rounded-md border border-red-400/70 bg-red-950/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-red-200">
                <AlertTriangle className="h-3 w-3 text-yellow-300 shrink-0" />
                <span className="whitespace-nowrap">
                  {hud.chaserActive
                    ? 'SECURITY CHASE'
                    : `AVOID ${hud.nearestDangerLabel ?? 'HAZARD'}`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Top-Center (Mobile): Single Compact Context-Aware Progress Bar */}
        <div className="sm:hidden mt-1.5">
          <ContextProgressBar hud={hud} />
        </div>
      </div>

      {/* Single Prioritized Top-Edge Alert Slot (never stacks or blocks center lanes) */}
      {priorityAlert && !hud.isStageIntro && (
        <div className="mt-1.5 flex justify-center px-3">
          <div
            key={
              hud.levelId === 'tokyo-station' && priorityAlert.tone === 'milestone'
                ? priorityAlert.text
                : undefined
            }
            className={`inline-flex max-w-[92vw] items-center gap-1.5 rounded-lg border px-3 py-1 font-hud text-[11px] sm:text-xs font-extrabold uppercase tracking-wider shadow ${
              priorityAlert.tone === 'critical'
                ? 'border-red-400/80 bg-red-950/90 text-yellow-200'
                : priorityAlert.tone === 'toxic'
                  ? 'border-lime-400/80 bg-lime-950/90 text-lime-200'
                  : priorityAlert.tone === 'warn'
                    ? 'border-amber-400/80 bg-amber-950/90 text-amber-100'
                    : priorityAlert.tone === 'sprint'
                      ? 'border-rose-400/80 bg-rose-950/90 text-yellow-200'
                      : hud.levelId === 'tokyo-station'
                        ? 'animate-combo-tier-pop border-yellow-300 bg-gradient-to-r from-slate-950/95 via-fuchsia-950/90 to-slate-950/95 text-yellow-300 shadow-[0_0_16px_rgba(250,204,21,0.45)]'
                        : 'border-yellow-300/80 bg-slate-950/88 text-yellow-300'
            }`}
          >
            {(priorityAlert.tone === 'critical' || priorityAlert.tone === 'warn') && (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-yellow-300" />
            )}
            <span className="truncate">{priorityAlert.text}</span>
          </div>
        </div>
      )}

      {/* Dramatic Comic Kanji Impact Splash (Stage 1 変へとう！ / Stage 2 最高！ / Stage 5 好球回復！) */}
      {hud.kanjiBanner && !hud.isStageIntro && (() => {
        const { kanji, romaji, sub, tone, ratio } = hud.kanjiBanner;
        const slamBoost = Math.max(0, ratio - 0.78) * 1.45;
        const opacity = Math.min(1, ratio / 0.26);
        const isSaikou = tone === 'saikou';
        const isRecover = tone === 'recover';
        const tilt = isRecover ? -1.8 : isSaikou ? -2.5 : -3.5;

        return (
          <div
            aria-live="assertive"
            style={{
              opacity,
              transform: `scale(${(1 + slamBoost).toFixed(3)}) rotate(${tilt}deg)`,
            }}
            className="pointer-events-none fixed inset-x-0 top-[20%] sm:top-[22%] z-35 flex flex-col items-center justify-center px-4 text-center"
          >
            <div
              className={`relative rounded-3xl border-4 px-6 py-3 sm:px-9 sm:py-4 ${
                isRecover
                  ? 'border-yellow-200 bg-gradient-to-br from-emerald-600/95 via-amber-500/94 to-yellow-500/95 shadow-[0_0_46px_rgba(250,204,21,0.8),0_10px_0_#0f172a]'
                  : isSaikou
                    ? 'border-sky-200 bg-gradient-to-br from-fuchsia-600/95 via-pink-500/94 to-sky-500/95 shadow-[0_0_46px_rgba(56,189,248,0.75),0_10px_0_#0f172a]'
                    : 'border-yellow-200 bg-gradient-to-br from-rose-600/95 via-orange-500/94 to-amber-500/95 shadow-[0_0_46px_rgba(251,191,36,0.75),0_10px_0_#0f172a]'
              }`}
            >
              <div
                className={`font-arcade text-5xl sm:text-7xl leading-none tracking-wider arcade-stroke ${
                  isRecover
                    ? 'text-yellow-200'
                    : isSaikou
                      ? 'text-sky-100'
                      : 'text-yellow-300'
                }`}
              >
                {kanji}
              </div>
              <div className="mt-1 font-arcade text-xl sm:text-2xl tracking-widest text-white arcade-stroke-sm">
                {romaji}
              </div>
              {sub && (
                <div
                  className={`mt-1.5 inline-block rounded-lg border border-slate-950/80 px-2.5 py-0.5 font-hud text-[11px] sm:text-xs font-black uppercase tracking-wider shadow ${
                    isRecover
                      ? 'bg-emerald-200 text-slate-950'
                      : isSaikou
                        ? 'bg-sky-200 text-slate-950'
                        : 'bg-yellow-300 text-slate-950'
                  }`}
                >
                  {sub}
                </div>
              )}
            </div>
          </div>
        );
      })()}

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
                  More sake = wilder wobble! Going without sake warps your vision, and drinking{' '}
                  <strong className="text-lime-300">5 bottles in 18s</strong> triggers a{' '}
                  <strong className="text-lime-300">3s vomit stop</strong>!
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

      {/* Single Compact World-Projected NPC Speech Tag */}
      {prioritizedBubble && !hud.isStageIntro && (
        <div
          key={prioritizedBubble.npcId}
          style={{
            left: `${prioritizedBubble.x}px`,
            top: `${prioritizedBubble.y - 10}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="pointer-events-none absolute transition-[left,top] duration-75 ease-linear"
        >
          <div
            className={`max-w-[165px] truncate rounded-lg border px-2 py-0.5 text-center font-hud text-[11px] font-extrabold shadow ${
              prioritizedBubble.isDangerous
                ? 'border-red-400/80 bg-red-950/90 text-red-100'
                : prioritizedBubble.isBump
                  ? 'border-amber-300/80 bg-amber-950/90 text-amber-100'
                  : 'border-white/25 bg-slate-950/80 text-white'
            }`}
          >
            {prioritizedBubble.jp}
          </div>
        </div>
      )}

      {/* Capped Compact Floating Score Popups (max 3) */}
      {visiblePopups.map((p) => {
        const isChain = p.emphasis === 'chain';
        const isLarge = p.emphasis === 'large';
        const isMedium = p.emphasis === 'medium';
        const animClass =
          isChain || isLarge ? 'animate-pop-score-heavy' : 'animate-pop-score';
        const colorClass = isChain
          ? 'text-cyan-300 text-2xl sm:text-3xl drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]'
          : isLarge
            ? 'text-yellow-300 text-3xl sm:text-4xl drop-shadow-[0_0_10px_rgba(250,204,21,0.8)]'
            : p.variant === 'sumo' || p.variant === 'perfect'
              ? 'text-yellow-300 text-2xl sm:text-3xl'
              : p.variant === 'dodge'
                ? 'text-emerald-300 text-lg sm:text-xl'
                : p.variant === 'danger' || p.variant === 'warning'
                  ? 'text-red-400 text-xl sm:text-2xl'
                  : isMedium
                    ? 'text-amber-300 text-2xl sm:text-3xl'
                    : 'text-amber-300 text-xl sm:text-2xl';
        return (
          <div
            key={p.id}
            style={{ left: p.x, top: p.y - 16 }}
            className={`${animClass} pointer-events-none absolute flex flex-col items-center whitespace-nowrap`}
          >
            <span className={`font-arcade arcade-stroke-sm ${colorClass}`}>
              {p.text}
            </span>
            {p.emphasis && p.subtext && (
              <span
                className={`-mt-0.5 font-hud text-[10px] sm:text-xs font-black uppercase tracking-wider arcade-stroke-sm ${
                  isChain
                    ? 'text-fuchsia-300'
                    : isLarge
                      ? 'text-amber-200'
                      : 'text-white/95'
                }`}
              >
                {p.subtext}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
