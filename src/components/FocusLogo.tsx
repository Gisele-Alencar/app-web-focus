import React from 'react';

interface FocusSymbolProps {
  className?: string;
  color?: string;
}

/**
 * Focus Tech 4-blade swirling aperture emblem.
 */
export function FocusSymbolSvg({ className = 'w-6 h-6', color = '#FF5A1F' }: FocusSymbolProps) {
  const bladePath =
    'M 26.5 3.5 A 29 29 0 0 1 59.3 22.1 Q 49.5 16.2 40.0 23.1 A 12 12 0 0 0 25.3 22.1 Q 21.0 13.0 26.5 3.5 Z';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d={bladePath} fill={color} />
      <path d={bladePath} fill={color} transform="rotate(90 32 32)" />
      <path d={bladePath} fill={color} transform="rotate(180 32 32)" />
      <path d={bladePath} fill={color} transform="rotate(270 32 32)" />
    </svg>
  );
}

interface FocusLogoProps {
  compact?: boolean;
  subtitle?: string;
  variant?: 'default' | 'inverted';
  symbolImageSrc?: string;
}

/**
 * Focus Comunidade brand lockup using the Focus swirling emblem.
 */
export function FocusLogo({
  compact = false,
  subtitle,
  variant = 'default',
  symbolImageSrc,
}: FocusLogoProps) {
  const isInverted = variant === 'inverted';

  return (
    <div className="inline-flex items-center gap-3 shrink-0 select-none">
      <div
        className={`relative w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
          isInverted
            ? 'bg-white/15 border border-white/25'
            : 'bg-[#141418] border border-[#2A2A32]'
        }`}
      >
        {symbolImageSrc ? (
          <img
            src={symbolImageSrc}
            alt="Focus Comunidade"
            className="w-6 h-6 object-contain"
          />
        ) : (
          <FocusSymbolSvg
            className="w-6 h-6"
            color={isInverted ? '#FFFFFF' : '#FF5A1F'}
          />
        )}
      </div>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap">
            Focus{' '}
            <span className={isInverted ? 'text-white/95 font-semibold' : 'text-[#FF5A1F] font-semibold'}>
              Comunidade
            </span>
          </span>
          {subtitle && (
            <span
              className={`text-[11px] mt-0.5 whitespace-nowrap ${
                isInverted ? 'text-white/80' : 'text-[#A1A1AA]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
