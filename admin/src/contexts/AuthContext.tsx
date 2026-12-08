import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import api from '../lib/api';
import { supabase } from '../lib/supabase';
import type { ProjectRoleType } from '../lib/permissions';

export interface UserProjectAssignment {
  projectId: string;
  projectName: string;
  role: ProjectRoleType;
}

export interface User {
  id: string;
  email: string;
  role: string;
  buyerId?: string | null;
  isActive?: boolean;
  projectAssignments?: UserProjectAssignment[];
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string, organization?: string) => Promise<User>;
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

// Backend login returns { id, ... } while GET /auth/me returns
// { userId, ... }. Normalize both shapes so callers can rely on `id`.
const normalizeUser = (raw: any): User | null => {
  if (!raw) return null;
  return {
    id: raw.id ?? raw.userId ?? '',
    email: raw.email ?? '',
    role: raw.role ?? '',
    buyerId: raw.buyerId ?? raw.buyer_id ?? null,
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : typeof raw.is_active === 'boolean' ? raw.is_active : true,
    projectAssignments: Array.isArray(raw.projectAssignments) ? raw.projectAssignments : undefined,
  };
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [loading, setLoading] = useState(true);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    let mounted = true;

    const hydrateFromToken = async (accessToken: string | undefined) => {
      const seq = ++requestSeqRef.current;

      if (!accessToken) {
        if (!mounted || seq !== requestSeqRef.current) return;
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
        if (!mounted || seq !== requestSeqRef.current) return;
        const normalized = normalizeUser(response.data.user);
        localStorage.setItem('user', JSON.stringify(normalized));
        setUser(normalized);
      } catch {
        if (!mounted || seq !== requestSeqRef.current) return;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setUser(null);
      } finally {
        if (mounted && seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    };

    const syncSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      await hydrateFromToken(data.session?.access_token);
    };

    void syncSession();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setLoading(true);
      void hydrateFromToken(session?.access_token);
    });

    return () => {
      mounted = false;
      requestSeqRef.current += 1;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string, organization?: string) => {
    const response = await api.post('/auth/login', { identifier: email, password, organization, audience: 'admin' });
    const { token, refreshToken, user: rawUser } = response.data;
    const normalizedUser = normalizeUser(rawUser);
    if (!normalizedUser?.id) {
      throw new Error('Login returned an unexpected user shape.');
    }
    if (normalizedUser.role === 'BUYER') {
      throw new Error('Use Buyer Portal sign-in for your purchase account.');
    }

    requestSeqRef.current += 1;
    await supabase.auth.setSession({
      access_token: token,
      refresh_token: refreshToken
    });

    requestSeqRef.current += 1;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(normalizedUser));
    setUser(normalizedUser);
    setLoading(false);
    return normalizedUser;
  };

  const logout = async () => {
    requestSeqRef.current += 1;
    try {
      await supabase.auth.signOut();
    } finally {
      requestSeqRef.current += 1;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
      setLoading(false);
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
