import React from 'react';
import { NavLink } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { getMobileTabs } from './navigation';
import { useAuth } from '../../context/AuthContext';

interface MobileTabBarProps {
  onOpenMore: () => void;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({ onOpenMore }) => {
  const { user } = useAuth();
  const tabs = getMobileTabs(user?.role);

  return (
    <nav
      className="material-chrome fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label="Primary"
    >
      <div className="grid h-14 grid-cols-5">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                isActive
                  ? 'text-apple-blue'
                  : 'text-[color:var(--label-tertiary)] hover:text-[color:var(--label-primary)]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={isActive ? 'text-apple-blue' : ''}>{tab.icon}</span>
                <span className="max-w-[64px] truncate">{tab.shortLabel || tab.label}</span>
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={onOpenMore}
          className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[color:var(--label-tertiary)] transition-colors hover:text-[color:var(--label-primary)]"
          aria-label="Open all navigation"
        >
          <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.9} />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
};
