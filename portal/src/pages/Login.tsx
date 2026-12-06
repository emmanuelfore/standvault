import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const brandMarkLight = `${import.meta.env.BASE_URL}standvault.svg`;
const brandMarkDark = `${import.meta.env.BASE_URL}standvault-on-dark.svg`;

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await signIn(cleanEmail, password);
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.message || err.message || 'Login failed');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen justify-center bg-[#f8fafc] lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)]">
      <aside className="hidden flex-col justify-center bg-slate-950 bg-[radial-gradient(ellipse_at_left_bottom,#134e4a,transparent_65%)] px-14 text-white lg:flex xl:px-24">
        <img src={brandMarkDark} alt="" className="mb-7 h-14 w-14 rounded-xl object-contain" />
        <p className="font-semibold text-teal-300">StandVault Client Portal</p>
        <p className="mt-4 max-w-md text-4xl font-bold tracking-tight xl:text-5xl">Your property account, all in one place.</p>
        <p className="mt-4 max-w-sm text-slate-300">Review your statement and payment plan, submit proof of payment, and access your documents.</p>
      </aside>
      <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-center bg-[#f8fafc] px-6 py-10 lg:mx-auto lg:max-w-md">
        <div className="mb-12 flex flex-col items-center text-center">
          <img src={brandMarkLight} alt="StandVault" className="mb-4 h-[88px] w-[88px] rounded-3xl object-contain" />
          <h1 className="text-[32px] font-extrabold tracking-tight text-[#0f172a]">StandVault</h1>
          <p className="mt-1 text-lg text-slate-500">Buyer Portal</p>
        </div>

        <form onSubmit={handleLogin} className="rounded-3xl bg-white p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
          {error && (
            <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <label htmlFor="portal-email" className="mb-2 block text-sm font-semibold text-slate-600">Email</label>
          <input
            id="portal-email"
            type="email"
            name="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect="off"
            className="mb-5 w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-4 text-base font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
          />

          <label htmlFor="portal-password" className="mb-2 block text-sm font-semibold text-slate-600">Password</label>
          <input
            id="portal-password"
            type="password"
            name="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mb-2 w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-4 text-base font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
          />

          <button
            type="submit"
            disabled={loading}
            className="mt-3 w-full rounded-xl bg-[#0f172a] py-[18px] text-base font-bold text-white transition active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>

          <Link to="/forgot-password" className="mt-5 block text-center text-sm text-slate-500 hover:text-slate-800">
            Forgot Password?
          </Link>
        </form>

        <p className="mt-5 text-center text-sm text-slate-500">Need buyer access? Ask your developer to set up your account.</p>
        <a href="/admin/login" className="mt-3 block text-center text-sm font-semibold text-teal-700 hover:underline">Admin sign-in</a>
        <p className="mt-8 text-center text-[11px] font-medium text-slate-400">Secure purchaser access · StandVault</p>
      </div>
    </div>
  );
};

export default Login;
