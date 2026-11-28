import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getNavigation } from './navigation';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const roleLabel = (role?: string) => (role || 'STUDENT').replace(/_/g, ' ');

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const groups = getNavigation(user?.role);

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <button
          type="button"
          onClick={() => {
            navigate('/dashboard');
            onClose?.();
          }}
          className="apple-press flex items-center gap-3 rounded-xl text-left"
          aria-label="IUDWAS home"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[color:var(--label-primary)] text-[12px] font-bold tracking-[-0.03em] text-[color:var(--canvas)]">
            IU
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--label-primary)]">
              IUDWAS
            </span>
            <span className="block text-[11px] leading-tight text-[color:var(--label-tertiary)]">
              University documents
            </span>
          </span>
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="apple-press flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--fill)] text-[color:var(--label-secondary)] md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="px-3 pb-5">
        <div className="rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] px-3 py-2.5">
          <p className="eyebrow text-[color:var(--label-tertiary)]">{roleLabel(user?.role)}</p>
          <p className="mt-1 truncate text-[12px] font-semibold text-[color:var(--label-primary)]">
            {user?.department_name || 'University-wide scope'}
          </p>
        </div>
      </div>

      <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-5" aria-label="Primary navigation">
        {groups.map((group) => (
          <section key={group.label}>
            <h2 className="eyebrow px-2.5 pb-2 text-[color:var(--label-tertiary)]">{group.label}</h2>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onClose}
                  className="sidebar-link"
                >
                  <span className="flex-shrink-0 opacity-90">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </section>
        ))}
      </nav>

      <div className="border-t border-[color:var(--separator)] p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-apple-blue/10 text-[12px] font-semibold text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span>{user?.full_name?.charAt(0).toUpperCase() || 'U'}</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-[color:var(--label-primary)]">{user?.full_name}</p>
            <p className="truncate text-[11px] text-[color:var(--label-tertiary)]">{user?.email}</p>
          </div>
        </div>
        <div className="mt-1 flex items-center gap-1.5 px-2 text-[10px] text-[color:var(--label-tertiary)]">
          <ShieldCheck className="h-3.5 w-3.5 text-apple-green" aria-hidden="true" />
          <span>Department-scoped access</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        id="app-sidebar"
        className="material-chrome fixed inset-y-0 left-0 z-30 hidden w-[268px] border-r md:block"
      >
        {content}
      </aside>
      {isOpen && <MobileDrawer onClose={onClose} content={content} />}
    </>
  );
};

const MobileDrawer: React.FC<{ onClose?: () => void; content: React.ReactNode }> = ({ onClose, content }) => {
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  React.useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
      <div className="fixed inset-0 bg-black/35 backdrop-blur-md dark:bg-black/60" onClick={onClose} aria-hidden="true" />
      <aside className="material-panel relative z-50 h-full w-[286px] max-w-[86vw] overflow-y-auto animate-apple-modal outline-none">
        {content}
      </aside>
    </div>
  );
};
