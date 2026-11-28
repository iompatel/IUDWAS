import React from 'react';

/**
 * Keyboard-accessible grouped list row.
 * Shared press feedback, focus ring, and hover treatment for every feed.
 */
interface AppleListRowProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
}

export const AppleListRow: React.FC<AppleListRowProps> = ({
  children,
  className = '',
  type = 'button',
  ...props
}) => (
  <button
    type={type}
    className={`w-full rounded-xl px-3 py-3 text-left transition-colors hover:bg-[color:var(--fill)] active:bg-[color:var(--fill-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/40 disabled:pointer-events-none disabled:opacity-50 ${className}`}
    {...props}
  >
    {children}
  </button>
);
