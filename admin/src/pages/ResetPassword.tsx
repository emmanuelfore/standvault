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
      if (updateError) throw updateError;
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-secondary-950 flex items-center justify-center p-6">
      <div className="w-full max-w-md glass rounded-[2rem] p-8 border border-white/10 shadow-2xl">
        <div className="mb-8">
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-secondary-500">StandVault</p>
          <h1 className="text-3xl font-black mt-3">Reset Password</h1>
          <p className="text-secondary-400 text-sm mt-2">Choose a new password for your account.</p>
        </div>

        {success ? (
          <div className="flex flex-col gap-5">
            <div className="rounded-2xl border border-green-500/20 bg-green-500/10 p-4 text-green-300 flex items-start gap-3">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Password reset complete</p>
                <p className="text-sm mt-1">You can now sign in with your new password.</p>
              </div>
            </div>
            <Link to="/login" className="inline-flex items-center gap-2 text-primary-400 font-bold hover:text-primary-300">
              <ArrowLeft size={16} />
              Back to login
            </Link>
          </div>
        ) : sessionReady === null ? (
          <p role="status">Verifying reset link…</p>
        ) : !sessionReady ? (
          <div role="alert">
            <p>This reset link is invalid or has expired.</p>
            <Link to="/forgot-password" className="mt-3 inline-block font-bold underline">
              Request a new reset link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="new-password" className="text-[11px] font-black uppercase tracking-[0.24em] text-secondary-500">New Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-500" size={18} />
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  id="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 focus:border-primary-500/50 outline-none transition-all text-white"
                  placeholder="Minimum 8 characters"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="confirm-password" className="text-[11px] font-black uppercase tracking-[0.24em] text-secondary-500">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-500" size={18} />
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  id="confirm-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 focus:border-primary-500/50 outline-none transition-all text-white"
                  placeholder="Repeat your password"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-300 flex items-start gap-3">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-600/50 text-white rounded-2xl font-black text-lg transition-all"
            >
              {loading ? 'Saving...' : 'Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
