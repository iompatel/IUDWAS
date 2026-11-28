import React from 'react';

/**
 * iOS 12-blade activity indicator.
 */
export const AppleActivityIndicator: React.FC<{ size?: 'sm' | 'md' | 'lg'; className?: string }> = ({
  size = 'md',
  className = '',
}) => {
  const dimension = {
    sm: 'w-5 h-5',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  }[size];

  const bladeWidth = {
    sm: 'w-[2px] h-[5px]',
    md: 'w-[2.5px] h-[8px]',
    lg: 'w-[3.5px] h-[12px]',
  }[size];

  return (
    <div className={`relative flex items-center justify-center ${dimension} ${className}`} role="status" aria-label="Loading">
      {[...Array(12)].map((_, i) => (
        <div
          key={i}
          className={`absolute rounded-full bg-[color:var(--label-secondary)] ${bladeWidth}`}
          style={{
            transform: `rotate(${i * 30}deg) translateY(-100%)`,
            opacity: 0.15 + (i / 12) * 0.85,
            animation: 'iosSpinnerFade 1s linear infinite',
            animationDelay: `${(i - 12) * (1 / 12)}s`,
          }}
        />
      ))}
    </div>
  );
};

export const LoadingSpinner: React.FC<{ message?: string; size?: 'sm' | 'md' | 'lg' }> = ({
  message = 'Loading...',
  size = 'md',
}) => (
  <div className="flex flex-col items-center justify-center gap-3 p-8 text-[color:var(--label-secondary)] animate-apple-fade-in">
    <AppleActivityIndicator size={size} />
    {message && <p className="text-[12px] font-medium text-[color:var(--label-secondary)]">{message}</p>}
  </div>
);

export const PageLoader: React.FC<{ message?: string; className?: string }> = ({
  message = 'Loading...',
  className = '',
}) => (
  <div className={`fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[color:var(--canvas)] ${className}`}>
    <div className="flex flex-col items-center justify-center gap-3 animate-apple-fade-in">
      <AppleActivityIndicator size="lg" />
      <p className="text-[12px] font-medium text-[color:var(--label-secondary)]">{message}</p>
    </div>
  </div>
);

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}> = ({
  title = 'Nothing here yet',
  description = 'There are no items to display at this time.',
  icon,
  action,
}) => (
  <div className="mx-auto flex max-w-sm flex-col items-center justify-center space-y-3 p-8 text-center animate-apple-fade-in">
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--fill)] text-[color:var(--label-tertiary)]">
      {icon || (
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
        </svg>
      )}
    </div>
    <h4 className="text-headline text-[color:var(--label-primary)]">{title}</h4>
    <p className="text-subhead text-[color:var(--label-secondary)]">{description}</p>
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to complete request', message, onRetry }) => (
  <div className="flex items-center justify-between gap-4 rounded-xl border border-apple-red/20 bg-apple-red/10 p-4 text-[color:var(--label-primary)] animate-apple-fade-in">
    <div>
      <h5 className="text-[13px] font-semibold">{title}</h5>
      <p className="mt-0.5 text-[12px] text-[color:var(--label-secondary)]">{message}</p>
    </div>
    {onRetry && (
      <button
        onClick={onRetry}
        className="apple-press rounded-lg bg-apple-red px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#e0342b]"
      >
        Retry
      </button>
    )}
  </div>
);
