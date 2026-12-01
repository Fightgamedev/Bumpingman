import React, { useRef, useState } from 'react';

interface MobileControlsProps {
  onJoystickMove: (nx: number, ny: number) => void;
  onStepLane: (dir: -1 | 1) => void;
  onJumpPress: () => void;
  onSlidePress: () => void;
  onBumpPress: () => void;
  dashCooldownRatio: number;
  isJumping: boolean;
  isSliding: boolean;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  onJoystickMove,
  onStepLane,
  onJumpPress,
  onSlidePress,
  onBumpPress,
  dashCooldownRatio,
  isJumping,
  isSliding,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const swipeOrigin = useRef<{ id: number; x: number; y: number; handled: boolean } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [bumpActive, setBumpActive] = useState(false);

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

  const cooldownReady = dashCooldownRatio <= 0.02;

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
        className={`pointer-events-auto relative flex h-32 w-32 sm:h-38 sm:w-38 items-center justify-center rounded-full border-4 bg-slate-900/50 shadow-xl touch-none transition-colors ${
          isJumping
            ? 'border-emerald-300'
            : isSliding
              ? 'border-amber-300'
              : 'border-white/80'
        }`}
      >
        <span
          className={`absolute top-1.5 text-[10px] font-black ${
            isJumping ? 'text-emerald-300' : 'text-white/80'
          }`}
        >
          ▲ JUMP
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
        <span>A/D or ◀/▶: Lanes</span>
        <span aria-hidden="true">·</span>
        <span>W/▲: Jump</span>
        <span aria-hidden="true">·</span>
        <span>S/▼: Slide</span>
        <span aria-hidden="true">·</span>
        <span>Space: Shoulder Bump</span>
      </div>

      {/* Right: Big Blue Shoulder-Bump Action Button */}
      <div className="pointer-events-auto flex items-end touch-none">
        <button
          type="button"
          aria-label="Shoulder Bump Dash"
          onPointerDown={(e) => {
            e.stopPropagation();
            setBumpActive(true);
            onBumpPress();
          }}
          onPointerUp={() => setBumpActive(false)}
          onPointerCancel={() => setBumpActive(false)}
          className={`relative flex h-24 w-24 sm:h-28 sm:w-28 flex-col items-center justify-center rounded-full border-4 border-white shadow-[0_8px_20px_rgba(0,0,0,0.5)] transition-transform cursor-pointer touch-manipulation ${
            bumpActive ? 'scale-90' : 'scale-100'
          } ${
            cooldownReady
              ? 'bg-gradient-to-b from-sky-400 via-blue-600 to-blue-800'
              : 'bg-gradient-to-b from-slate-500 to-slate-700 opacity-85'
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
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-arcade text-sm tracking-wider text-yellow-300 arcade-stroke-sm -mt-1">
            BUMP!
          </span>
        </button>
      </div>
    </div>
  );
};
