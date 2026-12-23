import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { registerAuthClearedHandler } from '../lib/api.js';
import { loginRequest, logoutRequest, refreshSessionRequest } from '../lib/authApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    registerAuthClearedHandler(() => {
      if (active) setUser(null);
    });

    (async () => {
      const refreshed = await refreshSessionRequest();
      if (active) {
        setUser(refreshed?.user || null);
        setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await loginRequest(credentials);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await logoutRequest();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      isScorer: user?.role === 'scorer',
      login,
      logout,
    }),
    [user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
