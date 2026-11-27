import { useState } from 'react';
import type { FormEvent } from 'react';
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
  Phone,
  ShieldCheck,
  UserRound,
  Warehouse
} from 'lucide-react';

const setupNotes = [
  'Tenant workspace setup',
  'Project and stand import',
  'Admin access review',
  'Buyer portal activation'
];

const asset = (name: string) => `${import.meta.env.BASE_URL}${name}`;

const Signup = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <main className="min-h-screen bg-[#f6f8fb] text-slate-950">
      <div className="mx-auto grid min-h-screen max-w-7xl gap-8 px-5 py-6 sm:px-6 lg:grid-cols-[0.82fr_1.18fr] lg:py-8">
        <section className="relative hidden overflow-hidden rounded-3xl bg-[#0b1220] text-white lg:block">
          <img src={asset('standvault-field.png')} alt="Housing development field view" className="absolute inset-0 h-full w-full object-cover opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b1220]/70 via-[#0b1220]/55 to-[#0b1220]" />
          <div className="relative flex h-full flex-col justify-between p-8">
            <Link to="/" className="flex items-center gap-3">
              <img src={asset('logo.png')} alt="StandVault" className="h-11 w-11 rounded-2xl object-cover" />
              <span className="text-xl font-black">StandVault</span>
            </Link>

            <div>
              <p className="mb-4 inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-black text-emerald-200">
                Developer workspace request
              </p>
              <h1 className="max-w-lg text-5xl font-black leading-tight">
                Start with the essentials. Add the rest as your project grows.
              </h1>
              <div className="mt-8 grid gap-3">
                {setupNotes.map((item) => (
                  <div key={item} className="flex items-center gap-3 rounded-2xl bg-white/10 p-4 backdrop-blur">
                    <CheckCircle2 size={19} className="text-emerald-300" />
                    <span className="text-sm font-bold">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-sm text-slate-300">
              Already operating on StandVault? <Link to="/login" className="font-black text-white hover:underline">Sign in</Link>
            </p>
          </div>
        </section>

        <section className="flex items-center">
          <div className="w-full">
            <div className="mb-8 flex items-center justify-between">
              <Link to="/" className="flex items-center gap-3 lg:hidden">
                <img src={asset('logo.png')} alt="StandVault" className="h-10 w-10 rounded-2xl object-cover" />
                <span className="text-lg font-black">StandVault</span>
              </Link>
              <Link to="/" className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-950">
                <ArrowLeft size={17} />
                Back
              </Link>
            </div>

            <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/70 sm:p-8">
              {submitted ? (
                <div className="flex min-h-[460px] flex-col justify-center">
                  <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={30} />
                  </span>
                  <h2 className="text-3xl font-black tracking-tight">Development request received</h2>
                  <p className="mt-4 max-w-md leading-7 text-slate-600">
                    Your workspace request is captured. The next step is connecting this form to tenant provisioning.
                  </p>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="rounded-2xl border border-slate-200 px-5 py-3 font-black text-slate-700 transition hover:bg-slate-50"
                    >
                      Edit request
                    </button>
                    <Link to="/login" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3 font-black text-white transition hover:bg-slate-800">
                      Go to sign in
                      <ArrowRight size={18} />
                    </Link>
                  </div>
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
                      Keep this short. We only need enough detail to prepare the project workspace.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="grid gap-5">
                    <label className="grid gap-2">
                      <span className="text-sm font-black text-slate-700">Organization name</span>
                      <span className="relative">
                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="Acme Housing Developments" />
                      </span>
                    </label>

                    <div className="grid gap-5 md:grid-cols-2">
                      <label className="grid gap-2">
                        <span className="text-sm font-black text-slate-700">Work email</span>
                        <span className="relative">
                          <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                          <input type="email" required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="you@company.com" />
                        </span>
                      </label>
                      <label className="grid gap-2">
                        <span className="text-sm font-black text-slate-700">Phone</span>
                        <span className="relative">
                          <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                          <input required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="+263 77 000 0000" />
                        </span>
                      </label>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2">
                      <label className="grid gap-2">
                        <span className="text-sm font-black text-slate-700">Project type</span>
                        <span className="relative">
                          <Warehouse className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                          <select required className="w-full appearance-none rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100">
                            <option>Residential stands</option>
                            <option>Affordable housing</option>
                            <option>Mixed-use development</option>
                            <option>Serviced plots</option>
                          </select>
                        </span>
                      </label>
                      <label className="grid gap-2">
                        <span className="text-sm font-black text-slate-700">Estimated stands</span>
                        <span className="relative">
                          <UserRound className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                          <input type="number" min="1" required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="250" />
                        </span>
                      </label>
                    </div>

                    <label className="grid gap-2">
                      <span className="text-sm font-black text-slate-700">Password</span>
                      <span className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input type={showPassword ? 'text' : 'password'} minLength={8} required className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-12 font-semibold text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100" placeholder="Minimum 8 characters" />
                        <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-900" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                          {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                        </button>
                      </span>
                    </label>

                    <button type="submit" className="mt-2 inline-flex items-center justify-center gap-3 rounded-2xl bg-slate-950 px-6 py-4 text-base font-black text-white shadow-lg shadow-slate-300/70 transition hover:-translate-y-0.5 hover:bg-slate-800">
                      Create workspace request
                      <ArrowRight size={20} />
                    </button>
                  </form>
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
