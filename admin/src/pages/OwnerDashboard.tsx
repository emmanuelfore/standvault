import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { Activity, ArrowUpRight, CreditCard, Globe, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../lib/api';

type Range = '7' | '30' | '90';
type SubscriptionForm = {
  plan: string;
  currency: string;
  amount: string;
  billing_cycle: 'MONTHLY' | 'ANNUAL';
  status: 'ACTIVE' | 'PAUSED' | 'CANCELED';
  next_due: string;
};
type Subscription = SubscriptionForm & { last_paid_at: string | null };
type Workspace = { id: string; name: string; subscription: Subscription | null };
type Dashboard = {
  today: string;
  since: string;
  events: { date: string; kind: string; total: number }[];
  counts: { role: string; _count: { _all: number } }[];
  accounts: { id: string; email: string; role: string; created_at: string }[];
  signups: { id: string; email: string; organization: string; created_at: string; workspaceCreated: boolean }[];
  projects: Workspace[];
  due: { currency: string; overdue: string; due_this_week: string }[];
  pendingProofs: number;
};

const panel = 'rounded-2xl border border-white/10 bg-secondary-900/60 p-5 sm:p-6';
const field = 'w-full rounded-xl border border-white/15 bg-secondary-950 px-3 py-2.5 text-sm text-white focus:border-primary-400 focus:outline-none';
const button = 'rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-primary-500 disabled:opacity-50';
const number = new Intl.NumberFormat('en');
const shortDate = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const money = (currency: string, value: string) => {
  const amount = Number(value);
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).format(amount);
  } catch {
    const formatted = Number.isFinite(amount)
      ? amount.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : value;
    return `${currency || ''} ${formatted}`.trim();
  }
};

const linkEvents = [
  ['signup_click', 'Sign up'],
  ['buyer_portal_click', 'Buyer Portal'],
  ['admin_login_click', 'Admin sign-in'],
  ['demo_click', 'Request a demo'],
  ['contact_click', 'Contact'],
] as const;

function errorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return fallback;
  const details = error.response?.data?.details;
  return Array.isArray(details) && details.length ? details.join(' ') : error.response?.data?.error || fallback;
}

export default function OwnerDashboard() {
  const [range, setRange] = useState<Range>('30');
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editId, setEditId] = useState('');
  const [form, setForm] = useState<SubscriptionForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [billingMessage, setBillingMessage] = useState('');
  const [billingError, setBillingError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    void api.get<Dashboard>('/owner/overview', { params: { days: range }, signal: request.signal })
      .then((response) => setData(response.data))
      .catch((err) => {
        if (!request.signal.aborted) setError(errorMessage(err, 'Could not load the owner dashboard.'));
      })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [range]);

  function changeRange(value: Range) {
    setError('');
    setLoading(true);
    setRange(value);
  }

  function editWorkspace(workspace: Workspace) {
    setBillingError('');
    setBillingMessage('');
    setEditId(workspace.id);
    setForm(workspace.subscription
      ? { ...workspace.subscription, next_due: workspace.subscription.next_due.slice(0, 10) }
      : { plan: '', currency: 'USD', amount: '', billing_cycle: 'MONTHLY', status: 'ACTIVE', next_due: data?.today || '' });
  }

  function updateSubscription(id: string, subscription: Subscription) {
    setData((current) => current && {
      ...current,
      projects: current.projects.map((workspace) => workspace.id === id ? { ...workspace, subscription } : workspace),
    });
  }

  async function saveSubscription(event: FormEvent) {
    event.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setBillingError('');
    setBillingMessage('');
    try {
      const { data: subscription } = await api.put<Subscription>('/owner/subscriptions/' + editId, form);
      updateSubscription(editId, subscription);
      setForm(null);
      setBillingMessage('Subscription saved.');
    } catch (err) {
      setBillingError(errorMessage(err, 'Could not save the subscription.'));
    } finally { setSaving(false); }
  }

  async function recordPayment(workspace: Workspace) {
    const subscription = workspace.subscription;
    if (!subscription || saving) return;
    if (!window.confirm('Record ' + money(subscription.currency, subscription.amount) + ' as received for ' + workspace.name + '?')) return;
    setSaving(true);
    setBillingError('');
    setBillingMessage('');
    try {
      const { data: updated } = await api.post<Subscription>('/owner/subscriptions/' + workspace.id + '/record-payment', { due: subscription.next_due.slice(0, 10) });
      updateSubscription(workspace.id, updated);
      setBillingMessage('Payment recorded and the next billing date updated.');
    } catch (err) {
      setBillingError(errorMessage(err, 'Could not record the payment.'));
    } finally { setSaving(false); }
  }

  const countEvent = (kind: string) => data?.events.reduce((count, event) => count + (event.kind === kind ? event.total : 0), 0) ?? 0;
  const buyerAccounts = data?.counts.find((entry) => entry.role === 'BUYER')?._count._all ?? 0;
  const totalClicks = linkEvents.reduce((sum, [kind]) => sum + countEvent(kind), 0);
  const traffic = data ? Array.from({ length: Number(range) }, (_, offset) => {
    const date = new Date(data.since + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + offset);
    const key = date.toISOString().slice(0, 10);
    return { date: key, visits: data.events.find((event) => event.date === key && event.kind === 'landing_view')?.total ?? 0 };
  }) : [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Owner dashboard</h1>
          <p className="mt-2 text-sm text-secondary-300">Track interest in StandVault, see accounts coming in, and follow up on payments.</p>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-secondary-900 p-1" aria-label="Activity range" role="group">
          {(['7', '30', '90'] as const).map((days) => (
            <button key={days} type="button" onClick={() => { if (days !== range) changeRange(days); }} aria-pressed={range === days}
              className={'rounded-lg px-3 py-2 text-sm font-semibold ' + (range === days ? 'bg-primary-600 text-white' : 'text-secondary-300 hover:bg-white/10')}>
              {days} days
            </button>
          ))}
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-400/30 p-4 text-red-200">{error}</p>}
      {loading && <p role="status" className="text-sm text-secondary-300">Loading activity…</p>}
      {data && !loading && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Landing page views', value: countEvent('landing_view'), icon: Globe },
              { label: 'Link clicks', value: totalClicks, icon: ArrowUpRight },
              { label: 'Developer sign-up requests', value: countEvent('signup_requested'), icon: Users },
              { label: 'New buyer accounts', value: buyerAccounts, icon: Activity },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className={panel}>
                <Icon size={20} className="mb-4 text-primary-300" aria-hidden="true" />
                <p className="text-3xl font-bold text-white">{number.format(value)}</p>
                <p className="mt-1 text-sm text-secondary-300">{label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
            <section className={panel} aria-labelledby="traffic-title">
              <h2 id="traffic-title" className="text-lg font-bold text-white">Landing page activity</h2>
              {countEvent('landing_view') === 0 ? (
                <p className="my-16 text-sm text-secondary-300">No page views recorded in this period. Tracking starts when the dashboard is deployed.</p>
              ) : (
                <div className="mt-5 h-52 min-w-0" aria-label="Daily landing page views">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={traffic} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                      <defs><linearGradient id="owner-visits" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#2dd4bf" stopOpacity={0.03} />
                      </linearGradient></defs>
                      <CartesianGrid vertical={false} stroke="#334155" />
                      <XAxis dataKey="date" minTickGap={32} tick={{ fill: '#cbd5e1', fontSize: 11 }} tickFormatter={(value: string) => shortDate.format(new Date(value))} />
                      <YAxis allowDecimals={false} tick={{ fill: '#cbd5e1', fontSize: 11 }} />
                      <Tooltip labelFormatter={(value) => shortDate.format(new Date(String(value)))} contentStyle={{ background: '#0f172a', border: '1px solid #334155', color: '#fff' }} />
                      <Area dataKey="visits" name="Page views" stroke="#2dd4bf" fill="url(#owner-visits)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
            <section className={panel}>
              <h2 className="text-lg font-bold text-white">Clicks and sign-ins</h2>
              <dl className="mt-3 divide-y divide-white/10 text-sm">
                {linkEvents.map(([kind, label]) => (
                  <div className="flex justify-between gap-3 py-2.5" key={kind}>
                    <dt className="text-secondary-300">{label}</dt><dd className="font-bold text-white">{number.format(countEvent(kind))}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 py-2.5"><dt className="text-secondary-300">Buyer sign-ins</dt><dd>{number.format(countEvent('buyer_sign_in'))}</dd></div>
                <div className="flex justify-between gap-3 py-2.5"><dt className="text-secondary-300">Admin sign-ins</dt><dd>{number.format(countEvent('admin_sign_in'))}</dd></div>
              </dl>
            </section>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <section className={panel}>
              <h2 className="text-lg font-bold text-white">Developer sign-up requests</h2>
              {!data.signups.length ? <p className="mt-4 text-sm text-secondary-300">No requests recorded in this period.</p> : (
                <ul className="mt-3 divide-y divide-white/10">
                  {data.signups.map((signup) => (
                    <li key={signup.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                      <div className="min-w-0"><p className="break-words font-bold text-white">{signup.organization}</p><p className="break-all text-secondary-300">{signup.email}</p></div>
                      <div className="shrink-0 text-right"><p className={signup.workspaceCreated ? 'text-emerald-300' : 'text-amber-200'}>{signup.workspaceCreated ? 'Workspace created' : 'Awaiting workspace setup'}</p><p className="text-secondary-400">{shortDate.format(new Date(signup.created_at))}</p></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className={panel}>
              <h2 className="text-lg font-bold text-white">Recently created accounts</h2>
              {!data.accounts.length ? <p className="mt-4 text-sm text-secondary-300">No accounts created in this period.</p> : (
                <ul className="mt-3 divide-y divide-white/10">
                  {data.accounts.map((account) => (
                    <li key={account.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                      <span className="min-w-0 break-all text-white">{account.email}</span>
                      <span className="shrink-0 text-right text-secondary-300">{account.role === 'BUYER' ? 'Buyer' : account.role === 'PROJECT_ADMIN' ? 'Developer' : 'System admin'} · {shortDate.format(new Date(account.created_at))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className={panel}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-white"><CreditCard size={19} aria-hidden="true" /> Buyer instalments</h2>
                <p className="mt-1 text-sm text-secondary-300">Outstanding amounts on active purchase schedules.</p>
              </div>
              <span className="text-sm font-semibold text-amber-200">{number.format(data.pendingProofs)} payment proofs awaiting review</span>
            </div>
            {!data.due.length ? <p className="mt-4 text-sm text-secondary-300">No instalments are overdue or due in the next seven days.</p> : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-secondary-400"><tr><th className="pb-3">Currency</th><th className="pb-3">Overdue</th><th className="pb-3">Due today through next 7 days</th></tr></thead>
                  <tbody className="divide-y divide-white/10">{data.due.map((row) => (
                    <tr key={row.currency}><th scope="row" className="py-3">{row.currency}</th><td className="py-3 text-amber-200">{money(row.currency,row.overdue)}</td><td className="py-3">{money(row.currency,row.due_this_week)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          <section className={panel}>
            <h2 className="text-lg font-bold text-white">Workspace subscriptions</h2>
            <p className="mt-1 text-sm text-secondary-300">Set a plan, amount and next due date for each developer workspace. Record payments you’ve received here.</p>
            {billingMessage && <p className="mt-3 text-sm text-emerald-300" role="status">{billingMessage}</p>}
            {billingError && <p className="mt-3 text-sm text-red-200" role="alert">{billingError}</p>}
            {form && (
              <form onSubmit={saveSubscription} className="mt-4 grid items-end gap-3 rounded-xl border border-white/10 p-4 sm:grid-cols-2 lg:grid-cols-3">
                <p className="font-bold text-white sm:col-span-2 lg:col-span-3">{data.projects.find((project) => project.id === editId)?.name}</p>
                <label className="grid gap-1 text-sm">Plan<input className={field} required maxLength={80} value={form.plan} onChange={(event) => setForm({ ...form, plan: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Amount<input className={field} type="number" min="0" max="9999999999.99" step="0.01" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Currency<input className={field} maxLength={3} pattern="[A-Za-z]{3}" required value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })} /></label>
                <label className="grid gap-1 text-sm">Billing cycle<select className={field} value={form.billing_cycle} onChange={(event) => setForm({ ...form, billing_cycle: event.target.value === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY' })}><option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option></select></label>
                <label className="grid gap-1 text-sm">Status<select className={field} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Subscription['status'] })}><option value="ACTIVE">Active</option><option value="PAUSED">Paused</option><option value="CANCELED">Canceled</option></select></label>
                <label className="grid gap-1 text-sm">Next due date<input className={field} type="date" required value={form.next_due} onChange={(event) => setForm({ ...form, next_due: event.target.value })} /></label>
                <div className="flex gap-3 sm:col-span-2"><button className={button} type="submit" disabled={saving}>Save subscription</button><button type="button" disabled={saving} onClick={() => setForm(null)} className="px-3 text-sm text-secondary-300">Cancel</button></div>
              </form>
            )}
            {!data.projects.length ? <p className="mt-4 text-sm text-secondary-300">Developer workspaces will appear here when created.</p> : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="text-secondary-400"><tr><th className="pb-3">Workspace</th><th className="pb-3">Plan</th><th className="pb-3">Amount</th><th className="pb-3">Next due</th><th className="pb-3">Status</th><th className="pb-3 text-right">Actions</th></tr></thead>
                  <tbody className="divide-y divide-white/10">
                    {data.projects.map((workspace) => {
                      const sub = workspace.subscription;
                      const overdue = sub?.status === 'ACTIVE' && sub.next_due.slice(0, 10) < data.today;
                      return (
                        <tr key={workspace.id} className="text-secondary-200">
                          <th scope="row" className="py-3 pr-4 text-white">{workspace.name}</th>
                          <td>{sub?.plan || '—'}</td><td>{sub ? money(sub.currency, sub.amount) : '—'}</td>
                          <td className={overdue ? 'text-amber-200' : ''}>{sub ? shortDate.format(new Date(sub.next_due)) : '—'}</td>
                          <td className={overdue ? 'text-amber-200' : ''}>{overdue ? 'Overdue' : sub ? sub.status.toLowerCase() : 'Unconfigured'}</td>
                          <td className="space-x-3 text-right">
                            <button type="button" className="text-primary-300 hover:underline" disabled={saving} onClick={() => editWorkspace(workspace)}>{sub ? 'Edit' : 'Set plan'}</button>
                            {sub?.status === 'ACTIVE' && <button type="button" className="text-primary-300 hover:underline" disabled={saving} onClick={() => void recordPayment(workspace)}>Record payment</button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
