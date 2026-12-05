import React, { useRef, useState } from 'react';
import { Flame, Shield, Sparkles, Sword, Wine, Zap } from 'lucide-react';
import { PlayerCharacterId } from '../types/game';

interface MobileControlsProps {
  onJoystickMove: (nx: number, ny: number) => void;
  onStepLane: (dir: -1 | 1) => void;
  onJumpPress: () => void;
  onSlidePress: () => void;
  onBumpPress: () => void;
  onFeverPress: () => void;
  dashCooldownRatio: number;
  isJumping: boolean;
  isSliding: boolean;
  combo: number;
  comboCharge: number;
  feverActive: boolean;
  characterId?: PlayerCharacterId;
  isKawaiiTheme?: boolean;
  noJump?: boolean;
  noAbilities?: boolean;
}

const BUMP_SFX_WORDS = ['ドカッ!', 'バキッ!', 'ガツン!', 'ドンッ!', 'ボカッ!'];
const KAWAII_SFX_WORDS = ['きゅんっ!', 'えいっ!', 'キラキラ!', 'ぴょんっ!'];
const SAMURAI_SFX_WORDS = ['一閃!', 'ズバッ!', 'スパッ!', '斬ッ!'];
const DRUNK_SFX_WORDS = ['うぃ〜っ!', 'ヒック!', 'ドンッ!', 'カンパーイ!'];
const GAIJIN_SFX_WORDS = ['SMASH!', 'BOOM!', 'TACKLED!', 'GO!!'];

interface ButtonBurst {
  id: number;
  word: string;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  onJoystickMove,
  onStepLane,
  onJumpPress,
  onSlidePress,
  onBumpPress,
  onFeverPress,
  dashCooldownRatio,
  isJumping,
  isSliding,
  combo,
  comboCharge,
  feverActive,
  characterId = 'bumping_man',
  isKawaiiTheme = false,
  noJump = false,
  noAbilities = false,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const swipeOrigin = useRef<{ id: number; x: number; y: number; handled: boolean } | null>(null);
  const burstSeq = useRef(1);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [bumpActive, setBumpActive] = useState(false);
  const [bursts, setBursts] = useState<ButtonBurst[]>([]);

  const maxRadius = 42;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onJoystickMove(dx / maxRadius, dy / maxRadius);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    resetStick();
  };

  // Full-screen swipe gesture layer (left/right = lanes, up = jump, down = slide)
  const handleSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    swipeOrigin.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      handled: false,
    };
  };

  const handleSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = swipeOrigin.current;
    if (!s || s.id !== e.pointerId || s.handled) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.hypot(dx, dy) < 26) return;

    s.handled = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      onStepLane(dx < 0 ? -1 : 1);
    } else if (dy < 0) {
      onJumpPress();
    } else {
      onSlidePress();
    }
  };

  const handleSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeOrigin.current?.id === e.pointerId) {
      swipeOrigin.current = null;
    }
  };

  const triggerButtonFx = () => {
    const id = burstSeq.current++;
    const pool =
      characterId === 'samurai'
        ? SAMURAI_SFX_WORDS
        : characterId === 'school_kid' || isKawaiiTheme
          ? KAWAII_SFX_WORDS
          : characterId === 'drunk_salaryman'
            ? DRUNK_SFX_WORDS
            : characterId === 'american_gaijin'
              ? GAIJIN_SFX_WORDS
              : BUMP_SFX_WORDS;
    const word = pool[id % pool.length];
    setBursts((prev) => [...prev.slice(-2), { id, word }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 560);
  };

  const cooldownReady = dashCooldownRatio <= 0.02;
  const feverReady = comboCharge >= 100 && !feverActive;
  const isHotCombo = combo >= 5 || feverActive;

  return (
    <div
      onPointerDown={handleSwipeDown}
      onPointerMove={handleSwipeMove}
      onPointerUp={handleSwipeUp}
      onPointerCancel={handleSwipeUp}
      className="fixed inset-0 z-20 flex items-end justify-between px-4 pb-5 sm:px-8 sm:pb-7 touch-none"
    >
      {/* Left: Virtual Joystick (Steer Lanes + Jump Up / Slide Down) */}
      <div
        ref={padRef}
        role="application"
        aria-label="Lane, Jump and Slide Joystick"
        onPointerDown={handleStickPointerDown}
        onPointerMove={handleStickPointerMove}
        onPointerUp={handleStickPointerUp}
        onPointerCancel={handleStickPointerUp}
        className={`pointer-events-auto relative flex h-32 w-32 sm:h-38 sm:w-38 items-center justify-center rounded-full border-4 bg-slate-900/58 shadow-[0_8px_24px_rgba(0,0,0,0.5)] touch-none transition-colors ${
          isJumping
            ? 'border-emerald-300'
            : isSliding
              ? 'border-amber-300'
              : 'border-white/90'
        }`}
      >
        <span
          className={`absolute top-1.5 text-[10px] font-black ${
            noJump
              ? 'text-red-400 line-through'
              : isJumping
                ? 'text-emerald-300'
                : 'text-white/80'
          }`}
        >
          {noJump ? '✕ LOCKED' : '▲ JUMP'}
        </span>
        <span
          className={`absolute bottom-1.5 text-[10px] font-black ${
            isSliding ? 'text-amber-300' : 'text-white/80'
          }`}
        >
          ▼ SLIDE
        </span>
        <span className="absolute left-2 text-[11px] font-black text-white/80">◀</span>
        <span className="absolute right-2 text-[11px] font-black text-white/80">▶</span>

        <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full border-2 border-white/30 bg-slate-950/35" />

        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className="absolute h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 border-white bg-gradient-to-b from-white to-slate-200 shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform duration-75"
        />
      </div>

      {/* Center subtle desktop hint */}
      <div className="pointer-events-none hidden md:flex items-center gap-3 rounded-lg bg-slate-950/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 border border-white/15">
        <span>A/D: Lanes</span>
        <span aria-hidden="true">·</span>
        <span>W: Jump</span>
        <span aria-hidden="true">·</span>
        <span>S: Slide</span>
        <span aria-hidden="true">·</span>
        <span>
          Space:{' '}
          {characterId === 'samurai'
            ? 'Katana Slash'
            : characterId === 'school_kid'
              ? 'Kawaii Boop'
              : characterId === 'drunk_salaryman'
                ? 'Drunk Tackle'
                : characterId === 'american_gaijin'
                  ? 'Football Tackle'
                  : 'Bump'}
        </span>
        <span aria-hidden="true">·</span>
        <span>E: Fever Blast</span>
      </div>

      {/* Right: Combo Ability (FEVER!) + Super Reactive BUMP! Button */}
      <div className="pointer-events-auto flex flex-col items-center gap-2.5 touch-none">
        {/* Combo Ability Charge / Fever Blast Button */}
        {!noAbilities ? (
          <button
            type="button"
            aria-label="Trigger Fever Shockwave Ability"
            disabled={!feverReady}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (feverReady) onFeverPress();
            }}
            className={`relative flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 font-arcade text-sm sm:text-base tracking-wider transition-all touch-manipulation ${
              feverActive
                ? 'border-yellow-200 bg-gradient-to-r from-fuchsia-600 via-rose-500 to-amber-400 text-white shadow-[0_0_24px_rgba(244,114,182,0.9)] scale-105'
                : feverReady
                  ? 'cursor-pointer border-white bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 text-slate-950 shadow-[0_0_22px_rgba(250,204,21,0.85)] animate-bounce hover:scale-105 active:scale-95'
                  : 'border-white/25 bg-slate-950/86 text-slate-200 shadow-md'
            }`}
          >
            {feverActive ? (
              <>
                <Flame className="h-4 w-4 fill-yellow-300 text-yellow-200" />
                <span>FEVER ACTIVE!</span>
              </>
            ) : feverReady ? (
              <>
                <Zap className="h-4 w-4 fill-slate-950 text-slate-950" />
                <span>FEVER BLAST!</span>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                <div className="h-2 w-14 sm:w-16 overflow-hidden rounded-full bg-slate-800 border border-white/20">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 via-amber-300 to-fuchsia-400 transition-all duration-150"
                    style={{ width: `${comboCharge}%` }}
                  />
                </div>
                <span className="font-hud text-[11px] font-black text-amber-300 tabular-nums">
                  {comboCharge}%
                </span>
              </div>
            )}
          </button>
        ) : (
          <div className="rounded-xl border border-red-500/40 bg-slate-950/80 px-3 py-1 font-hud text-[10px] font-bold uppercase tracking-wider text-red-300">
            Abilities Locked
          </div>
        )}

        {/* Big Reactive BUMP! Button */}
        <div className="relative flex items-center justify-center">
          {bursts.map((b) => (
            <React.Fragment key={b.id}>
              <span
                aria-hidden="true"
                className="animate-bump-ring pointer-events-none absolute inset-0 rounded-full border-4 border-yellow-300"
              />
              <span
                aria-hidden="true"
                className="animate-impact-tag pointer-events-none absolute -top-2 left-1/2 font-arcade text-xl sm:text-2xl text-yellow-300 arcade-stroke whitespace-nowrap"
              >
                {b.word}
              </span>
            </React.Fragment>
          ))}

          <button
            type="button"
            aria-label={
              characterId === 'samurai'
                ? 'Katana Slash Dash'
                : characterId === 'school_kid'
                  ? 'Kawaii Boop Dash'
                  : characterId === 'drunk_salaryman'
                    ? 'Drunk Tackle Dash'
                    : characterId === 'american_gaijin'
                      ? 'Football Tackle Dash'
                      : 'Shoulder Bump Dash'
            }
            onPointerDown={(e) => {
              e.stopPropagation();
              setBumpActive(true);
              if (cooldownReady) triggerButtonFx();
              onBumpPress();
            }}
            onPointerUp={() => setBumpActive(false)}
            onPointerCancel={() => setBumpActive(false)}
            className={`relative flex h-24 w-24 sm:h-28 sm:w-28 flex-col items-center justify-center rounded-full border-4 border-white transition-transform cursor-pointer touch-manipulation ${
              bumpActive
                ? 'scale-88 rotate-6'
                : isHotCombo
                  ? 'scale-105 hover:scale-110'
                  : 'scale-100 hover:scale-105'
            } ${
              feverActive
                ? 'bg-gradient-to-b from-fuchsia-400 via-rose-600 to-amber-600 shadow-[0_0_28px_rgba(244,114,182,0.95)]'
                : cooldownReady
                  ? isHotCombo
                    ? 'bg-gradient-to-b from-amber-300 via-orange-500 to-rose-600 shadow-[0_0_24px_rgba(251,191,36,0.85)]'
                    : characterId === 'samurai'
                      ? 'bg-gradient-to-b from-red-500 via-rose-700 to-amber-800 shadow-[0_8px_22px_rgba(0,0,0,0.55)]'
                      : characterId === 'school_kid' || isKawaiiTheme
                        ? 'bg-gradient-to-b from-pink-400 via-fuchsia-500 to-purple-700 shadow-[0_8px_22px_rgba(0,0,0,0.55)]'
                        : characterId === 'drunk_salaryman'
                          ? 'bg-gradient-to-b from-amber-400 via-orange-600 to-red-800 shadow-[0_8px_22px_rgba(0,0,0,0.55)]'
                          : characterId === 'american_gaijin'
                            ? 'bg-gradient-to-b from-red-500 via-red-700 to-amber-700 shadow-[0_8px_22px_rgba(0,0,0,0.55)]'
                            : 'bg-[radial-gradient(circle_at_35%_25%,#38bdf8_0%,#0284c7_52%,#1d4ed8_100%)] shadow-[0_0_24px_rgba(56,189,248,0.6),0_8px_22px_rgba(0,0,0,0.55)]'
                  : 'bg-gradient-to-b from-slate-500 to-slate-700 opacity-85 shadow-[0_6px_14px_rgba(0,0,0,0.45)]'
            }`}
          >
            {!cooldownReady && (
              <div
                className="absolute inset-1 rounded-full border-4 border-amber-300/80"
                style={{
                  clipPath: `inset(${Math.round(dashCooldownRatio * 100)}% 0 0 0)`,
                }}
              />
            )}
            {characterId === 'samurai' ? (
              <Sword className="h-10 w-10 text-amber-200 drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" />
            ) : characterId === 'school_kid' || isKawaiiTheme ? (
              <Sparkles className="h-10 w-10 text-yellow-200 drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" />
            ) : characterId === 'drunk_salaryman' ? (
              <Wine className="h-10 w-10 text-yellow-200 drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" />
            ) : characterId === 'american_gaijin' ? (
              <Shield className="h-10 w-10 text-amber-200 drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" />
            ) : (
              <svg
                width="44"
                height="44"
                viewBox="0 0 48 48"
                className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]"
                aria-hidden="true"
              >
                <circle cx="29" cy="9" r="4.8" fill="#ffffff" />
                <path
                  d="M19 18 L30 15 L37 22 L33 26 L28 21 L24 27 L32 33 L28 42 L23 41 L26 34 L17 29 L12 37 L7 34 L15 23 Z"
                  fill="#ffffff"
                />
                <path
                  d="M37 16 L43 13 M38 22 L45 22 M36 27 L42 30"
                  stroke="#fde047"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
            )}
            <span className="font-arcade italic text-sm sm:text-base tracking-wider text-yellow-300 arcade-stroke-sm -mt-0.5">
              {characterId === 'samurai'
                ? feverActive
                  ? '一閃!'
                  : 'SLASH!'
                : characterId === 'school_kid' || isKawaiiTheme
                  ? feverActive
                    ? 'KYUN!'
                    : 'BOOP!'
                  : characterId === 'drunk_salaryman'
                    ? feverActive
                      ? 'KANPAI!'
                      : 'TACKLE!'
                    : characterId === 'american_gaijin'
                      ? feverActive
                        ? 'RAGE!'
                        : 'TACKLE!'
                      : feverActive
                        ? 'SMASH!'
                        : 'BUMP!'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

