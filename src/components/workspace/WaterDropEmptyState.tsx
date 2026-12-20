import React from 'react';

interface WaterDropEmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export const WaterDropEmptyState: React.FC<WaterDropEmptyStateProps> = ({
  title,
  description,
  action,
  compact = false,
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-8 px-4 gap-2.5' : 'py-12 px-6 gap-3.5'
      }`}
    >
      <div
        aria-hidden="true"
        className={`relative flex items-center justify-center rounded-full bg-light-aqua/45 ${
          compact ? 'w-11 h-11' : 'w-14 h-14'
        }`}
      >
        <svg
          viewBox="0 0 40 40"
          className={compact ? 'w-6 h-6' : 'w-8 h-8'}
          fill="none"
        >
          <path
            d="M20 5C20 5 9 17.6 9 25.2C9 31.16 13.92 36 20 36C26.08 36 31 31.16 31 25.2C31 17.6 20 5 20 5Z"
            fill="#16ABA9"
            fillOpacity="0.22"
            stroke="#005453"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M15.2 25.6C15.2 28.4 17.3 30.8 20.1 31"
            stroke="#005453"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <ellipse cx="20" cy="36.8" rx="9" ry="1.6" fill="#C6ECEB" fillOpacity="0.7" />
        </svg>
      </div>

      <div className="space-y-1 max-w-sm">
        <p className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-deep-teal`}>
          {title}
        </p>
        {description && (
          <p className="text-xs text-muted leading-relaxed">{description}</p>
        )}
      </div>

      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};
