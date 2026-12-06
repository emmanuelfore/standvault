import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../lib/utils';
import { Card, EmptyState, money, ScreenHeader, Spinner } from '../components/MobileUI';

const shortDate = (value: any) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
};

const parseDueDateLocalStart = (value: any): Date | null => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

const PaymentSchedule = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;
  const [periods, setPeriods] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSchedule = useCallback(async () => {
    if (!buyerId) {
      setPeriods([]);
      setError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/buyers/${buyerId}/schedule`);
      setPeriods(Array.isArray(response.data?.periods) ? response.data.periods : []);
    } catch (err: any) {
      if (err?.response?.status === 404) {
        setPeriods([]);
        setError('');
      } else {
        setPeriods([]);
        setError(err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Unable to load your payment plan.');
      }
    } finally {
      setLoading(false);
    }
  }, [buyerId]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  if (loading) return <Spinner label="Loading your payment plan..." />;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const completed = periods.filter((period) => {
    const paid = Number(period.paid_amount || period.amount_paid || 0);
    return period.status === 'PAID' || paid >= Number(period.total_expected || 0);
  }).length;

  return (
    <div className="min-h-screen bg-[#111827] pb-8">
      <ScreenHeader title="Payment Plan" subtitle={`${periods.length} instalments`} back />

      {error ? (
        <div className="px-4 pt-6">
          <Card>
            <AlertCircle size={28} className="mb-3 text-red-400" />
            <p className="font-black text-white">Unable to load payment plan</p>
            <p className="mt-1 text-sm text-slate-400">{error}</p>
            <button
              type="button"
              onClick={() => void loadSchedule()}
              className="mt-5 w-full rounded-xl bg-teal-600 py-3 text-sm font-black text-white"
            >
              Retry
            </button>
          </Card>
        </div>
      ) : (
        <>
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
                const dueDate = parseDueDateLocalStart(period.due_date);
                const overdue = paid < due && Boolean(dueDate && dueDate < startOfToday);
                const status =
                  period.status === 'PAID' || paid >= due
                    ? 'PAID'
                    : overdue
                      ? 'OVERDUE'
                      : period.status === 'PARTIAL'
                        ? 'PARTIAL'
                        : 'PENDING';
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
                        Paid ${money(paid, 2)} of ${money(due, 2)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-black text-white">${money(due, 2)}</p>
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
        </>
      )}
    </div>
  );
};

export default PaymentSchedule;
