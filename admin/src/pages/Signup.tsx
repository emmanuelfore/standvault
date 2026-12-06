import { useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import api from '../lib/api';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck
} from 'lucide-react';

const asset = (name: string) => `${import.meta.env.BASE_URL}${name}`;

const Signup = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [registeredEmail, setRegisteredEmail] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const form = new FormData(event.currentTarget);
    setError('');
    setRegisteredEmail('');
    const organization = String(form.get('organization')).trim();
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    const confirmPassword = String(form.get('confirmPassword'));
    if (!organization) {
      setError('Enter your organization name.');
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('Use a password that fits within 72 UTF-8 bytes.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords must match.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/signup', {
        organization,
        email,
        password,
        confirmPassword,
        redirectTo: new URL(import.meta.env.BASE_URL + 'login', window.location.origin).href
      });
      setSubmitted(true);
    } catch (err) {
      const httpResponse = axios.isAxiosError(err) ? err.response : undefined;
      if (httpResponse?.status === 409) setRegisteredEmail(email);
      const response = httpResponse?.data;
      const details = Array.isArray(response?.details) ? response.details.join(' ') : '';
      setError(details || response?.error || 'Could not submit your sign-up. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f6f8fb] text-slate-950">
      <div className="mx-auto grid min-h-screen max-w-7xl gap-8 px-5 py-6 sm:px-6 lg:grid-cols-[0.82fr_1.18fr] lg:py-8">
        <section className="relative hidden overflow-hidden rounded-3xl bg-[#0b1220] text-white lg:block">
          <img src={asset('standvault-field.png')} alt="Housing development field view" className="absolute inset-0 h-full w-full object-cover opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b1220]/70 via-[#0b1220]/55 to-[#0b1220]" />
          <div className="relative flex h-full flex-col justify-between p-8">
            <a href="/" className="flex items-center gap-3">
              <img src={asset('standvault-on-dark.svg')} alt="StandVault" className="h-11 w-11 rounded-2xl object-contain" />
              <span className="text-xl font-black">StandVault</span>
            </a>

            <div>
              <p className="mb-4 inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-black text-emerald-200">
                Developer workspace
              </p>
              <h1 className="max-w-lg text-5xl font-black leading-tight">
                Start with the essentials. Add the rest as your project grows.
              </h1>
            </div>

            <p className="text-sm text-slate-300">
              Already operating on StandVault? <Link to="/login" className="font-black text-white hover:underline">Sign in</Link>
            </p>
          </div>
        </section>

        <section className="flex items-center">
          <div className="w-full">
            <div className="mb-8 flex items-center justify-between">
              <a href="/" className="flex items-center gap-3 lg:hidden">
                <img src={asset('standvault.svg')} alt="StandVault" className="h-10 w-10 rounded-2xl object-contain" />
                <span className="text-lg font-black">StandVault</span>
              </a>
              <a href="/" className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-950">
                <ArrowLeft size={17} />
                Back
              </a>
            </div>

            <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/70 sm:p-8">
              {submitted ? (
                <div className="flex min-h-[460px] flex-col justify-center">
                  <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={30} />
                  </span>
                  <h2 className="text-3xl font-black tracking-tight">Check your work email</h2>
                  <p className="mt-4 max-w-md leading-7 text-slate-600">
                    Open the confirmation link in your email, then sign in to set up your workspace.
                  </p>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <Link to="/login" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3 font-black text-white transition hover:bg-slate-800">
                      Sign in
                      <ArrowRight size={18} />
                    </Link>
                    <Link to="/forgot-password" className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-5 py-3 font-black text-slate-700 transition hover:bg-slate-50">
                      Reset password
                    </Link>
                  </div>
                  <button type="button" onClick={() => setSubmitted(false)} className="mt-5 self-start text-sm font-bold text-emerald-700 hover:underline">
                    Try a different email
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-8">
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-black text-emerald-700">
                      <ShieldCheck size={16} />
                      Workspace setup
                    </div>
                    <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Create your development account</h1>
                    <p className="mt-3 max-w-xl leading-7 text-slate-600">
                      Sign up with your work email to create a workspace for your development.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="grid gap-5">
                    <label className="grid gap-2">
                      <span className="text-sm font-black text-slate-700">Organization name</span>
                      <span className="relative">
                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input name="organization" autoComplete="organization" maxLength={120} required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="Acme Housing Developments" />
                      </span>
                    </label>

                    <label className="grid gap-2">
                      <span className="text-sm font-black text-slate-700">Work email</span>
                      <span className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input name="email" autoComplete="email" type="email" maxLength={254} required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="you@company.com" />
                      </span>
                    </label>

                    <label className="grid gap-2">
                      <span className="text-sm font-black text-slate-700">Password</span>
                      <span className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input name="password" autoComplete="new-password" maxLength={72} type={showPassword ? 'text' : 'password'} minLength={8} required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-12 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="Minimum 8 characters" />
                        <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-900" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                          {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                        </button>
                      </span>
                    </label>

                    <label className="grid gap-2">
                      <span className="text-sm font-black text-slate-700">Confirm password</span>
                      <span className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input name="confirmPassword" autoComplete="new-password" type={showPassword ? 'text' : 'password'} maxLength={72} required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="Re-enter your password" />
                      </span>
                    </label>

                    {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
                    {registeredEmail && (
                      <div className="flex flex-wrap gap-4 text-sm font-bold text-emerald-700">
                        <Link to="/login" className="underline">Sign in</Link>
                        <Link to="/forgot-password" state={{ email: registeredEmail }} className="underline">Reset password</Link>
                      </div>
                    )}
                    <button type="submit" disabled={loading} className="mt-2 inline-flex items-center justify-center gap-3 rounded-2xl bg-slate-950 px-6 py-4 text-base font-black text-white shadow-lg shadow-slate-300/70 transition hover:-translate-y-0.5 hover:bg-slate-800">
                      {loading ? 'Creating account…' : 'Create account'}
                      <ArrowRight size={20} />
                    </button>
                  </form>
                  <p className="mt-5 text-sm text-slate-600">Already have an account? <Link to="/login" className="font-bold text-emerald-700 hover:underline">Sign in</Link></p>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};

export default Signup;
