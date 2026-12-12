import React from 'react';
import { LevelId } from '../types/game';

interface StageCardArtProps {
  levelId: LevelId;
  className?: string;
}

export const StageCardArt: React.FC<StageCardArtProps> = ({
  levelId,
  className = 'w-full h-full',
}) => {
  switch (levelId) {
    case 'tokyo-station':
      return (
        <svg viewBox="0 0 120 72" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="tokyo-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="55%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.65" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" fill="url(#tokyo-sky)" />
          {/* Distant skyline */}
          <rect x="6" y="18" width="14" height="36" fill="#172554" />
          <rect x="98" y="14" width="16" height="40" fill="#172554" />
          <rect x="82" y="22" width="12" height="32" fill="#1e293b" />
          {/* Tokyo Station red-brick facade */}
          <rect x="14" y="34" width="92" height="26" fill="#7c2d12" />
          <path d="M18 34 Q28 19 38 34 Z" fill="#475569" stroke="#fbbf24" strokeWidth="1" />
          <path d="M82 34 Q92 19 102 34 Z" fill="#475569" stroke="#fbbf24" strokeWidth="1" />
          <rect x="44" y="29" width="32" height="31" fill="#9a3412" />
          <polygon points="42,29 60,18 78,29" fill="#334155" stroke="#fbbf24" strokeWidth="1" />
          {/* Warm glowing windows */}
          <rect x="22" y="40" width="5" height="9" rx="2.5" fill="#fde047" />
          <rect x="30" y="40" width="5" height="9" rx="2.5" fill="#fde047" />
          <rect x="49" y="38" width="6" height="12" rx="3" fill="#fef08a" />
          <rect x="57" y="38" width="6" height="12" rx="3" fill="#fef08a" />
          <rect x="65" y="38" width="6" height="12" rx="3" fill="#fef08a" />
          <rect x="85" y="40" width="5" height="9" rx="2.5" fill="#fde047" />
          <rect x="93" y="40" width="5" height="9" rx="2.5" fill="#fde047" />
          {/* Platform plaza & Shinkansen stripe */}
          <rect x="0" y="58" width="120" height="14" fill="#0f172a" />
          <rect x="0" y="58" width="120" height="2" fill="#facc15" opacity="0.85" />
        </svg>
      );

    case 'shinjuku-express':
      return (
        <svg viewBox="0 0 120 72" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="harajuku-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b0764" />
              <stop offset="55%" stopColor="#9d174d" />
              <stop offset="100%" stopColor="#f472b6" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" fill="url(#harajuku-sky)" />
          {/* Shinjuku / Harajuku facade */}
          <rect x="10" y="24" width="100" height="40" rx="2" fill="#e2e8f0" />
          <rect x="10" y="24" width="100" height="6" fill="#ec4899" />
          <rect x="46" y="16" width="28" height="12" rx="2" fill="#fbcfe8" stroke="#be185d" strokeWidth="1.5" />
          <circle cx="60" cy="22" r="3.5" fill="#ffffff" stroke="#be185d" strokeWidth="1" />
          {/* Classroom / boutique windows */}
          <rect x="16" y="34" width="16" height="10" rx="1" fill="#38bdf8" opacity="0.85" />
          <rect x="36" y="34" width="16" height="10" rx="1" fill="#38bdf8" opacity="0.85" />
          <rect x="68" y="34" width="16" height="10" rx="1" fill="#38bdf8" opacity="0.85" />
          <rect x="88" y="34" width="16" height="10" rx="1" fill="#38bdf8" opacity="0.85" />
          <rect x="16" y="48" width="16" height="10" rx="1" fill="#7dd3fc" opacity="0.7" />
          <rect x="88" y="48" width="16" height="10" rx="1" fill="#7dd3fc" opacity="0.7" />
          {/* Entrance */}
          <rect x="52" y="46" width="16" height="18" fill="#be185d" />
          {/* Sakura blossoms */}
          <circle cx="18" cy="14" r="3" fill="#fbcfe8" />
          <circle cx="102" cy="14" r="3.5" fill="#f9a8d4" />
          <circle cx="94" cy="19" r="2" fill="#fce7f3" />
          <rect x="0" y="62" width="120" height="10" fill="#1e1b4b" />
        </svg>
      );

    case 'kyoto-samurai':
      return (
        <svg viewBox="0 0 120 72" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="kyoto-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#052e16" />
              <stop offset="55%" stopColor="#065f46" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.65" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" fill="url(#kyoto-sky)" />
          {/* Sun / moon glow */}
          <circle cx="88" cy="24" r="14" fill="#fbbf24" opacity="0.35" />
          {/* Kyoto multi-tier pagoda */}
          <rect x="53" y="20" width="14" height="40" fill="#451a03" />
          <polygon points="36,52 84,52 76,45 44,45" fill="#dc2626" stroke="#fde047" strokeWidth="0.8" />
          <polygon points="40,41 80,41 73,35 47,35" fill="#dc2626" stroke="#fde047" strokeWidth="0.8" />
          <polygon points="44,31 76,31 70,25 50,25" fill="#dc2626" stroke="#fde047" strokeWidth="0.8" />
          <polygon points="48,22 72,22 60,12" fill="#b91c1c" stroke="#fde047" strokeWidth="0.8" />
          <rect x="59" y="5" width="2" height="8" fill="#fde047" />
          {/* Mini torii gate foreground left */}
          <rect x="14" y="42" width="3" height="20" fill="#ef4444" />
          <rect x="29" y="42" width="3" height="20" fill="#ef4444" />
          <rect x="11" y="40" width="24" height="3" rx="1" fill="#ef4444" />
          <rect x="0" y="60" width="120" height="12" fill="#022c22" />
        </svg>
      );

    case 'osaka-dotonbori':
      return (
        <svg viewBox="0 0 120 72" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="osaka-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#082f49" />
              <stop offset="55%" stopColor="#0369a1" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.65" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" fill="url(#osaka-sky)" />
          {/* Skyline towers */}
          <rect x="12" y="20" width="14" height="36" fill="#0f172a" />
          <rect x="29" y="10" width="16" height="46" fill="#1e293b" />
          <rect x="49" y="16" width="18" height="40" fill="#0c4a6e" />
          <rect x="70" y="12" width="15" height="44" fill="#1e293b" />
          <rect x="89" y="22" width="19" height="34" fill="#0f172a" />
          {/* Neon Dotonbori signage */}
          <rect x="33" y="22" width="8" height="14" fill="#f97316" />
          <rect x="52" y="24" width="12" height="10" fill="#38bdf8" />
          <rect x="73" y="19" width="9" height="12" fill="#facc15" />
          <rect x="92" y="28" width="12" height="7" fill="#ec4899" />
          {/* Canal bridge & water reflections */}
          <rect x="0" y="54" width="120" height="18" fill="#020617" />
          <rect x="0" y="54" width="120" height="3" fill="#38bdf8" opacity="0.85" />
          <rect x="32" y="60" width="14" height="2" fill="#fb923c" opacity="0.7" />
          <rect x="54" y="64" width="16" height="2" fill="#38bdf8" opacity="0.7" />
        </svg>
      );

    case 'shibuya-crossing':
    default:
      return (
        <svg viewBox="0 0 120 72" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="shibuya-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="55%" stopColor="#581c87" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.6" />
            </linearGradient>
          </defs>
          <rect width="120" height="72" fill="url(#shibuya-sky)" />
          {/* Shibuya 109 / QFRONT buildings */}
          <rect x="8" y="14" width="24" height="44" fill="#0f172a" />
          <rect x="36" y="18" width="26" height="40" fill="#1e1b4b" />
          <rect x="66" y="12" width="24" height="46" fill="#0f172a" />
          <rect x="93" y="20" width="20" height="38" fill="#312e81" />
          {/* Giant glowing screens */}
          <rect x="11" y="20" width="18" height="12" fill="#ec4899" opacity="0.9" />
          <rect x="39" y="23" width="20" height="11" fill="#38bdf8" opacity="0.9" />
          <rect x="69" y="18" width="18" height="14" fill="#a855f7" opacity="0.9" />
          <rect x="95" y="26" width="15" height="9" fill="#ef4444" opacity="0.9" />
          {/* Scramble crosswalk stripes */}
          <rect x="0" y="54" width="120" height="18" fill="#090d16" />
          <line x1="12" y1="58" x2="54" y2="70" stroke="#f8fafc" strokeWidth="2.5" strokeDasharray="5 3" />
          <line x1="108" y1="58" x2="66" y2="70" stroke="#f8fafc" strokeWidth="2.5" strokeDasharray="5 3" />
          <line x1="28" y1="62" x2="92" y2="62" stroke="#facc15" strokeWidth="2" strokeDasharray="6 4" />
        </svg>
      );
  }
};
