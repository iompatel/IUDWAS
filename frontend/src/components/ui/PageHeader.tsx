import React from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * One page header for every route.
 * Large title, optional eyebrow, a single sentence of context, actions on the
 * trailing edge. On phones the actions wrap under the title.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  description,
  actions,
  className = '',
}) => (
  <header className={`flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between ${className}`}>
    <div className="min-w-0">
      {eyebrow && (
        <p className="eyebrow mb-2 text-apple-blue">{eyebrow}</p>
      )}
      <h1 className="text-title1 text-[color:var(--label-primary)] sm:text-[2.25rem]">
        {title}
      </h1>
      {description && (
        <p className="mt-2 max-w-2xl text-subhead text-[color:var(--label-secondary)]">
          {description}
        </p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0">
        {actions}
      </div>
    )}
  </header>
);

interface SectionHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  description,
  actions,
  className = '',
}) => (
  <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${className}`}>
    <div className="min-w-0">
      <h2 className="text-title3 text-[color:var(--label-primary)]">{title}</h2>
      {description && (
        <p className="mt-1 text-subhead text-[color:var(--label-secondary)]">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-shrink-0 items-center gap-2">{actions}</div>}
  </div>
);
