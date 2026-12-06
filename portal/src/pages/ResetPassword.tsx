import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import { recoveryAuth, recoverySession } from '../lib/supabase';

const ResetPassword = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [sessionReady, setSessionReady] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    void recoverySession.then((ready) => {
      if (mounted) setSessionReady(ready);
    });
    return () => { mounted = false; };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sessionReady || !recoveryAuth || loading || success) return;
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setError('Use a password that fits within 72 UTF-8 bytes.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await recoveryAuth.updateUser({ password });
      if (updateError) {
        throw updateError;
      }
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen justify-center bg-[#f8fafc] p-6">
      <div className="w-full max-w-[430px] rounded-3xl bg-white p-6 text-slate-900 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
        <div className="mb-8">
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500">StandVault</p>
          <h1 className="mt-3 text-3xl font-black text-slate-900">Reset Password</h1>
          <p className="mt-2 text-sm text-slate-600">Choose a new password for your purchaser portal account.</p>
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
        ) : sessionReady === null ? (
          <p role="status" className="text-sm font-semibold text-slate-600">Verifying reset link…</p>
        ) : !sessionReady ? (
          <div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-700">
            <p className="text-sm font-semibold">This reset link is invalid or has expired.</p>
            <Link to="/forgot-password" className="mt-3 inline-block text-sm font-bold text-teal-700 underline hover:text-teal-800">
              Request a new reset link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="new-password" className="text-[11px] font-black uppercase tracking-[0.24em] text-slate-500">New Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  id="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 py-4 pl-12 pr-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
                  placeholder="Minimum 8 characters"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="confirm-password" className="text-[11px] font-black uppercase tracking-[0.24em] text-slate-500">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  id="confirm-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 py-4 pl-12 pr-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
                  placeholder="Repeat your password"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-600 flex items-start gap-3">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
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
