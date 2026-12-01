import React from 'react';

interface ArcadeLogoProps {
  compact?: boolean;
}

export const ArcadeLogo: React.FC<ArcadeLogoProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-2 select-none pointer-events-none">
        <div className="relative flex flex-col leading-none">
          <span className="font-arcade text-2xl sm:text-3xl tracking-wider text-amber-300 arcade-stroke">
            BUMPING MAN
          </span>
          <span className="font-hud text-xs sm:text-sm font-black text-white arcade-stroke-sm -mt-0.5 tracking-widest">
            ぶつかり男
          </span>
        </div>
        {/* Mini Tokyo Tower SVG */}
        <svg
          width="22"
          height="34"
          viewBox="0 0 36 56"
          className="shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]"
          aria-hidden="true"
        >
          <path d="M18 2 L20 14 L16 14 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="1.5" />
          <path d="M15 14 L21 14 L24 32 L12 32 Z" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
          <rect x="11" y="21" width="14" height="4" fill="#ef4444" stroke="#0f172a" strokeWidth="1.2" />
          <path d="M11 32 L25 32 L32 54 L23 54 L18 42 L13 54 L4 54 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  return (
    <div className="relative inline-flex items-center gap-3 sm:gap-4 select-none">
      <div className="flex flex-col items-center text-center leading-none">
        <div className="relative">
          <h1 className="font-arcade text-5xl sm:text-7xl md:text-8xl tracking-wide bg-gradient-to-b from-yellow-300 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow-[0_5px_0_#0f172a]">
            BUMPING MAN
          </h1>
          {/* Solid stroke layer behind gradient for crisp comic edge */}
          <span
            aria-hidden="true"
            className="font-arcade text-5xl sm:text-7xl md:text-8xl tracking-wide text-amber-400 arcade-stroke absolute inset-0 -z-10"
          >
            BUMPING MAN
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span className="font-hud text-xl sm:text-3xl font-black text-white arcade-stroke tracking-[0.18em]">
            ぶつかり男
          </span>
          {/* Running silhouette icon */}
          <svg
            width="34"
            height="34"
            viewBox="0 0 40 40"
            className="drop-shadow-[0_2px_0_#ffffff]"
            aria-hidden="true"
          >
            <circle cx="24" cy="7" r="4.2" fill="#0f172a" />
            <path
              d="M17 14 L26 12 L31 18 L27 21 L23 17 L19 23 L26 28 L23 36 L19 35 L21 29 L14 25 L10 32 L6 30 L12 20 Z"
              fill="#0f172a"
            />
          </svg>
        </div>
      </div>

      {/* Tokyo Tower Emblem */}
      <svg
        width="54"
        height="88"
        viewBox="0 0 48 80"
        className="shrink-0 hidden sm:block drop-shadow-[0_4px_0_#0f172a]"
        aria-hidden="true"
      >
        <path d="M24 2 L27 20 L21 20 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="2" />
        <path d="M20 20 L28 20 L31 44 L17 44 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
        <rect x="15" y="29" width="18" height="6" rx="1" fill="#ef4444" stroke="#0f172a" strokeWidth="2" />
        <path d="M16 44 L32 44 L42 76 L31 76 L24 58 L17 76 L6 76 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="2" />
        <rect x="13" y="48" width="22" height="5" rx="1" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
      </svg>
    </div>
  );
};
