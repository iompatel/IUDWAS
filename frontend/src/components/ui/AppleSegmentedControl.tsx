import React from 'react';

interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface AppleSegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}

export function AppleSegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  className = '',
  size = 'md',
}: AppleSegmentedControlProps<T>) {
  const sizeClasses = size === 'sm' ? 'p-0.5 text-[11px]' : 'p-1 text-[12px]';
  const itemPadding = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-[12px]';

  return (
    <div
      role="tablist"
      className={`inline-flex select-none items-center rounded-[12px] border border-[color:var(--separator)] bg-[color:var(--fill)] p-1 ${sizeClasses} ${className}`}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            role="tab"
            aria-selected={isSelected}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`apple-press relative flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] font-semibold transition-colors ${itemPadding} ${
              isSelected
                ? 'bg-[color:var(--panel)] text-[color:var(--label-primary)] shadow-[0_1px_3px_rgba(0,0,0,0.10)]'
                : 'text-[color:var(--label-secondary)] hover:text-[color:var(--label-primary)]'
            }`}
          >
            {opt.icon && <span className="flex-shrink-0 opacity-80">{opt.icon}</span>}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`num ml-0.5 rounded-full px-1.5 py-px text-[10px] font-semibold ${
                  isSelected
                    ? 'bg-apple-blue/12 text-apple-blue'
                    : 'bg-[color:var(--fill-strong)] text-[color:var(--label-secondary)]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
