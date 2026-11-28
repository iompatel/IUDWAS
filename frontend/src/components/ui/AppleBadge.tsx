import React from 'react';

interface AppleBadgeProps {
  children: React.ReactNode;
  variant?: 'blue' | 'purple' | 'green' | 'orange' | 'red' | 'teal' | 'gray' | 'indigo' | 'pink';
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

export const AppleBadge: React.FC<AppleBadgeProps> = ({
  children,
  variant = 'blue',
  size = 'sm',
  dot = false,
  className = '',
}) => {
  const variantStyles = {
    blue: 'bg-apple-blue/10 text-[#0066cc] dark:bg-[#0A84FF]/18 dark:text-[#6BB6FF]',
    purple: 'bg-apple-purple/10 text-[#8944ab] dark:bg-apple-purple/18 dark:text-[#D0A0FF]',
    indigo: 'bg-[#5856D6]/10 text-[#4744b8] dark:bg-[#5856D6]/18 dark:text-[#A5A3FF]',
    pink: 'bg-[#FF2D55]/10 text-[#d61b40] dark:bg-[#FF2D55]/18 dark:text-[#FF7A93]',
    green: 'bg-apple-green/10 text-[#248A3D] dark:bg-apple-green/18 dark:text-[#5BE07C]',
    orange: 'bg-apple-orange/10 text-[#a85a00] dark:bg-apple-orange/18 dark:text-[#FFB340]',
    red: 'bg-apple-red/10 text-[#d70015] dark:bg-apple-red/18 dark:text-[#FF6961]',
    teal: 'bg-apple-teal/10 text-[#0f7a8a] dark:bg-apple-teal/18 dark:text-[#6FDCEF]',
    gray: 'bg-[color:var(--fill)] text-[color:var(--label-secondary)]',
  }[variant];

  const dotColors = {
    blue: 'bg-apple-blue',
    purple: 'bg-apple-purple',
    indigo: 'bg-[#5856D6]',
    pink: 'bg-[#FF2D55]',
    green: 'bg-apple-green',
    orange: 'bg-apple-orange',
    red: 'bg-apple-red',
    teal: 'bg-apple-teal',
    gray: 'bg-[#8E8E93]',
  }[variant];

  const sizeStyles = {
    sm: 'px-2 py-0.5 text-[10px] font-semibold',
    md: 'px-2.5 py-1 text-[11px] font-semibold',
  }[size];

  return (
    <span
      className={`inline-flex select-none items-center gap-1.5 rounded-full ${variantStyles} ${sizeStyles} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColors}`} aria-hidden="true" />}
      {children}
    </span>
  );
};
