import React, { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface AppleInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
  hint?: string;
}

export const AppleInput = forwardRef<HTMLInputElement, AppleInputProps>(({
  label,
  error,
  icon,
  hint,
  type = 'text',
  className = '',
  id,
  ...props
}, ref) => {
  const [showPassword, setShowPassword] = useState(false);
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  const isPasswordField = type === 'password';
  const effectiveType = isPasswordField ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label htmlFor={inputId} className="block text-[12px] font-semibold text-[color:var(--label-secondary)]">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {icon && (
          <div className="pointer-events-none absolute left-3.5 flex items-center text-[color:var(--label-tertiary)]">
            {icon}
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          type={effectiveType}
          className={`min-h-[44px] w-full rounded-xl border border-transparent bg-[color:var(--fill)] px-3.5 py-2.5 text-body text-[color:var(--label-primary)] placeholder:text-[color:var(--label-tertiary)] transition-colors focus:border-apple-blue/40 focus:bg-[color:var(--panel)] focus:outline-none focus:ring-4 focus:ring-apple-blue/15 ${
            icon ? 'pl-10' : ''
          } ${isPasswordField ? 'pr-11' : ''} ${
            error ? 'border-apple-red/50 focus:border-apple-red focus:ring-apple-red/15' : ''
          } ${className}`}
          {...props}
        />
        {isPasswordField && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            className="apple-press absolute right-2.5 flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--label-tertiary)] transition-colors hover:bg-[color:var(--fill)] hover:text-[color:var(--label-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && <p className="text-[11px] font-medium text-[#d70015] dark:text-[#ff6961]">{error}</p>}
      {hint && !error && <p className="text-[11px] text-[color:var(--label-tertiary)]">{hint}</p>}
    </div>
  );
});

AppleInput.displayName = 'AppleInput';
