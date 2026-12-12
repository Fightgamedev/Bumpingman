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
    <div className="relative inline-flex items-center justify-center gap-2 sm:gap-4 select-none">
      <div className="flex flex-col items-center text-center leading-none">
        <div className="relative">
          <h1 className="font-arcade text-[42px] leading-[0.9] sm:text-6xl md:text-7xl [@media(max-height:700px)]:text-[36px] tracking-wide -skew-x-6 bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow-[0_4px_0_#090d16]">
            BUMPING MAN
          </h1>
          <span
            aria-hidden="true"
            className="font-arcade text-[42px] leading-[0.9] sm:text-6xl md:text-7xl [@media(max-height:700px)]:text-[36px] tracking-wide -skew-x-6 text-amber-400 arcade-stroke absolute inset-0 -z-10"
          >
            BUMPING MAN
          </span>
        </div>

        {/* Speed-line arcade subtitle */}
        <div className="mt-0.5 sm:mt-1 flex items-center justify-center gap-2 sm:gap-3 drop-shadow-[0_2px_10px_rgba(2,6,23,0.95)]">
          <span
            aria-hidden="true"
            className="h-[2px] w-7 sm:w-12 bg-gradient-to-r from-transparent via-sky-300 to-white rounded-full"
          />
          <span className="font-hud text-base sm:text-2xl [@media(max-height:700px)]:text-sm font-black italic text-white arcade-stroke-sm tracking-[0.2em]">
            ぶつかり男
          </span>
          <span
            aria-hidden="true"
            className="h-[2px] w-7 sm:w-12 bg-gradient-to-l from-transparent via-sky-300 to-white rounded-full"
          />
        </div>
      </div>

      {/* Tokyo Tower Arcade Emblem */}
      <svg
        width="30"
        height="48"
        viewBox="0 0 48 80"
        className="shrink-0 sm:w-[44px] sm:h-[72px] [@media(max-height:700px)]:w-[24px] [@media(max-height:700px)]:h-[40px] drop-shadow-[0_3px_8px_rgba(56,189,248,0.45)]"
        aria-hidden="true"
      >
        <path d="M24 2 L27 20 L21 20 Z" fill="#f43f5e" stroke="#090d16" strokeWidth="2" />
        <path d="M20 20 L28 20 L31 44 L17 44 Z" fill="#f8fafc" stroke="#090d16" strokeWidth="2" />
        <rect x="15" y="29" width="18" height="6" rx="1" fill="#f43f5e" stroke="#090d16" strokeWidth="2" />
        <path d="M16 44 L32 44 L42 76 L31 76 L24 58 L17 76 L6 76 Z" fill="#f43f5e" stroke="#090d16" strokeWidth="2" />
        <rect x="13" y="48" width="22" height="5" rx="1" fill="#fbbf24" stroke="#090d16" strokeWidth="1.5" />
      </svg>
    </div>
  );
};
