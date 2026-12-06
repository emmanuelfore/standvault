import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../lib/api';
import { supabase } from '../lib/supabase';

interface User {
  id: string;
  email: string;
  role: string;
  buyerId?: string | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const getStoredUser = (): User | null => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? normalizeUser(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

// Backend login returns { id, buyerId } while GET /auth/me returns
// { userId, buyerId }. Normalize both shapes so callers can rely on `id`.
const normalizeUser = (raw: any): User | null => {
  if (!raw) return null;
  return {
    id: raw.id ?? raw.userId ?? '',
    email: raw.email ?? '',
    role: raw.role ?? '',
    buyerId: raw.buyerId ?? raw.buyer_id ?? null,
  };
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let latestRequestId = 0;

    const syncUser = async (accessToken: string | null) => {
      const requestId = ++latestRequestId;

      if (!accessToken) {
        if (!mounted || requestId !== latestRequestId) return;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
        setLoading(false);
        return;
      }

      localStorage.setItem('token', accessToken);
      try {
        const response = await api.get('/auth/me', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
        if (!mounted || requestId !== latestRequestId) return;
        const normalized = normalizeUser(response.data.user);
        localStorage.setItem('user', JSON.stringify(normalized));
        setUser(normalized);
      } catch {
        if (!mounted || requestId !== latestRequestId) return;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
        await supabase.auth.signOut().catch(() => undefined);
      } finally {
        if (mounted && requestId === latestRequestId) {
          setLoading(false);
        }
      }
    };

    const syncSession = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        await syncUser(data.session?.access_token ?? null);
      } catch {
        if (!mounted) return;
        await syncUser(null);
      }
    };

    void syncSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted || event === 'INITIAL_SESSION') return;
      void syncUser(session?.access_token ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const response = await api.post('/auth/login', { identifier: email, password, audience: 'buyer' });
    const { token, refreshToken, user: rawUser } = response.data;
    const user = normalizeUser(rawUser);
    if (!user?.id) {
      throw new Error('Login returned an unexpected user shape.');
    }

    if (user.role !== 'BUYER') {
      throw new Error('Use Admin sign-in for your developer account.');
    }

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: token,
      refresh_token: refreshToken,
    });
    if (sessionError) {
      throw sessionError;
    }

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
    return user;
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut().catch(() => undefined);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
