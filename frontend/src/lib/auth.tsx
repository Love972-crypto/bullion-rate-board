import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, AUTH_EXPIRED_EVENT, AUTH_TOKEN_KEY } from './api';
import type { User } from '../types';

type AuthContextValue = {
  token: string | null;
  user: User | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const clearSession = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener(AUTH_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  useEffect(() => {
    let mounted = true;
    if (!token) {
      setUser(null);
      setReady(true);
      return;
    }
    setReady(false);
    api
      .me(token)
      .then((me) => {
        if (!mounted) return;
        if (me.role !== 'admin') {
          clearSession();
          return;
        }
        setUser(me);
      })
      .catch(() => {
        if (mounted) clearSession();
      })
      .finally(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, [clearSession, token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      ready,
      setUser,
      login: async (username, password) => {
        const response = await api.login(username, password);
        if (response.user.role !== 'admin') throw new Error('Admin access required');
        const user = { ...response.user, must_change_password: response.must_change_password };
        localStorage.setItem(AUTH_TOKEN_KEY, response.access_token);
        setToken(response.access_token);
        setUser(user);
      },
      logout: async () => {
        if (token) await api.logout(token).catch(() => undefined);
        clearSession();
      },
    }),
    [clearSession, ready, token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
