import axios, { type InternalAxiosRequestConfig } from 'axios';
import { supabase } from './supabase';

type RetryableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
});

let refreshPromise: Promise<string | null> | null = null;

const refreshAccessToken = async (): Promise<string | null> => {
  if (!refreshPromise) {
    refreshPromise = supabase.auth
      .refreshSession()
      .then(({ data, error }) => {
        if (error || !data.session?.access_token) {
          return null;
        }
        const nextToken = data.session.access_token;
        localStorage.setItem('token', nextToken);
        return nextToken;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const token = localStorage.getItem('token');
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const requestUrl = String(originalRequest?.url || '');
    const isAuthBootstrapRequest = requestUrl.includes('/auth/me') || requestUrl.includes('/auth/login');

    if (error.response?.status === 401 && token && !isAuthBootstrapRequest) {
      if (originalRequest && !originalRequest._retry) {
        originalRequest._retry = true;
        const refreshedToken = await refreshAccessToken();
        if (refreshedToken) {
          originalRequest.headers = originalRequest.headers ?? {};
          originalRequest.headers.Authorization = `Bearer ${refreshedToken}`;
          return api(originalRequest);
        }
      }

      await supabase.auth.signOut().catch(() => undefined);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      const loginUrl = `${import.meta.env.BASE_URL}login`;
      if (!window.location.pathname.includes('/login')) {
        window.location.href = loginUrl;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
