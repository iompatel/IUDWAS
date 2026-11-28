import React, { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';

export interface AppleSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options?: { value: string | number; label: string }[];
  children?: React.ReactNode;
}

export const AppleSelect = forwardRef<HTMLSelectElement, AppleSelectProps>(({
  label,
  error,
  hint,
  options,
  children,
  className = '',
  id,
  ...props
}, ref) => {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label htmlFor={selectId} className="block text-[12px] font-semibold text-[color:var(--label-secondary)]">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          className={`min-h-[44px] w-full cursor-pointer appearance-none rounded-xl border border-transparent bg-[color:var(--fill)] px-3.5 py-2.5 pr-10 text-body text-[color:var(--label-primary)] transition-colors focus:border-apple-blue/40 focus:bg-[color:var(--panel)] focus:outline-none focus:ring-4 focus:ring-apple-blue/15 ${
            error ? 'border-apple-red/50 focus:border-apple-red focus:ring-apple-red/15' : ''
          } ${className}`}
          {...props}
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[color:var(--panel)] text-[color:var(--label-primary)]">
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[color:var(--label-tertiary)]">
          <ChevronDown className="h-4 w-4" />
        </div>
      </div>
      {error && <p className="text-[11px] font-medium text-[#d70015] dark:text-[#ff6961]">{error}</p>}
      {hint && !error && <p className="text-[11px] text-[color:var(--label-tertiary)]">{hint}</p>}
    </div>
  );
});

AppleSelect.displayName = 'AppleSelect';
