import React from 'react';
import { AppleCard } from './AppleCard';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: {
    value: string;
    positive?: boolean;
  };
  color?: 'blue' | 'purple' | 'green' | 'orange' | 'red' | 'teal' | 'indigo';
  onClick?: () => void;
}

const tint: Record<NonNullable<MetricCardProps['color']>, string> = {
  blue: 'bg-apple-blue/10 text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]',
  purple: 'bg-apple-purple/10 text-apple-purple dark:bg-apple-purple/20 dark:text-[#D0A0FF]',
  indigo: 'bg-[#5856D6]/10 text-[#5856D6] dark:bg-[#5856D6]/20 dark:text-[#A5A3FF]',
  green: 'bg-apple-green/10 text-[#248A3D] dark:bg-apple-green/20 dark:text-[#5BE07C]',
  orange: 'bg-apple-orange/10 text-[#B25E00] dark:bg-apple-orange/20 dark:text-[#FFB340]',
  red: 'bg-apple-red/10 text-[#D70015] dark:bg-apple-red/20 dark:text-[#FF6961]',
  teal: 'bg-apple-teal/10 text-[#0F7A8A] dark:bg-apple-teal/20 dark:text-[#6FDCEF]',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  color = 'blue',
  onClick,
}) => (
  <AppleCard
    hoverable={Boolean(onClick)}
    onClick={onClick}
    className={`p-5 ${onClick ? 'cursor-pointer' : ''}`}
  >
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold tracking-[-0.005em] text-[color:var(--label-secondary)]">
          {title}
        </p>
        <p className="num mt-2 text-[32px] font-bold leading-none tracking-[-0.045em] text-[color:var(--label-primary)]">
          {value}
        </p>
      </div>
      <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${tint[color]}`} aria-hidden="true">
        {icon}
      </span>
    </div>

    {(subtitle || trend) && (
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[color:var(--separator)] pt-3">
        {subtitle && (
          <span className="truncate text-[11px] font-medium text-[color:var(--label-tertiary)]">{subtitle}</span>
        )}
        {trend && (
          <span
            className={`num ml-auto whitespace-nowrap text-[11px] font-semibold ${
              trend.positive ? 'text-[#248A3D] dark:text-[#5BE07C]' : 'text-[#B25E00] dark:text-[#FFB340]'
            }`}
          >
            {trend.value}
          </span>
        )}
      </div>
    )}
  </AppleCard>
);
