import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CalendarDays,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Home,
  PlusCircle,
  TrendingUp,
  User,
} from 'lucide-react';
import api from '../lib/api';
import { computeFeeRemaining, isFeeEntry } from '../lib/ledgerMath';
import { useAuth } from '../contexts/AuthContext';
import { Card, LinkRow, LogoutButton, money, SectionTitle, Spinner } from '../components/MobileUI';

const formatNextPaymentDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const date = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' });
};

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const buyerId = user?.buyerId;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [ledger, setLedger] = useState<any[] | null>(null);
  const [pops, setPops] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!buyerId) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const config = { signal: controller.signal };
    const loadOptional = (url: string, onData: (items: any[]) => void) => {
      void api.get(url, config).then(({ data }) => {
        if (!controller.signal.aborted && Array.isArray(data)) onData(data);
      }).catch(() => { /* These panels can load independently of the balance. */ });
    };

    setLoading(true);
    setError('');
    setLedger(null);
    setPops([]);
    setUnread(0);
    void api.get('/buyers/' + buyerId + '/dashboard', config).then(({ data }) => {
      if (!controller.signal.aborted) setData(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setError(error.response?.data?.error || 'Unable to load your dashboard.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    loadOptional('/buyers/' + buyerId + '/ledger', setLedger);
    loadOptional('/buyers/' + buyerId + '/pop', setPops);
    loadOptional('/notifications/mine', (items) => setUnread(items.filter((item) => !item.is_read).length));

    return () => controller.abort();
  }, [buyerId]);

  if (loading) return <Spinner label="Getting things ready..." />;

  const totalPaid = Number(data?.total_paid || 0);
  const totalPrice = Number(data?.total_price || 0);
  const outstanding = Number(data?.outstanding || 0);
  const progress = Number.isFinite(Number(data?.progress_pct)) ? Math.max(0, Math.min(100, Number(data.progress_pct))) : 0;
  const remaining = outstanding;

  const unpaidFees = ledger?.reduce((sum, entry) => {
    if (!isFeeEntry(entry)) return sum;
    return sum + computeFeeRemaining(ledger, entry);
  }, 0) ?? null;

  const pendingPops = pops.filter((pop: any) => pop.status === 'PENDING').length;
  const hasArrears = data?.balance_status === 'ARREARS';
  const firstName = data?.first_name || user?.email?.split('@')[0] || 'there';
  const projectName = data?.project_name;
  const standNumber = data?.stand_number;

  if (!data) {
    return (
      <div className="px-5 pt-10">
        <Card>
          <AlertCircle size={28} className="mb-4 text-red-400" />
          <p className="font-black text-white">{error || 'No dashboard data available.'}</p>
          <p className="mt-2 text-sm text-slate-400">Please try again or contact support if this persists.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 w-full rounded-xl bg-teal-600 py-3 text-sm font-black text-white"
          >
            Retry
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#111827] pb-8">
      <header className="flex items-start justify-between px-5 pt-14 pb-6 lg:px-9 lg:pt-9">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Property Dashboard</p>
          <h1 className="mt-1 text-[28px] font-black tracking-tight text-white">{firstName}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/notifications')}
            className="relative grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-400"
            aria-label="Notifications"
          >
            <Bell size={20} />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full border-2 border-[#111827] bg-red-500 px-1 text-[8px] font-black text-white">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-400"
            aria-label="My profile"
          >
            <User size={20} />
          </button>
          <LogoutButton />
        </div>
      </header>

      <div className="px-5 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-x-7 lg:px-9">
        <div className="contents lg:block">
          <Card className="mb-6 rounded-[32px] border-white/[0.08] p-7 shadow-[0_20px_45px_rgba(15,118,110,0.15)]">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">Outstanding balance</p>
              <span
                className={`rounded-lg px-2.5 py-1 text-[9px] font-black uppercase tracking-wider ${
                  hasArrears ? 'bg-red-400/15 text-red-300' : 'bg-emerald-400/15 text-emerald-300'
                }`}
              >
                {hasArrears ? 'In arrears' : 'Current'}
              </span>
            </div>
            <p className={`mb-6 text-[38px] font-black leading-none tracking-tight ${hasArrears ? 'text-red-400' : 'text-emerald-400'}`}>
              ${money(outstanding, 2)}
            </p>

            <div className="mb-3.5 h-2.5 w-full overflow-hidden rounded-full bg-white/5">
              <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <div className="mb-6 flex items-center justify-between gap-3">
              <p className="text-xs font-black text-teal-300">{progress}% Complete</p>
              <p className="text-[11px] font-semibold text-slate-600">Total: ${money(totalPrice)}</p>
            </div>

            <div className="flex items-start justify-between gap-4 border-t border-white/5 pt-5">
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Total paid</p>
                <p className="mt-1 text-[15px] font-black text-white">${money(totalPaid)}</p>
              </div>
              <div className="text-right">
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Remaining</p>
                <p className="mt-1 text-[15px] font-black text-indigo-400">${money(remaining)}</p>
              </div>
            </div>
          </Card>

          <div className="mb-6 grid grid-cols-2 gap-4">
            <Link to="/payments" className="rounded-3xl border border-white/[0.05] bg-white/[0.03] p-5">
              <span className="mb-3 grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/10 text-emerald-400">
                <TrendingUp size={18} />
              </span>
              <span className="block text-xs font-bold text-slate-400">Collection</span>
              <span className="mt-1 block text-lg font-black text-white">${money(totalPaid)}</span>
            </Link>
            <Link to="/charges" className="rounded-3xl border border-white/[0.05] bg-white/[0.03] p-5">
              <span className="mb-3 grid h-9 w-9 place-items-center rounded-xl bg-amber-400/10 text-amber-400">
                <AlertCircle size={18} />
              </span>
              <span className="block text-xs font-bold text-slate-400">Unpaid Fees</span>
              <span className="mt-1 block text-lg font-black text-white">{unpaidFees === null ? '—' : '$' + money(unpaidFees)}</span>
            </Link>
          </div>

        </div>

        <div className="contents lg:block">
          <div className="mb-8">
            <Link
              to="/pop-upload"
              className="flex items-center gap-5 rounded-3xl bg-teal-600 p-6 shadow-[0_10px_25px_rgba(15,118,110,0.3)] active:scale-[0.99] transition"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20 text-white">
                <PlusCircle size={26} />
              </span>
              <span>
                <span className="block text-[17px] font-black text-white">Submit Proof of Payment</span>
                <span className="mt-0.5 block text-[11px] font-semibold text-teal-50/80">Notify office of a new transfer</span>
              </span>
            </Link>
            {pendingPops > 0 && (
              <p className="mt-3 flex items-center gap-2 text-[11px] font-bold text-amber-300">
                <Clock size={14} />
                {pendingPops} proof{pendingPops > 1 ? 's' : ''} awaiting verification
              </p>
            )}
          </div>

          {data.next_payment_date && data.next_payment_date !== 'N/A' && (
            <button
              type="button"
              onClick={() => navigate('/schedule')}
              className="mb-8 flex w-full items-center justify-between gap-4 rounded-3xl border border-white/[0.06] bg-white/[0.03] p-5 text-left"
            >
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">Next instalment due</p>
                <p className="mt-1 text-[15px] font-black text-white">
                  {formatNextPaymentDate(data.next_payment_date)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-base font-black text-white">${money(data.next_payment_amount)}</p>
                <p className="mt-1 flex items-center justify-end gap-1 text-[9px] font-black uppercase tracking-wider text-teal-500">
                  View plan <ChevronRight size={12} />
                </p>
              </div>
            </button>
          )}

          <div className="mb-4">
            <SectionTitle>Account Services</SectionTitle>
          </div>
          <div className="mb-8 flex flex-col gap-3">
            <LinkRow
              to="/schedule"
              icon={<CalendarDays size={24} className="text-indigo-400" />}
              title="Payment Plan"
              subtitle="Upcoming instalments & schedule"
              iconClass="bg-indigo-400/10"
            />
            <LinkRow
              to="/payments"
              icon={<CreditCard size={24} className="text-teal-500" />}
              title="Transaction Ledger"
              subtitle="History of all payments & charges"
            />
            <LinkRow
              to="/documents"
              icon={<FileText size={24} className="text-emerald-400" />}
              title="Official Documents"
              subtitle="Agreements, Titles & Statements"
              iconClass="bg-emerald-400/10"
            />
            <LinkRow
              to="/profile"
              icon={<User size={24} className="text-teal-500" />}
              title="My Profile"
              subtitle="Update personal info & password"
            />
          </div>

        </div>

        {(projectName || standNumber) && (
          <p className="flex items-center justify-center gap-2 text-center text-[11px] font-semibold text-slate-500 lg:col-span-2 lg:justify-start">
            <Home size={14} />
            {projectName ? `${projectName} • ` : ''}STAND {standNumber}
          </p>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
