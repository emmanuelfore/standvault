import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import api from '../lib/api';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/forgot-password', {
        email: email.trim(),
        audience: 'buyer',
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password`
      });
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Unable to start password reset');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen justify-center bg-[#f8fafc] p-6">
      <div className="w-full max-w-[430px] rounded-3xl bg-white p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
        <div className="mb-8">
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500">StandVault</p>
          <h1 className="mt-3 text-3xl font-black text-slate-900">Forgot Password</h1>
          <p className="text-slate-500 text-sm mt-2">Enter your email and the system will prepare a password reset for your portal account.</p>
        </div>

        {success ? (
          <div className="flex flex-col gap-5">
            <div className="rounded-2xl border border-green-500/20 bg-green-500/10 p-4 text-green-700 flex items-start gap-3">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Reset email sent</p>
                <p className="text-sm mt-1">Check your inbox and spam folder for a link to reset your password.</p>
              </div>
            </div>
            <Link to="/login" className="inline-flex items-center gap-2 text-teal-600 font-bold hover:text-teal-700">
              <ArrowLeft size={16} />
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-black uppercase tracking-[0.24em] text-slate-500">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 py-4 pl-12 pr-4 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
                  placeholder="name@email.com"
                  required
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
              disabled={loading}
              className="w-full rounded-xl bg-[#0f172a] py-4 font-black text-lg text-white transition active:scale-[0.99] disabled:opacity-60"
            >
              {loading ? 'Submitting...' : 'Request Reset'}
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

export default ForgotPassword;
