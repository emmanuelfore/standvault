import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const token = localStorage.getItem('token');
    const requestUrl = String(error.config?.url || '');
    const isAuthBootstrapRequest = requestUrl.includes('/auth/me');

    if (error.response?.status === 401 && token && !isAuthBootstrapRequest) {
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
