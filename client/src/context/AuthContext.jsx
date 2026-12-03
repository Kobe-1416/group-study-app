import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const data = await api.get('/api/auth/me');
      setUser(data?.user ?? data ?? null);
    } catch (err) {
      if (err.status === 401) setUser(null);
      else throw err;
    }
  }

  useEffect(() => {
    (async () => {
      try { await refresh(); } finally { setLoading(false); }
    })();
  }, []);

  async function login(email, password) {
    await api.post('/api/auth/login', { email, password });
    await refresh();
  }

  async function register(displayName, email, password) {
    await api.post('/api/auth/register', { displayName, email, password });
    await login(email, password);
  }

  async function logout() {
    try { await api.post('/api/auth/logout'); } catch { /* ignore */ }
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}