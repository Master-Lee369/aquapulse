import React from 'react';

interface AquaPulseLogoProps {
  inverted?: boolean;
  size?: 'sm' | 'md';
}

export const AquaPulseLogo: React.FC<AquaPulseLogoProps> = ({
  inverted = false,
  size = 'md',
}) => {
  const textColor = inverted ? 'text-on-deep-teal' : 'text-deep-teal';
  const borderColor = inverted ? 'border-on-deep-teal' : 'border-deep-teal';
  const textSize = size === 'sm' ? 'text-lg' : 'text-2xl';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <span className="relative inline-flex items-center justify-center w-8 h-8" aria-hidden="true">
        <span className={`w-4 h-4 rounded-sm border-2 ${borderColor}`} />
        <span className="w-4 h-4 rounded-full bg-vibrant-aqua -ml-1.5" />
      </span>
      <span className={`font-headline font-semibold tracking-wide uppercase ${textSize} ${textColor}`}>
        AquaPulse
      </span>
    </span>
  );
};
