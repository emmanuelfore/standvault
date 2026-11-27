import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

const ResetPassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    const syncSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSessionReady(Boolean(data.session));
    };

    syncSession();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session: Session | null) => {
      if (!mounted) return;
      setSessionReady(Boolean(session));
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        throw updateError;
      }
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen justify-center bg-[#f8fafc] p-6">
      <div className="w-full max-w-[430px] rounded-3xl bg-white p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
        <div className="mb-8">
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500">StandVault</p>
          <h1 className="text-3xl font-black mt-3">Reset Password</h1>
          <p className="text-slate-500 text-sm mt-2">Choose a new password for your purchaser portal account.</p>
        </div>

        {success ? (
          <div className="flex flex-col gap-5">
            <div className="rounded-2xl border border-green-500/20 bg-green-500/10 p-4 text-green-700 flex items-start gap-3">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Password reset complete</p>
                <p className="text-sm mt-1">You can now sign in to the portal with your new password.</p>
              </div>
            </div>
            <Link to="/login" className="inline-flex items-center gap-2 text-teal-600 font-bold hover:text-teal-700">
              <ArrowLeft size={16} />
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {!sessionReady && (
              <div className="rounded-2xl border border-orange-500/20 bg-orange-500/10 p-4 text-orange-700 text-sm">
                Open this page from the Supabase reset email so the reset session can be verified automatically.
              </div>
            )}
            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-black uppercase tracking-[0.24em] text-slate-500">New Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 py-4 pl-12 pr-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
                  placeholder="Minimum 8 characters"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-black uppercase tracking-[0.24em] text-slate-500">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 py-4 pl-12 pr-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
                  placeholder="Repeat your password"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-600 flex items-start gap-3">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !sessionReady}
              className="w-full rounded-xl bg-[#0f172a] py-4 font-black text-lg text-white transition active:scale-[0.99] disabled:opacity-60"
            >
              {loading ? 'Saving...' : 'Reset Password'}
            </button>

            <Link to="/login" className="inline-flex items-center gap-2 text-teal-600 font-bold hover:text-teal-700">
              <ArrowLeft size={16} />
              Back to login
            </Link>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
