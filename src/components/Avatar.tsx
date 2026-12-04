import React, { useState } from 'react';
import { getDrawnAvatarSpec } from '../domain/avatar';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  speaking?: boolean;
  status?: 'online' | 'idle' | 'dnd' | 'offline';
  color?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
};

const STATUS_COLORS: Record<NonNullable<AvatarProps['status']>, string> = {
  online: 'bg-emerald-500',
  idle: 'bg-amber-500',
  dnd: 'bg-rose-500',
  offline: 'bg-slate-500',
};

const DrawnDoodleSvg: React.FC<{ seed: string }> = ({ seed }) => {
  const spec = getDrawnAvatarSpec(seed);

  return (
    <svg
      viewBox="0 0 64 64"
      className="w-full h-full"
      role="img"
      aria-label={`Drawn avatar for ${seed}`}
    >
      <rect width="64" height="64" fill={spec.bg} />

      {/* Subtle hand-drawn backdrop ring */}
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        stroke={spec.accent}
        strokeWidth="1.5"
        strokeDasharray="4 4"
        opacity="0.45"
      />

      {/* Drawn accessory behind/top of head */}
      {spec.accessory === 'antenna' && (
        <g stroke={spec.stroke} strokeWidth="2.4" strokeLinecap="round">
          <path d="M32 16 Q35 9 32 6" fill="none" />
          <circle cx="32" cy="5.5" r="2.2" fill={spec.accent} />
        </g>
      )}

      {spec.accessory === 'headphones' && (
        <g stroke={spec.accent} strokeWidth="2.6" fill="none" strokeLinecap="round">
          <path d="M13 33 C13 18 51 18 51 33" />
          <rect x="9" y="29" width="5" height="11" rx="2.5" fill={spec.stroke} />
          <rect x="50" y="29" width="5" height="11" rx="2.5" fill={spec.stroke} />
        </g>
      )}

      {/* Drawn head outline */}
      {spec.headShape === 'round' && (
        <circle
          cx="32"
          cy="34"
          r="16"
          fill="#0E1116"
          stroke={spec.stroke}
          strokeWidth="2.5"
        />
      )}
      {spec.headShape === 'squircle' && (
        <rect
          x="16"
          y="18"
          width="32"
          height="32"
          rx="11"
          fill="#0E1116"
          stroke={spec.stroke}
          strokeWidth="2.5"
        />
      )}
      {spec.headShape === 'cat' && (
        <path
          d="M17 24 L18 14 L26 20 Q32 18 38 20 L46 14 L47 24 C50 30 49 48 32 49 C15 48 14 30 17 24 Z"
          fill="#0E1116"
          stroke={spec.stroke}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {spec.headShape === 'bot' && (
        <rect
          x="15"
          y="19"
          width="34"
          height="30"
          rx="7"
          fill="#0E1116"
          stroke={spec.stroke}
          strokeWidth="2.5"
        />
      )}

      {/* Eyes or Visor */}
      {spec.accessory === 'visor' ? (
        <rect
          x="20"
          y="27"
          width="24"
          height="8"
          rx="4"
          fill={spec.accent}
          fillOpacity="0.3"
          stroke={spec.stroke}
          strokeWidth="2"
        />
      ) : (
        <g fill={spec.stroke}>
          <circle cx="25.5" cy="31.5" r="2.3" />
          <circle cx="38.5" cy="31.5" r="2.3" />
        </g>
      )}

      {/* Drawn mouth */}
      {spec.mouthShape === 'smile' && (
        <path
          d="M25 39 Q32 45 39 39"
          fill="none"
          stroke={spec.stroke}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      )}
      {spec.mouthShape === 'grin' && (
        <path
          d="M24 38 Q32 46 40 38 Z"
          fill={spec.accent}
          fillOpacity="0.35"
          stroke={spec.stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {spec.mouthShape === 'wave' && (
        <path
          d="M24 40 Q28 37 32 40 Q36 43 40 40"
          fill="none"
          stroke={spec.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
      {spec.mouthShape === 'cat' && (
        <path
          d="M25 39 Q28.5 42.5 32 39 Q35.5 42.5 39 39"
          fill="none"
          stroke={spec.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = 'md',
  speaking = false,
  status,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(src && !imgError);

  return (
    <div className={`relative inline-flex shrink-0 select-none ${className}`}>
      <div
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden flex items-center justify-center bg-[#161A22] transition-shadow duration-150 ${
          speaking ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-[#12151B]' : ''
        }`}
      >
        {showImage ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <DrawnDoodleSvg seed={name || 'Peer'} />
        )}
      </div>

      {status && (
        <span
          aria-label={`Status: ${status}`}
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#12151B] ${STATUS_COLORS[status]}`}
        />
      )}
    </div>
  );
};
