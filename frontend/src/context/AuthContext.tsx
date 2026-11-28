/**
 * ============================================================================
 * MODULE: Authentication State Context & Session Provider (AuthContext.tsx)
 * ============================================================================
 * 
 * ROLE & PURPOSE:
 * Central React Context managing authenticated HttpOnly-cookie sessions,
 * role boolean flags (isAdmin, isDeptAdmin, isFaculty, isStudent), login/registration
 * state transitions, and live profile updates.
 * 
 * WHAT THIS MODULE DOES:
 * 1. Persists only non-sensitive profile metadata in browser `localStorage`.
 * 2. On app load, validates existing session via `api.auth.me()` and hydrates state.
 * 3. Exposes helper methods:
 *    - `login()`: Authenticates credentials and stores tokens.
 *    - `register()`: Registers account and initializes session.
 *    - `logout()`: Clears local state and server-side refresh tokens.
 *    - `refreshProfile()`: Re-fetches latest profile data from server.
 *    - `updateCurrentUser()`: Updates avatar, name, and profile details reactively.
 *    - `hasRole()`: Checks if current user matches any target role.
 * 4. Provides boolean role helpers: `isAdmin`, `isDeptAdmin`, `isFaculty`, `isStudent`.
 * ============================================================================
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { api, SESSION_EXPIRED_EVENT } from '../services/api';

/** Pages that never require a session probe when no user is cached. */
const PUBLIC_AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  register: (data: { email: string; password: string; full_name: string; role?: string; department_id?: string; employee_id?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateCurrentUser: (updatedUser: User) => void;
  hasRole: (...roles: UserRole[]) => boolean;
  isAdmin: boolean;
  isDeptAdmin: boolean;
  isFaculty: boolean;
  isStudent: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('iudwas_user');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      // A corrupt/legacy cache value must never crash the whole app.
      return parsed && typeof parsed === 'object' ? (parsed as User) : null;
    } catch {
      localStorage.removeItem('iudwas_user');
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => user ? 'cookie-session' : null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshProfile = async () => {
    try {
      const res = await api.auth.me();
      setUser(res.data.user);
      setToken('cookie-session');
      localStorage.setItem('iudwas_user', JSON.stringify(res.data.user));
    } catch (err: any) {
      const isAuthFailure =
        err?.name === 'ApiError' &&
        (err?.code === 'SESSION_EXPIRED' || err?.statusCode === 401);
      if (isAuthFailure) {
        // The API client has already revoked the expired session below this
        // point — mirror it locally so UI state matches storage.
        setUser(null);
        setToken(null);
        localStorage.removeItem('iudwas_user');
      }
      // Non-auth failures (network/server down) intentionally keep the cached
      // session so a temporary backend restart does not dump the user out.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // On public auth pages with no cached user there is no session to verify.
    // Probing anyway guarantees a 401 → refresh attempt and wastes the
    // refresh rate-limit budget every time the login page is opened.
    const hasCachedUser = Boolean(localStorage.getItem('iudwas_user'));
    if (!hasCachedUser && PUBLIC_AUTH_PATHS.includes(window.location.pathname)) {
      setLoading(false);
      return;
    }
    refreshProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The API client broadcasts this when the server confirms the session is
  // dead. Clear local state so ProtectedRoute performs a client-side redirect
  // to /login — no hard page reload, no loop.
  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setToken(null);
      setLoading(false);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  const login = async (credentials: { email: string; password: string }) => {
    const res = await api.auth.login(credentials);
    const { user: authUser } = res.data;
    localStorage.setItem('iudwas_user', JSON.stringify(authUser));
    setToken('cookie-session');
    setUser(authUser);
  };

  const register = async (data: any) => {
    const res = await api.auth.register(data);
    const { user: authUser } = res.data;
    localStorage.setItem('iudwas_user', JSON.stringify(authUser));
    setToken('cookie-session');
    setUser(authUser);
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } catch {
      // Ignore logout api error
    } finally {
      localStorage.removeItem('iudwas_user');
      setToken(null);
      setUser(null);
    }
  };

  const updateCurrentUser = (updatedUser: User) => {
    setUser(updatedUser);
    localStorage.setItem('iudwas_user', JSON.stringify(updatedUser));
  };

  const hasRole = (...roles: UserRole[]): boolean => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  const isAdmin = user?.role === 'SUPER_ADMIN';
  const isDeptAdmin = user?.role === 'DEPT_ADMIN';
  const isFaculty = user?.role === 'FACULTY';
  const isStudent = user?.role === 'STUDENT';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        refreshProfile,
        updateCurrentUser,
        hasRole,
        isAdmin,
        isDeptAdmin,
        isFaculty,
        isStudent,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
