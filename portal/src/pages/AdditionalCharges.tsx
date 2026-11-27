import { useEffect, useState } from 'react';
import { AlertCircle, ArrowDownCircle, CheckCircle2, Clock, Zap } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../lib/utils';
import { EmptyState, money, ScreenHeader, Spinner } from '../components/MobileUI';

const shortDate = (value: any) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const AdditionalCharges = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;
  const [charges, setCharges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!buyerId) {
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        const response = await api.get(`/buyers/${buyerId}/ledger`);
        const entries = Array.isArray(response.data) ? response.data : [];
        const fees = entries.filter((entry: any) => ['FEE', 'PENALTY', 'CHARGE'].includes(entry.entry_type));
        setCharges(
          fees.map((fee: any) => {
            const paid = entries
              .filter((payment: any) => payment.entry_type === 'PAYMENT' && payment.allocation_target_id === fee.id)
              .reduce((sum: number, payment: any) => sum + Number(payment.amount || 0), 0);
            const amount = Number(fee.amount || 0);
            const remaining = Math.max(0, amount - paid);
            let status = remaining === 0 ? 'SETTLED' : paid > 0 ? 'PARTIAL' : 'OUTSTANDING';
            if (!fee.is_verified) status = 'PENDING VERIFICATION';
            return {
              id: fee.id,
              description: fee.description || 'Additional charge',
              type: fee.entry_type,
              amount,
              paid,
              remaining,
              status,
              date: fee.effective_date || fee.created_at,
            };
          })
        );
        setError('');
      } catch (err: any) {
        setError(err.response?.data?.error || err.message || 'Unable to load charges.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [buyerId]);

  const totalSurcharges = charges.reduce((sum, charge) => sum + charge.amount, 0);
  const totalOutstanding = charges.reduce((sum, charge) => sum + charge.remaining, 0);

  if (loading) return <Spinner label="Loading charges..." />;

  return (
    <div className="min-h-screen bg-[#111827] pb-8">
      <ScreenHeader title="Additional Charges" subtitle="Fees, penalties and levies" back />

      <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-[#0f172a] p-4">
        <div>
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Total charges</p>
          <p className="mt-1 text-lg font-black text-white">${money(totalSurcharges)}</p>
        </div>
        <div className="text-right">
          <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Outstanding</p>
          <p className="mt-1 text-lg font-black text-red-400">${money(totalOutstanding)}</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400/10 text-amber-400">
          <Zap size={20} />
        </span>
      </div>

      {error ? (
        <p className="px-6 py-10 text-center text-sm text-red-300">{error}</p>
      ) : !buyerId ? (
        <EmptyState title="No linked profile" text="Your account is not linked to a buyer profile yet. Please contact support." />
      ) : charges.length === 0 ? (
        <EmptyState title="No Additional Charges" text="No non-standard charges, penalties or levies on your account." />
      ) : (
        <div className="px-4 pt-4">
          {charges.map((charge) => {
            const pct = charge.amount ? Math.max(0, Math.min(100, (charge.paid / charge.amount) * 100)) : 0;
            const settled = charge.status === 'SETTLED';
            return (
              <div key={charge.id} className="mb-3.5 flex gap-4 rounded-3xl border border-white/5 bg-white/[0.02] p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5">
                  {settled ? <CheckCircle2 size={24} className="text-emerald-400" /> : <ArrowDownCircle size={24} className="text-red-400" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 flex-1 truncate text-[15px] font-extrabold text-white">{charge.description}</p>
                    <p className="shrink-0 text-base font-black text-white">${money(charge.amount)}</p>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: settled ? '#16a34a' : '#f59e0b' }}
                    />
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        Paid: ${money(charge.paid)} • Rem: ${money(charge.remaining)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-slate-600">
                        <Clock size={10} /> {shortDate(charge.date)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[9px] font-black uppercase',
                        settled
                          ? 'bg-emerald-400/10 text-emerald-300'
                          : charge.status === 'PARTIAL' || charge.status === 'PENDING VERIFICATION'
                            ? 'bg-amber-400/10 text-amber-300'
                            : 'bg-red-400/10 text-red-300'
                      )}
                    >
                      {charge.status}
                    </span>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 border-t border-white/5 pt-2 text-[10px] text-slate-600">
                    <AlertCircle size={11} /> Verified by project administration · ledger immutable
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdditionalCharges;
