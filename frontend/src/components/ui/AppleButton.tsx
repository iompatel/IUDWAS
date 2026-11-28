import React from 'react';

/**
 * Single button primitive for the whole product.
 * Apple HIG: 44px default target, immediate press feedback, quiet borders,
 * and a tinted fill instead of a gradient.
 */
interface AppleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'tinted' | 'secondary' | 'destructive' | 'destructive-tinted' | 'ghost' | 'glass';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

export const AppleButton: React.FC<AppleButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses =
    'inline-flex items-center justify-center font-semibold rounded-xl apple-press focus:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--canvas)] disabled:opacity-45 disabled:pointer-events-none disabled:cursor-not-allowed select-none';

  const sizeClasses = {
    sm: 'px-3.5 py-1.5 text-[13px] gap-1.5 min-h-[34px]',
    md: 'px-4 py-2 text-[13px] gap-2 min-h-[40px]',
    lg: 'px-5 py-2.5 text-body gap-2 min-h-[46px]',
  }[size];

  const variantClasses = {
    primary:
      'bg-apple-blue text-white shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-[#0071e3] active:bg-[#0062cc]',
    tinted:
      'bg-apple-blue/10 text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF] hover:bg-apple-blue/15 dark:hover:bg-[#0A84FF]/30',
    secondary:
      'bg-[color:var(--fill)] text-[color:var(--label-primary)] border border-[color:var(--separator)] hover:bg-[color:var(--fill-strong)]',
    destructive:
      'bg-apple-red text-white shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#e0342b] active:bg-[#c92a22]',
    'destructive-tinted':
      'bg-apple-red/10 text-[#d70015] dark:bg-[#FF453A]/16 dark:text-[#FF6961] hover:bg-apple-red/15 dark:hover:bg-[#FF453A]/24',
    ghost:
      'text-[color:var(--label-secondary)] hover:bg-[color:var(--fill)] hover:text-[color:var(--label-primary)]',
    glass:
      'material-thin text-[color:var(--label-primary)] hover:bg-[color:var(--fill-strong)]',
  }[variant];

  return (
    <button
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin opacity-80" aria-hidden="true" />
          {children && <span className="opacity-80">{children}</span>}
        </span>
      ) : (
        <>
          {icon && <span className="flex-shrink-0 flex items-center justify-center">{icon}</span>}
          {children}
        </>
      )}
    </button>
  );
};
