import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { 
  Mail, 
  Lock, 
  ArrowRight, 
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const logoUrl = `${import.meta.env.BASE_URL}standvault-on-dark.svg`;

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsWorkspace, setNeedsWorkspace] = useState(false);
  const [organization, setOrganization] = useState('');
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (needsWorkspace && !organization.trim()) {
      setError('Enter your organization name.');
      return;
    }
    setLoading(true);
    
    try {
      await signIn(email, password, needsWorkspace ? organization.trim() : undefined);
      navigate('/app');
    } catch (err) {
      const httpResponse = axios.isAxiosError(err) ? err.response : undefined;
      const response = httpResponse?.data;
      if (httpResponse?.status === 409 && (response?.code === 'WORKSPACE_SETUP_REQUIRED' || response?.details === 'WORKSPACE_SETUP_REQUIRED')) {
        setNeedsWorkspace(true);
      } else {
        setError(response?.error || (err instanceof Error ? err.message : 'Login failed'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-secondary-950 flex items-center justify-center p-6 relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary-600/20 rounded-full blur-[120px]"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 rounded-full blur-[120px]"></div>

      <div className="w-full max-w-md animate-in relative z-10">
        <div className="flex flex-col items-center gap-4 mb-10">
          <img src={logoUrl} alt="StandVault" className="w-16 h-16 rounded-3xl object-contain" />
          <div className="text-center">
             <h1 className="text-4xl font-black tracking-tighter text-white">StandVault</h1>
             <p className="text-secondary-400 font-medium uppercase tracking-[0.2em] text-[10px] mt-1">Unified Property Platform</p>
          </div>
        </div>

        <div className="glass p-8 md:p-10 rounded-[2.5rem] border-white/10 shadow-2xl">
          <div className="mb-8">
            <h2 className="text-2xl font-bold">{needsWorkspace ? 'Set up your workspace' : 'Welcome back'}</h2>
            <p className="text-secondary-500 text-sm mt-1">{needsWorkspace
              ? 'Your sign-in was verified. Enter the organization name for your new workspace.'
              : 'Sign in to manage your development workspace.'}</p>
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-6">
            {!needsWorkspace && (
              <>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-secondary-400 uppercase tracking-widest ml-1">Email Address</label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-500 group-focus-within:text-primary-400 transition-colors" size={20} />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@standvault.com"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 focus:border-primary-500/50 outline-none transition-all text-white placeholder:text-secondary-700 font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex justify-between items-center ml-1">
                    <label className="text-xs font-bold text-secondary-400 uppercase tracking-widest">Password</label>
                    <Link to="/forgot-password" className="text-[10px] text-primary-500 font-bold hover:underline">Forgot?</Link>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-500 group-focus-within:text-primary-400 transition-colors" size={20} />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-12 focus:ring-4 focus:ring-primary-600/20 focus:border-primary-500/50 outline-none transition-all text-white placeholder:text-secondary-700 font-medium"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-secondary-500 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </div>
              </>
            )}

            {needsWorkspace && (
              <label className="flex flex-col gap-2">
                <span className="ml-1 text-xs font-bold uppercase tracking-widest text-secondary-400">Organization name</span>
                <input
                  autoFocus
                  autoComplete="organization"
                  maxLength={120}
                  value={organization}
                  onChange={(event) => setOrganization(event.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-4 font-medium text-white outline-none focus:border-primary-500/50 focus:ring-4 focus:ring-primary-600/20"
                  required
                />
              </label>
            )}

            {needsWorkspace && (
              <button
                type="button"
                onClick={() => {
                  setNeedsWorkspace(false);
                  setOrganization('');
                  setPassword('');
                  setError('');
                }}
                className="self-start text-sm font-semibold text-primary-400 hover:underline"
              >
                Use a different account
              </button>
            )}

            {error && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm flex items-center gap-3 animate-in">
                <AlertCircle size={18} />
                {error}
              </div>
            )}

            <button 
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-4 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-600/50 text-white rounded-2xl font-black text-lg transition-all shadow-xl shadow-primary-600/30 active:scale-[0.98] mt-2 group"
            >
              {loading ? (
                <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  {needsWorkspace ? 'Create workspace' : 'Sign In'}
                  <ArrowRight size={22} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
          <p className="mt-5 text-center text-sm text-secondary-400">New developer? <Link to="/signup" className="font-bold text-primary-400 hover:underline">Create a developer account</Link></p>
          <p className="mt-3 text-center text-sm text-secondary-400">Checking your purchase? <a href="/portal/login" className="font-bold text-primary-400 hover:underline">Buyer Portal sign-in</a></p>
        </div>
        
        <p className="text-center text-secondary-600 text-xs mt-8">
          &copy; 2026 StandVault Technologies. All rights reserved.
        </p>
      </div>
    </div>
  );
};

export default Login;
