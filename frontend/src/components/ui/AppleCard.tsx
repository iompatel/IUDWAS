import React from 'react';

interface AppleCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  hoverable?: boolean;
  glass?: boolean;
  inset?: boolean;
}

/**
 * Grouped content surface.
 * Default is an opaque grouped card (legible over any canvas); pass `glass`
 * only for floating chrome such as sheets and popovers.
 */
export const AppleCard: React.FC<AppleCardProps> = ({
  children,
  className = '',
  hoverable = false,
  glass = false,
  inset = false,
  onClick,
  ...props
}) => {
  const surfaceClasses = glass
    ? 'material-panel'
    : 'surface-card';

  const hoverClasses = hoverable
    ? 'apple-hover-lift cursor-pointer hover:border-apple-blue/20'
    : '';

  const insetClasses = inset ? 'rounded-[26px] p-6 sm:p-8' : 'rounded-[22px] p-5 sm:p-6';

  const interactive = typeof onClick === 'function';

  return (
    <div
      className={`relative overflow-hidden ${surfaceClasses} ${insetClasses} ${hoverClasses} ${className}`}
      onClick={onClick}
      role={interactive && !props['role'] ? 'button' : props['role']}
      tabIndex={interactive && props['tabIndex'] === undefined ? 0 : props['tabIndex']}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          (onClick as (ev: unknown) => void)(e);
        }
        props.onKeyDown?.(e);
      }}
    >
      {children}
    </div>
  );
};
