import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../lib/utils';
import { EmptyState, money, ScreenHeader, Spinner } from '../components/MobileUI';

const shortDate = (value: any) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const PaymentSchedule = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;
  const [periods, setPeriods] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!buyerId) {
      setLoading(false);
      return;
    }
    api
      .get(`/buyers/${buyerId}`)
      .then((response) => {
        const schedules = Array.isArray(response.data?.schedules) ? response.data.schedules : [];
        const active = schedules.find((schedule: any) => schedule.status === 'ACTIVE') || schedules[0];
        setPeriods(Array.isArray(active?.periods) ? active.periods : []);
      })
      .catch(() => setPeriods([]))
      .finally(() => setLoading(false));
  }, [buyerId]);

  if (loading) return <Spinner label="Loading your payment plan..." />;

  const completed = periods.filter((period) => {
    const paid = Number(period.paid_amount || period.amount_paid || 0);
    return paid >= Number(period.total_expected || 0);
  }).length;

  return (
    <div className="min-h-screen bg-[#111827] pb-8">
      <ScreenHeader title="Payment Plan" subtitle={`${periods.length} instalments`} back />

      <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-[#0f172a] p-4">
        <div>
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Terms</p>
          <p className="mt-1 text-lg font-black text-white">{periods.length}</p>
        </div>
        <div className="h-9 w-px bg-white/10" />
        <div className="flex-1 text-right">
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Completed</p>
          <p className="mt-1 text-lg font-black text-teal-400">
            {completed} / {periods.length}
          </p>
        </div>
      </div>

      {periods.length === 0 ? (
        <EmptyState title="No Payment Plan" text="Your instalment schedule will appear here once it has been issued." />
      ) : (
        <div className="px-4 pt-4">
          {periods.map((period) => {
            const due = Number(period.total_expected || 0);
            const paid = Number(period.paid_amount || period.amount_paid || 0);
            const overdue = paid < due && new Date(period.due_date) < new Date();
            const status = period.status === 'PAID' || paid >= due ? 'PAID' : overdue ? 'OVERDUE' : period.status === 'PARTIAL' ? 'PARTIAL' : 'PENDING';
            return (
              <div
                key={period.period_number}
                className={cn(
                  'mb-3 flex items-center justify-between gap-3 rounded-2xl border p-4',
                  status === 'OVERDUE' ? 'border-red-400/20 bg-red-400/[0.06]' : 'border-white/5 bg-white/[0.02]'
                )}
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Period {String(period.period_number).padStart(2, '0')}
                  </p>
                  <p className="mt-1 text-sm font-black text-white">{shortDate(period.due_date)}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    Paid ${money(paid)} of ${money(due)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-base font-black text-white">${money(due)}</p>
                  <span
                    className={cn(
                      'mt-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-black uppercase',
                      status === 'PAID'
                        ? 'bg-emerald-400/10 text-emerald-300'
                        : status === 'OVERDUE'
                          ? 'bg-red-400/10 text-red-300'
                          : status === 'PARTIAL'
                            ? 'bg-amber-400/10 text-amber-300'
                            : 'bg-white/5 text-slate-500'
                    )}
                  >
                    {status === 'PAID' && <CheckCircle2 size={10} />}
                    {status === 'OVERDUE' && <AlertCircle size={10} />}
                    {status === 'PENDING' && <Clock size={10} />}
                    {status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PaymentSchedule;
