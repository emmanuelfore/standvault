import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const brandMark = `${import.meta.env.BASE_URL}brand-mark.png`;

const Login = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier || !password) {
      setError('Please enter both identifier and password');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await signIn(cleanIdentifier, password);
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.message || err.message || 'Login failed');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen justify-center bg-[#f8fafc]">
      <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-center bg-[#f8fafc] px-6 py-10">
        <div className="mb-12 flex flex-col items-center text-center">
          <img src={brandMark} alt="StandVault" className="mb-4 h-[88px] w-[88px] rounded-3xl object-cover" />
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

          <label className="mb-2 block text-sm font-semibold text-slate-600">Email or National ID</label>
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Email or 12-345678 A 12"
            autoCapitalize="none"
            autoCorrect="off"
            className="mb-5 w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-4 text-base font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400"
          />

          <label className="mb-2 block text-sm font-semibold text-slate-600">Password</label>
          <input
            type="password"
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

        <p className="mt-8 text-center text-[11px] font-medium text-slate-400">Secure purchaser access · StandVault</p>
      </div>
    </div>
  );
};

export default Login;
