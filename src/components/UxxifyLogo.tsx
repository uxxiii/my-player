import React from 'react';

interface UxxifyLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const UxxifyLogo: React.FC<UxxifyLogoProps> = ({ compact = false, size = 'md' }) => {
  const iconDim = size === 'lg' ? 36 : size === 'sm' ? 24 : 30;
  const textClass =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-[19px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="10" fill="#1ED760" />
        <path
          d="M11 10.5V19.5C11 23.366 14.134 26.5 18 26.5C21.866 26.5 25 23.366 25 19.5V10.5"
          stroke="#000000"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <rect x="16.3" y="10" width="3.4" height="9.5" rx="1.7" fill="#000000" />
      </svg>
      {!compact && (
        <span
          className={`font-display font-extrabold tracking-[-0.04em] text-white ${textClass}`}
        >
          Uxxify
        </span>
      )}
    </span>
  );
};
