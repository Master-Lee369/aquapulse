import React from 'react';

interface WaveDividerProps {
  /** Background color of the section sitting ABOVE the wave */
  topColor: string;
  /** Fill color of the section sitting BELOW the wave */
  bottomColor: string;
  /** Optional subtle crest accent behind the foreground wave */
  crestColor?: string;
  /** Flips the wave horizontally for varied organic rhythm */
  flip?: boolean;
  /** Vertical compactness variant */
  size?: 'sm' | 'md';
}

export const WaveDivider: React.FC<WaveDividerProps> = ({
  topColor,
  bottomColor,
  crestColor = '#C6ECEB',
  flip = false,
  size = 'md',
}) => {
  const heightClass = size === 'sm' ? 'h-[42px] sm:h-[58px]' : 'h-[52px] sm:h-[76px] lg:h-[88px]';

  return (
    <div
      aria-hidden="true"
      className="relative w-full overflow-hidden leading-none select-none -my-[1px]"
      style={{ backgroundColor: topColor }}
    >
      <svg
        viewBox="0 0 1440 100"
        preserveAspectRatio="none"
        className={`block w-full ${heightClass} ${flip ? '-scale-x-100' : ''}`}
      >
        <path
          d="M0,42 C240,92 480,6 760,46 C1040,86 1260,18 1440,52 L1440,100 L0,100 Z"
          fill={crestColor}
          fillOpacity="0.34"
        />
        <path
          d="M0,62 C300,20 560,96 860,56 C1140,20 1300,72 1440,58 L1440,100 L0,100 Z"
          fill={bottomColor}
        />
      </svg>
    </div>
  );
};
