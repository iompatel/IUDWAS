import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../services/api';
import { Bell, Sun, Moon, Search, LogOut, User as UserIcon, Shield, Menu, Camera } from 'lucide-react';
import { useLiveConnection, useLiveEvents } from '../../context/LiveUpdatesContext';
import { AppleBadge } from '../ui/AppleBadge';
import { ProfileModal } from '../ui/ProfileModal';

interface NavbarProps {
  onOpenCommand: () => void;
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenCommand, onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected } = useLiveConnection();
  const [unreadCount, setUnreadCount] = useState(0);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const navigate = useNavigate();

  const fetchUnread = async () => {
    try {
      if (user) {
        const res = await api.notifications.unreadCount();
        setUnreadCount(res.data.unread_count || 0);
      }
    } catch {
      // Unread count is non-critical; the feed still loads normally.
    }
  };

  useLiveEvents(['notification:changed'], () => {
    void fetchUnread();
  }, 250);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    if (!showProfileMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowProfileMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showProfileMenu]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const roleVariant = {
    SUPER_ADMIN: 'red',
    DEPT_ADMIN: 'purple',
    FACULTY: 'blue',
    STUDENT: 'teal',
  }[user?.role || 'STUDENT'] as 'red' | 'purple' | 'blue' | 'teal';

  return (
    <>
      <header className="material-chrome sticky top-0 z-30 flex h-16 w-full items-center gap-2 border-b px-4 sm:px-6">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="apple-press flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-secondary)] hover:bg-[color:var(--fill)] md:hidden"
          aria-label="Open navigation menu"
          aria-controls="app-sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="apple-press flex items-center gap-2 md:hidden"
          aria-label="IUDWAS home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[color:var(--label-primary)] text-[11px] font-bold text-[color:var(--canvas)]">
            IU
          </span>
        </button>

        <div className="hidden min-w-0 flex-1 items-center md:flex">
          <p className="truncate text-[12px] font-medium text-[color:var(--label-tertiary)]">
            {user?.department_name || 'University workspace'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCommand}
          className="apple-press hidden w-[280px] items-center gap-2.5 rounded-lg border border-[color:var(--separator)] bg-[color:var(--fill)] px-3 py-2 text-[12px] text-[color:var(--label-tertiary)] transition-colors hover:bg-[color:var(--fill-strong)] md:flex"
          aria-label="Open search"
        >
          <Search className="h-4 w-4" />
          <span className="flex-1 text-left">Search or jump to…</span>
          <kbd className="rounded border border-[color:var(--separator)] bg-[color:var(--panel)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--label-tertiary)]">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onOpenCommand}
            className="apple-press flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-secondary)] hover:bg-[color:var(--fill)] md:hidden"
            aria-label="Search"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          <span
            className={`mx-1 hidden h-2 w-2 rounded-full sm:block ${connected ? 'bg-apple-green' : 'bg-[color:var(--label-quaternary)]'}`}
            title={connected ? 'Live updates connected' : 'Live updates offline'}
            aria-label={connected ? 'Live updates connected' : 'Live updates offline'}
          />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance'}
            className="apple-press flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-secondary)] hover:bg-[color:var(--fill)]"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => navigate('/notifications')}
            aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
            className="apple-press relative flex h-9 w-9 items-center justify-center rounded-lg text-[color:var(--label-secondary)] hover:bg-[color:var(--fill)]"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="num absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-apple-red px-1 text-[9px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <div className="mx-1 h-5 w-px bg-[color:var(--separator)]" aria-hidden="true" />

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              aria-haspopup="menu"
              aria-expanded={showProfileMenu}
              aria-label="Open account menu"
              className="apple-press flex items-center gap-2 rounded-lg p-1 hover:bg-[color:var(--fill)]"
            >
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-apple-blue/10 text-[11px] font-semibold text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span>{user?.full_name ? user.full_name.charAt(0).toUpperCase() : 'U'}</span>
                )}
              </span>
              <span className="hidden text-left lg:block">
                <span className="block max-w-[130px] truncate text-[12px] font-semibold leading-tight text-[color:var(--label-primary)]">
                  {user?.full_name}
                </span>
                <span className="mt-0.5 block text-[10px] leading-tight text-[color:var(--label-tertiary)]">
                  {user?.role.replace(/_/g, ' ')}
                </span>
              </span>
            </button>

            {showProfileMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowProfileMenu(false)} aria-hidden="true" />
                <div
                  className="material-panel absolute right-0 z-50 mt-2 w-[272px] rounded-2xl p-1.5 animate-apple-spring"
                  role="menu"
                >
                  <div className="flex items-center gap-3 rounded-xl px-3 py-3">
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-apple-blue/10 text-[13px] font-semibold text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
                      {user?.avatar_url ? (
                        <img src={user.avatar_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span>{user?.full_name?.charAt(0).toUpperCase() || 'U'}</span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[color:var(--label-primary)]">{user?.full_name}</p>
                      <p className="truncate text-[11px] text-[color:var(--label-tertiary)]">{user?.email}</p>
                      <AppleBadge variant={roleVariant} size="sm" className="mt-1">
                        {user?.role.replace(/_/g, ' ')}
                      </AppleBadge>
                    </div>
                  </div>

                  <div className="mx-2 h-px bg-[color:var(--separator)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileModalOpen(true);
                      setShowProfileMenu(false);
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[color:var(--label-secondary)] transition-colors hover:bg-[color:var(--fill)] hover:text-[color:var(--label-primary)]"
                  >
                    <Camera className="h-4 w-4 text-apple-blue" />
                    Profile photo & account
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      navigate('/dashboard');
                      setShowProfileMenu(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[color:var(--label-secondary)] transition-colors hover:bg-[color:var(--fill)] hover:text-[color:var(--label-primary)]"
                  >
                    <UserIcon className="h-4 w-4" />
                    My dashboard
                  </button>

                  {user?.role === 'SUPER_ADMIN' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        navigate('/admin/dashboard');
                        setShowProfileMenu(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[color:var(--label-secondary)] transition-colors hover:bg-[color:var(--fill)] hover:text-[color:var(--label-primary)]"
                    >
                      <Shield className="h-4 w-4 text-apple-red" />
                      Administration
                    </button>
                  )}

                  <div className="mx-2 my-1 h-px bg-[color:var(--separator)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#d70015] transition-colors hover:bg-apple-red/10 dark:text-[#ff6961]"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <ProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
    </>
  );
};
