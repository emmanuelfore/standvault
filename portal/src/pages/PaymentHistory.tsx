import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Info,
  Plus,
  Receipt,
  X,
  XCircle,
} from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { resolveProofUrl, isImageProofUrl, isPdfProofUrl } from '../lib/proofUrl';
import { computeVerifiedFeePaid, isFeeEntry } from '../lib/ledgerMath';
import { cn } from '../lib/utils';
import { EmptyState, money, ScreenHeader, Spinner } from '../components/MobileUI';

const dateOptions = () => {
  const now = new Date();
  return [
    { label: 'Today', date: now },
    { label: 'End of Last Month', date: new Date(now.getFullYear(), now.getMonth(), 0) },
    { label: 'End of 2025', date: new Date(2025, 11, 31) },
    { label: 'End of 2024', date: new Date(2024, 11, 31) },
  ];
};

const escapeHtml = (value: string) => value.replace(/[&<>"\x27]/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\x27": "&#39;",
}[character] ?? character));

const shortDate = (value: any) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const PaymentHistory = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;
  const [loading, setLoading] = useState(true);
  const [buyer, setBuyer] = useState<any>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [ledger, setLedger] = useState<any[]>([]);
  const [pops, setPops] = useState<any[]>([]);
  const [view, setView] = useState<'STATEMENT' | 'FEES'>('STATEMENT');
  const [showDateModal, setShowDateModal] = useState(false);
  const [asAt, setAsAt] = useState(() => new Date());
  const [selectedProof, setSelectedProof] = useState<any>(null);

  useEffect(() => {
    if (!buyerId) {
      setLoading(false);
      return;
    }
    let mounted = true;
    const load = async () => {
      try {
        const [buyerRes, dashboardRes, ledgerRes, popRes] = await Promise.allSettled([
          api.get(`/buyers/${buyerId}`),
          api.get(`/buyers/${buyerId}/dashboard`),
          api.get(`/buyers/${buyerId}/ledger`),
          api.get(`/buyers/${buyerId}/pop`),
        ]);
        if (!mounted) return;
        if (buyerRes.status === 'fulfilled') setBuyer(buyerRes.value.data);
        if (dashboardRes.status === 'fulfilled') setDashboard(dashboardRes.value.data);
        if (ledgerRes.status === 'fulfilled' && Array.isArray(ledgerRes.value.data)) setLedger(ledgerRes.value.data);
        if (popRes.status === 'fulfilled' && Array.isArray(popRes.value.data)) setPops(popRes.value.data);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [buyerId]);

  const statement = useMemo(() => {
    const limit = new Date(asAt);
    limit.setHours(23, 59, 59, 999);
    const before = (entry: any) => {
      const value = new Date(entry?.effective_date || entry?.payment_date || entry?.created_at);
      return !Number.isNaN(value.getTime()) && value <= limit;
    };

    const relevantLedger = ledger.filter(before);
    const linkedProofs = new Map(pops.filter((proof) => proof.ledger_entry_id).map((proof) => [proof.ledger_entry_id, proof.file_url]));
    const contractValue = Number(
      dashboard?.total_price || Number(buyer?.stand?.size_sqm || 0) * Number(buyer?.stand?.price_per_sqm || 0) || 0
    );

    let totalPaid = 0;
    relevantLedger.forEach((entry) => {
      if (!entry.is_verified) return;
      if (entry.entry_type === 'PAYMENT') totalPaid += Number(entry.amount || 0);
      if (entry.entry_type === 'REVERSAL') totalPaid -= Number(entry.amount || 0);
    });

    const feeEntries = relevantLedger.filter(isFeeEntry);
    const fees = feeEntries.map((fee) => {
      const paid = computeVerifiedFeePaid(relevantLedger, fee.id);
      const amount = Number(fee.amount || 0);
      const remaining = Math.max(0, amount - paid);
      let status = remaining === 0 ? 'SETTLED' : paid > 0 ? 'PARTIAL' : 'OUTSTANDING';
      if (!fee.is_verified) status = 'PENDING VERIFICATION';
      return { ...fee, name: fee.description || 'Additional charge', amount, paid, remaining, status };
    });

    const totalFeeCharges = fees.reduce((sum, fee) => sum + fee.amount, 0);
    const feesPaid = fees.reduce((sum, fee) => sum + fee.paid, 0);
    const outstandingFees = fees.reduce((sum, fee) => sum + fee.remaining, 0);

    const transactions = [
      ...relevantLedger.map((entry) => ({
        id: String(entry.id ?? `ledger-${Math.random()}`),
        sourceType: 'LEDGER' as const,
        isVerified: Boolean(entry.is_verified),
        entry_type: entry.entry_type,
        description: entry.description || (entry.entry_type === 'PAYMENT' ? 'Payment' : 'Charge'),
        amount: Number(entry.amount || 0),
        effective_date: entry.effective_date || entry.created_at,
        payment_method: entry.payment_method,
        reference: entry.reference,
        status: entry.status || (entry.is_verified ? 'VERIFIED' : 'PENDING'),
        proof_url: entry.proof_url || entry.file_url || entry.pop_submissions?.find((proof: { file_url?: string }) => proof.file_url)?.file_url || linkedProofs.get(entry.id),
        isDeposit: Boolean(entry.is_deposit),
      })),
      ...pops.filter((sub) => !sub.ledger_entry_id && before(sub)).map((sub) => ({
        id: String(sub.id ?? `pop-${Math.random()}`),
        sourceType: 'POP' as const,
        isVerified: false,
        entry_type: 'PAYMENT',
        description: sub.notes || 'Proof of Payment Submission',
        amount: Number(sub.amount || 0),
        effective_date: sub.payment_date || sub.created_at,
        payment_method: sub.payment_method,
        reference: sub.reference,
        status: sub.status || 'PENDING',
        proof_url: sub.file_url,
        isDeposit: false,
      })),
    ].sort((a, b) => new Date(b.effective_date).getTime() - new Date(a.effective_date).getTime());

    return {
      contractValue,
      totalPaid,
      fees,
      totalFeeCharges,
      feesPaid,
      outstandingFees,
      balance: contractValue + totalFeeCharges - totalPaid,
      transactions,
    };
  }, [asAt, buyer, dashboard, ledger, pops]);

  const downloadStatement = () => {
    const verifiedLedgerTransactions = statement.transactions.filter(
      (tx) => tx.sourceType === 'LEDGER' && tx.isVerified
    );
    const rows = verifiedLedgerTransactions
      .map(
        (tx) =>
          `<tr><td>${shortDate(tx.effective_date)}</td><td>${escapeHtml(tx.description)}</td><td style="text-align:right">${
            tx.entry_type === 'PAYMENT' ? '' : `$${money(tx.amount, 2)}`
          }</td><td style="text-align:right;color:#16a34a">${
            tx.entry_type === 'PAYMENT' ? `$${money(tx.amount, 2)}` : ''
          }</td></tr>`
      )
      .join('');
    const html = `<html><head><title>Account Statement</title><style>
      body{font-family:Arial,sans-serif;padding:32px;color:#0f172a}
      h1{font-size:20px} table{width:100%;border-collapse:collapse;margin-top:24px}
      th{text-align:left;background:#f1f5f9;padding:10px;font-size:11px;text-transform:uppercase}
      td{padding:10px;border-bottom:1px solid #e2e8f0;font-size:12px}
      .total{font-weight:bold;font-size:16px;color:#0d9488}
    </style></head><body>
      <h1>StandVault — Account Statement</h1>
      <p>Statement as at ${asAt.toLocaleDateString()}</p>
      <p>Contract value: $${money(statement.contractValue, 2)} · Paid: $${money(statement.totalPaid, 2)}</p>
      <p class="total">Closing balance: $${money(statement.balance, 2)}</p>
      <table><thead><tr><th>Date</th><th>Description</th><th>Debit</th><th>Credit</th></tr></thead><tbody>${rows}</tbody></table>
    </body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `standvault-statement-${asAt.toISOString().slice(0, 10)}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadProof = async (proof: any) => {
    const url = resolveProofUrl(proof?.proof_url || proof?.file_url);
    if (url) window.open(url, '_blank', 'noopener');
  };

  if (loading) return <Spinner label="Loading your statement..." />;

  const proofUrl = selectedProof ? resolveProofUrl(selectedProof.proof_url || selectedProof.file_url) : '';

  return (
    <div className="min-h-screen bg-[#111827]">
      <ScreenHeader
        title="Account Statement"
        subtitle={asAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
        back
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadStatement}
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white"
              aria-label="Download statement"
            >
              <Download size={19} />
            </button>
            <Link
              to="/pop-upload"
              className="grid h-9 w-9 place-items-center rounded-xl border border-teal-500/20 bg-teal-500/20 text-teal-300"
              aria-label="Submit proof of payment"
            >
              <Plus size={19} />
            </Link>
          </div>
        }
      />

      <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-2xl border border-white/5 bg-[#0f172a] p-3">
        {view === 'STATEMENT' ? (
          <>
            <div className="flex-1">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Price</p>
              <p className="mt-0.5 text-sm font-black text-white">${money(statement.contractValue, 2)}</p>
            </div>
            <div className="flex-1">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Paid</p>
              <p className="mt-0.5 text-sm font-black text-emerald-400">${money(statement.totalPaid, 2)}</p>
            </div>
            <div className="flex-1">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Balance</p>
              <p className="mt-0.5 text-sm font-black text-indigo-400">${money(statement.balance, 2)}</p>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Total fees</p>
              <p className="mt-0.5 text-sm font-black text-white">${money(statement.totalFeeCharges, 2)}</p>
            </div>
            <div className="flex-1">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Fees paid</p>
              <p className="mt-0.5 text-sm font-black text-emerald-400">${money(statement.feesPaid, 2)}</p>
            </div>
            <div className="flex-1">
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Outstanding</p>
              <p className="mt-0.5 text-sm font-black text-red-400">${money(statement.outstandingFees, 2)}</p>
            </div>
          </>
        )}
        <button
          type="button"
          onClick={() => setShowDateModal(true)}
          className="ml-2 grid h-9 w-9 place-items-center rounded-lg bg-white/[0.03] text-slate-400"
          aria-label="Select statement date"
        >
          <Clock size={14} />
        </button>
      </div>

      <div className="mx-4 mt-2 flex rounded-xl bg-white/[0.03] p-1">
        {(['STATEMENT', 'FEES'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setView(tab)}
            className={cn(
              'flex-1 rounded-lg py-2 text-xs font-extrabold transition',
              view === tab ? 'border border-white/10 bg-[#0f172a] text-white' : 'text-slate-600'
            )}
          >
            {tab === 'STATEMENT' ? 'Transactions' : 'Fee Status'}
          </button>
        ))}
      </div>

      <div className="px-4 pb-24 pt-3">
        {view === 'STATEMENT' ? (
          statement.transactions.length === 0 ? (
            <EmptyState title="No Transactions" text="Your ledger and payment proofs will appear here." />
          ) : (
            statement.transactions.map((tx) => {
              const isPayment = tx.entry_type === 'PAYMENT' || tx.sourceType === 'POP';
              const isPending = ['PENDING', 'PENDING VERIFICATION'].includes(tx.status);
              const isRejected = tx.status === 'REJECTED';
              const proof = resolveProofUrl(tx.proof_url);
              return (
                <div
                  key={tx.id}
                  className={cn(
                    'mb-3.5 flex gap-4 rounded-3xl border p-4',
                    isRejected ? 'border-red-500/15 bg-red-500/[0.03] opacity-75' : 'border-white/5 bg-white/[0.02]'
                  )}
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5">
                    {isRejected ? (
                      <XCircle size={24} color="#ef4444" />
                    ) : isPayment ? (
                      <ArrowUpCircle size={24} color={isPending ? '#f59e0b' : '#22c55e'} />
                    ) : (
                      <ArrowDownCircle size={24} color="#ef4444" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={cn('min-w-0 flex-1 truncate text-[15px] font-extrabold', isRejected ? 'text-slate-400' : 'text-white')}>
                        {tx.isDeposit ? 'Deposit Paid' : tx.description}
                      </p>
                      <p
                        className={cn(
                          'shrink-0 text-base font-black',
                          isRejected
                            ? 'text-red-400/80 line-through'
                            : isPayment
                              ? isPending
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                              : 'text-red-400'
                        )}
                      >
                        {isRejected ? `$${money(tx.amount, 2)}` : `${isPayment ? '+' : '-'}$${money(tx.amount, 2)}`}
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-500">{shortDate(tx.effective_date)}</span>
                        {tx.payment_method && (
                          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[9px] font-bold text-slate-400">
                            {String(tx.payment_method).replaceAll('_', ' ')}
                          </span>
                        )}
                        {tx.reference && (
                          <span className="rounded-md bg-white/5 px-2 py-0.5 text-[9px] font-bold text-slate-300">
                            Ref: {tx.reference}
                          </span>
                        )}
                      </div>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-black uppercase',
                          isPending
                            ? 'bg-amber-400/10 text-amber-300'
                            : isRejected
                              ? 'bg-red-400/10 text-red-300'
                              : 'bg-emerald-400/10 text-emerald-300'
                        )}
                      >
                        {isPending ? <Clock size={10} /> : isRejected ? <XCircle size={10} /> : <CheckCircle2 size={10} />}
                        {isPending ? 'PENDING' : isRejected ? 'REJECTED' : 'VERIFIED'}
                      </span>
                    </div>
                    {proof && (
                      <button
                        type="button"
                        onClick={() => setSelectedProof(tx)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-500/10 px-2.5 py-1.5 text-[11px] font-bold text-teal-300"
                      >
                        <Receipt size={14} /> View POP / Download
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )
        ) : statement.fees.length === 0 ? (
          <EmptyState title="No Additional Fees" text="Any project fees or penalties will be listed here." />
        ) : (
          statement.fees.map((fee) => {
            const pct = fee.amount ? Math.max(0, Math.min(100, (fee.paid / fee.amount) * 100)) : 0;
            const settled = fee.status === 'SETTLED';
            return (
              <div key={fee.id} className="mb-3.5 flex gap-4 rounded-3xl border border-white/5 bg-white/[0.02] p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5">
                  <ArrowDownCircle size={24} color={settled ? '#16a34a' : '#dc2626'} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 flex-1 truncate text-[15px] font-extrabold text-white">{fee.name}</p>
                    <p className="shrink-0 text-base font-black text-white">${money(fee.amount, 2)}</p>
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
                        Paid: ${money(fee.paid, 2)} • Rem: ${money(fee.remaining, 2)}
                      </p>
                      <p className="mt-0.5 text-[10px] font-bold text-slate-600">{shortDate(fee.effective_date || fee.created_at)}</p>
                    </div>
                    <span
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[9px] font-black uppercase',
                        settled
                          ? 'bg-emerald-400/10 text-emerald-300'
                          : fee.status === 'PARTIAL' || fee.status === 'PENDING VERIFICATION'
                            ? 'bg-amber-400/10 text-amber-300'
                            : 'bg-red-400/10 text-red-300'
                      )}
                    >
                      {fee.status}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {showDateModal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 px-6">
          <div className="w-full max-w-[380px] rounded-3xl border border-white/10 bg-[#0f172a] p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-white">Select Statement Date</h3>
                <p className="mt-1 text-xs text-slate-500">Balances will be calculated as of this date.</p>
              </div>
              <button type="button" onClick={() => setShowDateModal(false)} className="text-slate-500">
                <X size={20} />
              </button>
            </div>
            <div className="flex flex-col gap-2">
              {dateOptions().map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => {
                    setAsAt(option.date);
                    setShowDateModal(false);
                  }}
                  className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] p-3.5 text-left"
                >
                  <span className="text-sm font-bold text-white">{option.label}</span>
                  <span className="text-xs font-semibold text-slate-500">{option.date.toLocaleDateString()}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {selectedProof && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/80 px-6">
          <div className="w-full max-w-[380px] overflow-hidden rounded-3xl border border-white/10 bg-[#0f172a]">
            <div className="flex items-start justify-between gap-3 p-5">
              <div>
                <h3 className="text-lg font-black text-white">Proof of Payment</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  ${money(selectedProof.amount, 2)} · {shortDate(selectedProof.effective_date)}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedProof(null)} className="text-slate-500">
                <XCircle size={22} />
              </button>
            </div>
            <div className="mx-5 grid min-h-[220px] place-items-center overflow-hidden rounded-2xl bg-black/30">
              {proofUrl && isImageProofUrl(proofUrl) ? (
                <img src={proofUrl} alt="Proof of payment" className="max-h-[320px] w-full object-contain" />
              ) : proofUrl && isPdfProofUrl(proofUrl) ? (
                <a href={proofUrl} target="_blank" rel="noreferrer" className="p-8 text-center text-sm font-bold text-teal-300">
                  <Eye size={24} className="mx-auto mb-2" /> Tap to open PDF proof
                </a>
              ) : (
                <Info size={36} className="text-slate-700" />
              )}
            </div>
            <div className="p-5">
              <button
                type="button"
                onClick={() => downloadProof(selectedProof)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3.5 text-sm font-black text-white"
              >
                <Download size={17} /> Download Proof
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentHistory;
