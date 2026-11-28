import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { MobileTabBar } from './MobileTabBar';
import { CommandPalette } from '../ui/CommandPalette';
import { ToastContainer } from '../ui/ToastContainer';
import { PageTransition } from '../ui/PageTransition';

import { LiveUpdatesProvider } from '../../context/LiveUpdatesContext';

export const AppLayout: React.FC = () => {
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handler = () => setIsCommandOpen(true);
    window.addEventListener('iudwas:open-command', handler);
    return () => window.removeEventListener('iudwas:open-command', handler);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    setIsMobileSidebarOpen(false);
  }, [location.pathname]);

  return (
    <div className="app-canvas min-h-screen text-[color:var(--label-primary)]">
      <LiveUpdatesProvider>
        <Sidebar isOpen={isMobileSidebarOpen} onClose={() => setIsMobileSidebarOpen(false)} />

        <div className="min-w-0 md:pl-[268px]">
          <Navbar
            onOpenCommand={() => setIsCommandOpen(true)}
            onToggleSidebar={() => setIsMobileSidebarOpen(true)}
          />

          <main className="mx-auto w-full max-w-content px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
            <PageTransition>
              <Outlet />
            </PageTransition>
          </main>
        </div>

        <MobileTabBar onOpenMore={() => setIsMobileSidebarOpen(true)} />

        <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
        <ToastContainer />
      </LiveUpdatesProvider>
    </div>
  );
};
