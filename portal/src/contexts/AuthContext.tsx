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

    const syncSession = async () => {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;

      if (!mounted) return;

      if (!accessToken) {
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
            Authorization: `Bearer ${accessToken}`
          }
        });
        const normalized = normalizeUser(response.data.user);
        localStorage.setItem('user', JSON.stringify(normalized));
        setUser(normalized);
      } catch (err) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    syncSession();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.access_token) {
        localStorage.setItem('token', session.access_token);
        api.get('/auth/me', {
          headers: { Authorization: `Bearer ${session.access_token}` }
        }).then((response) => {
          const normalized = normalizeUser(response.data.user);
          localStorage.setItem('user', JSON.stringify(normalized));
          setUser(normalized);
        }).catch(() => {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setUser(null);
        });
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const response = await api.post('/auth/login', { identifier: email, password });
    const { token, refreshToken, user: rawUser } = response.data;
    const user = normalizeUser(rawUser);
    if (!user?.id) {
      throw new Error('Login returned an unexpected user shape.');
    }

    if (user.role !== 'BUYER') {
      await supabase.auth.signOut();
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      throw new Error('This portal is for purchasers only.');
    }

    await supabase.auth.setSession({
      access_token: token,
      refresh_token: refreshToken
    });

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
    return user;
  };

  const logout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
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
