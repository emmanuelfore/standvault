import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://nketkjsouszbwytrsbts.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const resetPath = import.meta.env.BASE_URL + 'reset-password';
const onResetPage = window.location.pathname.replace(/\/$/, '') === resetPath;
const recoveryParams = new URLSearchParams(window.location.hash.slice(1));
const accessToken = recoveryParams.get('access_token');
const refreshToken = recoveryParams.get('refresh_token');
const isRecoveryLink = onResetPage && recoveryParams.get('type') === 'recovery';

if (onResetPage && window.location.hash) {
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Keep password recovery credentials out of the persisted sign-in session.
export const recoveryAuth = isRecoveryLink && accessToken && refreshToken
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storageKey: 'standvault-password-recovery',
        detectSessionInUrl: false,
        persistSession: false,
        autoRefreshToken: false
      }
    }).auth
  : null;

export const recoverySession = recoveryAuth && accessToken && refreshToken
  ? recoveryAuth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ data, error }) => !error && Boolean(data.session))
      .catch(() => false)
  : Promise.resolve(false);
