import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * ============================================================================
 * COMPONENT: PageTransition — Smooth route transitions
 * ============================================================================
 * Wraps page content so navigating between routes triggers a soft Apple-style
 * fade + scale entrance instead of an instant swap. Uses the route `key` from
 * React Router so each location gets its own mounted element.
 *
 * Keep usage minimal: wrap the <Outlet /> in AppLayout or individual page roots.
 */

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export const PageTransition: React.FC<PageTransitionProps> = ({
  children,
  className = '',
}) => {
  const location = useLocation();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, [location.pathname]);

  if (!mounted) return null;

  return (
    <div
      key={location.pathname + location.search}
      className={`animate-apple-fade-in ${className}`}
    >
      {children}
    </div>
  );
};
