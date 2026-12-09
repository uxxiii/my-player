import React from 'react';

interface EqualizerProps {
  className?: string;
}

export const Equalizer: React.FC<EqualizerProps> = ({ className = '' }) => (
  <span
    aria-label="Playing"
    className={`inline-flex h-3.5 items-end gap-[2px] ${className}`}
  >
    <span className="eq-bar h-full w-[2.5px] rounded-full bg-accent-sage" />
    <span className="eq-bar eq-bar-2 h-full w-[2.5px] rounded-full bg-accent-sage" />
    <span className="eq-bar eq-bar-3 h-full w-[2.5px] rounded-full bg-accent-sage" />
  </span>
);
