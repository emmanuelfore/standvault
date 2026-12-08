import AttachPaymentProof from '../components/AttachPaymentProof';
import { formatMoney } from '../lib/utils';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle, ChevronDown, CreditCard, DollarSign, Download, Eye, FileText, Receipt, Search, Wallet, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import api from '../lib/api';
import { useProject } from '../contexts/ProjectContext';
import TablePagination from '../components/TablePagination';
import { usePagination } from '../hooks/usePagination';
import { cn } from '../lib/utils';
import { resolveProofUrl, isImageProofUrl } from '../lib/proofUrl';

interface PaymentRow {
  id: string;
  amount: string | number;
  description: string;
  effective_date: string;
  is_verified: boolean;
  payment_method?: string;
  reference?: string;
  buyer: {
    id: string;
    first_name: string;
    last_name: string;
    stand?: { stand_number: string };
    user?: { email?: string };
  };
  proof_url?: string;
  pop_submissions?: Array<{ file_url?: string }>;
  allocation_type?: string;
}

interface BuyerRow {
  id: string;
  first_name: string;
  last_name: string;
  payment_status: string;
  arrears_status: boolean;
  user?: { email?: string };
  stand?: {
    stand_number?: string;
    size_sqm?: string | number;
    price_per_sqm?: string | number;
  };
}

type PaymentReportTab = 'transactions' | 'outstanding' | 'methods';

const reportTabs: Array<{ id: PaymentReportTab; label: string; icon: typeof FileText }> = [
  { id: 'transactions', label: 'Transactions & Reconciliation', icon: Receipt },
  { id: 'outstanding', label: 'Outstanding', icon: AlertTriangle },
  { id: 'methods', label: 'Methods & Dates', icon: CreditCard },
];

const SearchableSelect = ({
  value,
  onChange,
  options,
  placeholder,
  allLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string; hint?: string }>;
  placeholder: string;
  allLabel: string;
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value);
  const filtered = options.filter((o) =>
    `${o.label} ${o.hint || ''}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setQuery('');
          setOpen((v) => !v);
        }}
        className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-2.5 pl-10 pr-8 text-left focus:outline-none focus:ring-2 focus:ring-primary-600/50 truncate"
      >
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500 pointer-events-none" size={18} />
        <span className={cn('block truncate', value ? 'text-white' : 'text-secondary-500')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary-500 pointer-events-none" />
      </button>
      {value && (
        <button
          type="button"
          aria-label="Clear filter"
          onClick={() => onChange('')}
          className="absolute right-8 top-1/2 -translate-y-1/2 text-secondary-500 hover:text-white transition-colors"
        >
          <X size={14} />
        </button>
      )}
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-[100] mt-2 w-full min-w-56 rounded-xl border border-white/10 bg-secondary-900 shadow-2xl overflow-hidden">
            <div className="p-2 border-b border-white/10">
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type to search..."
                className="w-full bg-secondary-950/70 border border-white/10 rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600/50"
              />
            </div>
            <div className="max-h-56 overflow-y-auto p-1">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className={cn(
                  'w-full text-left px-3 py-2 rounded-lg text-sm transition-all',
                  !value ? 'bg-primary-600 text-white font-bold' : 'text-secondary-300 hover:bg-white/5'
                )}
              >
                {allLabel}
              </button>
              {filtered.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-lg text-sm transition-all',
                    o.value === value ? 'bg-primary-600 text-white font-bold' : 'text-secondary-300 hover:bg-white/5'
                  )}
                >
                  <span className="block truncate">{o.label}</span>
                  {o.hint && <span className="block text-[11px] opacity-70 truncate">{o.hint}</span>}
                </button>
              ))}
              {filtered.length === 0 && (
                <p className="px-3 py-4 text-xs text-secondary-500 italic">No matches. Keep typing or clear the search.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

const Payments = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const missingProofOnly = searchParams.get("proof") === "missing";
  const { selectedProject, can } = useProject();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [buyers, setBuyers] = useState<BuyerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [standNumber, setStandNumber] = useState('');
  const [startDate, setStartDate] = useState(searchParams.get('start_date') || '');
  const [endDate, setEndDate] = useState(searchParams.get('end_date') || '');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [allocationType, setAllocationType] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('');
  const [activeTab, setActiveTab] = useState<PaymentReportTab>('transactions');
  useEffect(() => { if (missingProofOnly) setActiveTab('transactions'); }, [missingProofOnly]);
  const [selectedProofPayment, setSelectedProofPayment] = useState<PaymentRow | null>(null);

  const getProofUrl = (payment: PaymentRow) => resolveProofUrl(payment.proof_url || payment.pop_submissions?.[0]?.file_url);
  const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString() : '-';
  const reportDate = new Date().toISOString().split('T')[0];
  const selectedProjectName = selectedProject?.name || 'project';
  const currentPeriodLabel = `${startDate || 'Project start'} to ${endDate || 'Today'}`;

  const downloadProof = (payment: PaymentRow) => {
    const proofUrl = getProofUrl(payment);
    if (!proofUrl) return;

    const link = document.createElement('a');
    link.href = proofUrl;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.download = `proof_${payment.buyer?.first_name ?? 'buyer'}_${payment.buyer?.last_name ?? ''}_${payment.id}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const fetchPayments = useCallback(async () => {
    if (!selectedProject) {
      setPayments([]);
      setBuyers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [paymentRes, buyerRes] = await Promise.all([
        api.get(`/projects/${selectedProject.id}/payments`),
        api.get(`/projects/${selectedProject.id}/buyers`),
      ]);
      setPayments(paymentRes.data);
      setBuyers(buyerRes.data);
    } catch (err) {
      console.error('Failed to fetch payments', err);
      setPayments([]);
      setBuyers([]);
    } finally {
      setLoading(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const filteredPayments = useMemo(() => {
    return payments.filter((payment) => {
      if (!payment?.buyer) return false;
      const fullName = `${payment.buyer.first_name ?? ''} ${payment.buyer.last_name ?? ''}`.toLowerCase();
      const paymentDate = new Date(payment.effective_date);

      if (name && !fullName.includes(name.toLowerCase())) return false;
      if (standNumber && !(payment.buyer.stand?.stand_number || '').toLowerCase().includes(standNumber.toLowerCase())) return false;
      if (startDate && paymentDate < new Date(`${startDate}T00:00:00`)) return false;
      if (endDate && paymentDate > new Date(`${endDate}T23:59:59.999`)) return false;
      if (paymentMethod === '__UNSPECIFIED__') {
        if (payment.payment_method) return false;
      } else if (paymentMethod && payment.payment_method !== paymentMethod) return false;
      if (allocationType && payment.allocation_type !== allocationType) return false;
      if (missingProofOnly && (payment.proof_url || payment.pop_submissions?.length)) return false;
      if (verificationFilter === 'VERIFIED' && !payment.is_verified) return false;
      if (verificationFilter === 'PENDING' && payment.is_verified) return false;

      return true;
    });
  }, [payments, name, standNumber, startDate, endDate, paymentMethod, allocationType, verificationFilter, missingProofOnly]);

  const filteredBuyers = useMemo(() => {
    return buyers.filter((buyer) => {
      const fullName = `${buyer.first_name} ${buyer.last_name}`.toLowerCase();
      if (name && !fullName.includes(name.toLowerCase())) return false;
      if (standNumber && !(buyer.stand?.stand_number || '').toLowerCase().includes(standNumber.toLowerCase())) return false;
      return true;
    });
  }, [buyers, name, standNumber]);

  const buyerPaymentTotals = useMemo(() => {
    return payments.reduce<Record<string, { collected: number; verified: number; verifiedStand: number; pending: number; lastPayment?: string }>>((acc, payment) => {
      const buyerId = payment.buyer?.id;
      if (!buyerId) return acc;
      const amount = Number(payment.amount || 0);
      if (!acc[buyerId]) acc[buyerId] = { collected: 0, verified: 0, verifiedStand: 0, pending: 0 };
      acc[buyerId].collected += amount;
      if (payment.is_verified) {
        acc[buyerId].verified += amount;
        if (payment.allocation_type !== 'FEE') {
          acc[buyerId].verifiedStand += amount;
        }
      } else {
        acc[buyerId].pending += amount;
      }
      if (!acc[buyerId].lastPayment || new Date(payment.effective_date) > new Date(acc[buyerId].lastPayment || payment.effective_date)) {
        acc[buyerId].lastPayment = payment.effective_date;
      }
      return acc;
    }, {});
  }, [payments]);

  const outstandingRows = useMemo(() => {
    return filteredBuyers.map((buyer) => {
      const totals = buyerPaymentTotals[buyer.id] || { collected: 0, verified: 0, verifiedStand: 0, pending: 0 };
      const contractValue = Number(buyer.stand?.size_sqm || 0) * Number(buyer.stand?.price_per_sqm || 0);
      const estimatedOutstanding = Math.max(contractValue - totals.verifiedStand, 0);
      return { buyer, ...totals, contractValue, estimatedOutstanding };
    }).sort((a, b) => Number(b.buyer.arrears_status) - Number(a.buyer.arrears_status) || b.estimatedOutstanding - a.estimatedOutstanding);
  }, [buyerPaymentTotals, filteredBuyers]);

  const methodSummary = useMemo(() => {
    const summary = filteredPayments.reduce<Record<string, { count: number; total: number; verified: number; pending: number }>>((acc, payment) => {
      const method = payment.payment_method || 'UNSPECIFIED';
      const amount = Number(payment.amount || 0);
      if (!acc[method]) acc[method] = { count: 0, total: 0, verified: 0, pending: 0 };
      acc[method].count += 1;
      acc[method].total += amount;
      if (payment.is_verified) acc[method].verified += amount;
      else acc[method].pending += amount;
      return acc;
    }, {});

    return Object.entries(summary)
      .map(([method, values]) => ({ method, ...values }))
      .sort((a, b) => b.total - a.total);
  }, [filteredPayments]);

  const dateSummary = useMemo(() => {
    const summary = filteredPayments.reduce<Record<string, { count: number; total: number }>>((acc, payment) => {
      const date = new Date(payment.effective_date).toISOString().split('T')[0];
      if (!acc[date]) acc[date] = { count: 0, total: 0 };
      acc[date].count += 1;
      acc[date].total += Number(payment.amount || 0);
      return acc;
    }, {});

    return Object.entries(summary)
      .map(([date, values]) => ({ date, ...values }))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [filteredPayments]);

  const {
    currentPage,
    pageSize,
    paginatedItems: paginatedPayments,
    rangeEnd,
    rangeStart,
    totalItems,
    totalPages,
    setCurrentPage,
    setPageSize,
  } = usePagination(filteredPayments, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [endDate, name, setCurrentPage, standNumber, startDate, paymentMethod, allocationType, verificationFilter, missingProofOnly]);

  const purchaserOptions = useMemo(() => {
    const seen = new Map<string, { value: string; label: string; hint?: string }>();
    for (const buyer of buyers) {
      const fullName = `${buyer.first_name} ${buyer.last_name}`.trim();
      if (!fullName || seen.has(fullName)) continue;
      seen.set(fullName, {
        value: fullName,
        label: fullName,
        hint: buyer.stand?.stand_number ? `Stand ${buyer.stand.stand_number}` : buyer.user?.email || undefined,
      });
    }
    return Array.from(seen.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [buyers]);

  const standOptions = useMemo(() => {
    const stands = new Set<string>();
    for (const buyer of buyers) {
      if (buyer.stand?.stand_number) stands.add(buyer.stand.stand_number);
    }
    for (const payment of payments) {
      if (payment.buyer?.stand?.stand_number) stands.add(payment.buyer.stand.stand_number);
    }
    return Array.from(stands)
      .sort()
      .map((stand) => ({ value: stand, label: `Stand ${stand}` }));
  }, [buyers, payments]);

  const transactionExportRows = filteredPayments.map((payment) => {
    const proofUrl = resolveProofUrl(payment.proof_url || payment.pop_submissions?.[0]?.file_url);
    return {
      Date: formatDate(payment.effective_date),
      Purchaser: `${payment.buyer?.first_name ?? ''} ${payment.buyer?.last_name ?? ''}`,
      Stand: payment.buyer?.stand?.stand_number || '',
      Description: payment.description,
      Type: payment.allocation_type === 'FEE' ? 'Fee' : 'Property',
      Reference: payment.reference || '-',
      Amount: Number(payment.amount || 0),
      Method: payment.payment_method || '-',
      Status: payment.is_verified ? 'Verified' : 'Pending',
      'Proof Attached': proofUrl ? 'Yes' : 'No',
      'Proof URL': proofUrl || '-',
    };
  });

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const registerSheet = XLSX.utils.aoa_to_sheet([
      ['StandVault — Transactions & Reconciliation'],
      ['Project', selectedProjectName],
      ['Reporting Period', currentPeriodLabel],
      ['Generated', new Date().toLocaleString()],
      ['Transactions', filteredPayments.length],
      ['Collected', totalAmount],
      ['Verified Collected', verifiedAmount],
      ['Pending Verification', pendingAmount],
      [],
    ]);
    XLSX.utils.sheet_add_json(registerSheet, transactionExportRows, { origin: -1 });
    // Turn proof URLs into clickable hyperlinks (header sits below the meta block).
    const registerRange = XLSX.utils.decode_range(registerSheet['!ref'] || 'A1');
    let headerRowIndex = -1;
    let proofCol = -1;
    for (let r = registerRange.s.r; r <= registerRange.e.r; r++) {
      for (let c = registerRange.s.c; c <= registerRange.e.c; c++) {
        const cell = registerSheet[XLSX.utils.encode_cell({ r, c })];
        if (cell && String(cell.v) === 'Proof URL') {
          headerRowIndex = r;
          proofCol = c;
          break;
        }
      }
      if (headerRowIndex >= 0) break;
    }
    if (proofCol >= 0) {
      for (let r = headerRowIndex + 1; r <= registerRange.e.r; r++) {
        const addr = XLSX.utils.encode_cell({ r, c: proofCol });
        const cell = registerSheet[addr];
        if (cell && typeof cell.v === 'string' && cell.v.startsWith('http')) {
          cell.l = { Target: cell.v };
        }
      }
    }
    XLSX.utils.book_append_sheet(wb, registerSheet, 'Transactions & Reconciliation');
    registerSheet['!cols'] = [
      { wch: 12 }, { wch: 24 }, { wch: 14 }, { wch: 42 }, { wch: 12 },
      { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 60 },
    ];
    XLSX.writeFile(wb, `transactions_reconciliation_${selectedProjectName}_${reportDate}.xlsx`);
  };

  const totalAmount = useMemo(
    () => filteredPayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
    [filteredPayments]
  );
  const verifiedAmount = useMemo(
    () => filteredPayments.filter((payment) => payment.is_verified).reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
    [filteredPayments]
  );
  const pendingAmount = totalAmount - verifiedAmount;
  const estimatedOutstandingTotal = useMemo(
    () => outstandingRows.reduce((sum, row) => sum + row.estimatedOutstanding, 0),
    [outstandingRows]
  );

  if (!selectedProject) {
    return (
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Payments Reporting Hub</h1>
          <p className="text-secondary-400 mt-1">Collection, outstanding, method, date, and reconciliation reports.</p>
        </div>
        <div className="glass rounded-2xl p-12 text-center border border-white/10">
          <p className="text-lg font-bold">Select a project from the top bar to continue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Payments Reporting Hub</h1>
          <p className="text-secondary-400 mt-1">Collection, outstanding, method, date, and reconciliation reports for {selectedProject?.name || 'the selected project'}.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportExcel} disabled={!filteredPayments.length} className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 rounded-xl font-bold transition-all disabled:opacity-50">
            <Download size={16} />
            Download Report
          </button>
        </div>
      </div>

      <div className="relative z-30 glass rounded-2xl p-6 grid grid-cols-1 md:grid-cols-4 xl:grid-cols-7 gap-x-4 gap-y-5">
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">Purchaser</label>
          <SearchableSelect
            value={name}
            onChange={setName}
            placeholder="Filter by purchaser name"
            allLabel="All purchasers"
            options={purchaserOptions}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">Stand</label>
          <SearchableSelect
            value={standNumber}
            onChange={setStandNumber}
            placeholder="Filter by stand number"
            allLabel="All stands"
            options={standOptions}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">Start date</label>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500" size={18} />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
              className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">End date</label>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500" size={18} />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
              className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 md:col-span-2 xl:col-span-1">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">Method</label>
          <div className="relative">
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-2.5 px-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50 text-white"
          >
            <option value="">All Payment Methods</option>
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="ZIPIT">ZIPIT</option>
            <option value="BANK_DEPOSIT">Bank Deposit</option>
            <option value="RTGS">RTGS</option>
            <option value="ECOCASH">EcoCash</option>
            <option value="__UNSPECIFIED__">Unspecified</option>
          </select>
          </div>
        </div>
        <div className="flex flex-col gap-1.5 md:col-span-2 xl:col-span-1">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">Payment type</label>
          <div className="relative">
          <select
            value={allocationType}
            onChange={(e) => setAllocationType(e.target.value)}
            className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-2.5 px-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50 text-white"
          >
            <option value="">All Payment Types</option>
            <option value="STAND">Property Instalment</option>
            <option value="FEE">Fee Payment</option>
          </select>
          </div>
        </div>
        <div className="flex flex-col gap-1.5 md:col-span-2 xl:col-span-1">
          <label className="text-[10px] font-black uppercase tracking-[0.18em] text-secondary-500">Verification</label>
          <div className="relative">
          <select
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value)}
            className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-2.5 px-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50 text-white"
          >
            <option value="">All Verification</option>
            <option value="VERIFIED">Verified Only</option>
            <option value="PENDING">Pending Only</option>
          </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass p-5 rounded-2xl border-l-4 border-primary-500">
          <div className="flex items-center justify-between">
            <p className="text-secondary-400 text-xs font-bold uppercase tracking-wider">Collected</p>
            <DollarSign size={18} className="text-primary-400" />
          </div>
          <h3 className="text-2xl font-bold mt-1">{formatMoney(totalAmount)}</h3>
          <p className="text-xs text-secondary-500 mt-1">{filteredPayments.length} payment records</p>
        </div>
        <div className="glass p-5 rounded-2xl border-l-4 border-emerald-500">
          <div className="flex items-center justify-between">
            <p className="text-secondary-400 text-xs font-bold uppercase tracking-wider">Verified</p>
            <CheckCircle size={18} className="text-emerald-400" />
          </div>
          <h3 className="text-2xl font-bold mt-1 text-emerald-400">{formatMoney(verifiedAmount)}</h3>
          <p className="text-xs text-secondary-500 mt-1">Ready for reconciliation</p>
        </div>
        <div className="glass p-5 rounded-2xl border-l-4 border-amber-500">
          <div className="flex items-center justify-between">
            <p className="text-secondary-400 text-xs font-bold uppercase tracking-wider">Pending</p>
            <AlertTriangle size={18} className="text-amber-400" />
          </div>
          <h3 className="text-2xl font-bold mt-1 text-amber-400">{formatMoney(pendingAmount)}</h3>
          <p className="text-xs text-secondary-500 mt-1">Needs proof or approval</p>
        </div>
        <div className="glass p-5 rounded-2xl border-l-4 border-rose-500">
          <div className="flex items-center justify-between">
            <p className="text-secondary-400 text-xs font-bold uppercase tracking-wider">Est. Principal Balance</p>
            <Wallet size={18} className="text-rose-400" />
          </div>
          <h3 className="text-2xl font-bold mt-1 text-rose-400">{formatMoney(estimatedOutstandingTotal)}</h3>
          <p className="text-xs text-secondary-500 mt-1">Stand principal less verified property payments</p>
        </div>
      </div>

      <div className="glass rounded-2xl p-2 flex flex-wrap gap-2">
        {reportTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all",
              activeTab === tab.id ? "bg-primary-600 text-white" : "text-secondary-400 hover:bg-white/10 hover:text-white"
            )}
          >
            <tab.icon size={16} />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'transactions' && (
      <div className="glass rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 bg-white/5 flex items-center justify-between">
          <div>
            <h2 className="font-black">Transactions & Reconciliation</h2>
            <p className="text-xs text-secondary-400 mt-1">One combined register for payment capture, bank matching, proof status, verification, and ledger review.</p>
          <label className="mt-3 inline-flex items-center gap-2 text-sm text-secondary-300">
            <input type="checkbox" checked={missingProofOnly} onChange={(event) => {
              const checked = event.target.checked;
              setSearchParams((current) => {
                const next = new URLSearchParams(current);
                if (checked) next.set("proof", "missing"); else next.delete("proof");
                return next;
              });
            }} />
            Only payments missing proof
          </label>
          </div>
          <span className="text-xs font-bold text-secondary-400">{currentPeriodLabel}</span>
        </div>
        <div>
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-white/5 text-secondary-400 text-xs font-bold uppercase tracking-wider">
                <th className="px-4 py-4 border-b border-white/10 w-[9%]">Date</th>
                <th className="px-4 py-4 border-b border-white/10 w-[18%]">Purchaser</th>
                <th className="px-4 py-4 border-b border-white/10 w-[25%]">Payment Details</th>
                <th className="px-4 py-4 border-b border-white/10 w-[13%]">Method</th>
                <th className="px-4 py-4 border-b border-white/10 w-[13%]">Reconciliation</th>
                <th className="px-4 py-4 border-b border-white/10 text-right w-[10%]">Amount</th>
                <th className="px-4 py-4 border-b border-white/10 w-[12%]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                Array(6).fill(0).map((_, index) => (
                  <tr key={index} className="animate-pulse">
                    <td colSpan={7} className="px-4 py-4"><div className="h-4 bg-white/10 rounded w-full"></div></td>
                  </tr>
                ))
              ) : paginatedPayments.map((payment) => (
                <tr key={payment.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-4 py-4 text-xs text-secondary-400">{formatDate(payment.effective_date)}</td>
                  <td className="px-4 py-4">
                    <p className="font-semibold text-sm leading-tight truncate">{payment.buyer?.first_name ?? '—'} {payment.buyer?.last_name ?? ''}</p>
                    <p className="text-[11px] text-secondary-500 mt-1">Stand {payment.buyer?.stand?.stand_number || '-'}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-sm text-secondary-200 leading-tight line-clamp-2">{payment.description}</p>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className={cn(
                        "px-2 py-1 text-[10px] font-black uppercase tracking-wider rounded-md border",
                        payment.allocation_type === 'FEE' 
                          ? "bg-amber-500/10 text-amber-500 border-amber-500/20" 
                          : "bg-blue-500/10 text-blue-500 border-blue-500/20"
                      )}>
                        {payment.allocation_type === 'FEE' ? 'Fee' : 'Property'}
                      </span>
                      <span className="font-mono text-[10px] text-secondary-400 truncate max-w-full">Ref: {payment.reference || '-'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    {payment.payment_method ? (
                      <span className="px-2 py-1 text-[11px] rounded-full bg-white/5 text-secondary-300 border border-white/10">{payment.payment_method.replaceAll('_', ' ')}</span>
                    ) : (
                      <span className="text-secondary-600 text-xs">-</span>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col gap-1">
                      <span className={cn("text-[11px] font-bold", payment.is_verified ? "text-emerald-400" : "text-amber-400")}>{payment.is_verified ? 'Verified' : 'Pending'}</span>
                      <span className={cn("text-[11px] font-bold", getProofUrl(payment) ? "text-emerald-400" : "text-rose-400")}>{getProofUrl(payment) ? 'Proof attached' : 'Proof missing'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right font-bold text-sm">{formatMoney(Number(payment.amount || 0))}</td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col gap-2">
                      <button
                        onClick={() => payment.buyer?.id && navigate(`/buyers/${payment.buyer.id}`)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-secondary-300 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                        title="Open profile"
                      >
                        <Eye size={13} />
                        Profile
                      </button>
                      <button
                        onClick={() => payment.buyer?.id && navigate(`/buyers/${payment.buyer.id}?tab=ledger`)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-primary-400 hover:bg-primary-500/10 rounded-lg transition-all"
                        title="Open statement"
                      >
                        <FileText size={13} />
                        Statement
                      </button>
                      {getProofUrl(payment) ? (
                        <button
                          onClick={() => setSelectedProofPayment(payment)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-all"
                          title="View proof of payment"
                        >
                          <Receipt size={13} />
                          Proof
                        </button>
                      ) : can('payments:record') && selectedProject && !payment.proof_url && !payment.pop_submissions?.length ? (
                        <AttachPaymentProof
                          projectId={selectedProject.id}
                          paymentId={payment.id}
                          onAttached={(proof) => setPayments((rows) => rows.map((row) => row.id === payment.id
                            ? { ...row, pop_submissions: [proof] } : row))}
                        />
                      ) : <span className="text-xs text-secondary-400">Proof unavailable</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && filteredPayments.length === 0 && (
          <div className="p-12 text-center text-secondary-500">No payments found for the selected filters.</div>
        )}
      </div>
      )}

      {activeTab === 'outstanding' && (
        <div className="glass rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 bg-white/5">
            <h2 className="font-black">Collected vs Outstanding</h2>
            <p className="text-xs text-secondary-400 mt-1">Account-level view of verified property collections, pending verification, estimated stand principal balances (excluding fees &amp; interest), and arrears status.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-white/5 text-secondary-400 text-xs font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4">Purchaser</th>
                  <th className="px-6 py-4">Stand</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Stand Principal</th>
                  <th className="px-6 py-4 text-right">Verified Property Paid</th>
                  <th className="px-6 py-4 text-right">Pending</th>
                  <th className="px-6 py-4 text-right">Est. Principal Balance</th>
                  <th className="px-6 py-4">Last Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {outstandingRows.map((row) => (
                  <tr key={row.buyer.id} onClick={() => navigate(`/buyers/${row.buyer.id}?tab=ledger`)} className="hover:bg-white/5 cursor-pointer">
                    <td className="px-6 py-4">
                      <p className="font-semibold">{row.buyer.first_name} {row.buyer.last_name}</p>
                      <p className="text-xs text-secondary-500">{row.buyer.user?.email || '-'}</p>
                    </td>
                    <td className="px-6 py-4">{row.buyer.stand?.stand_number || '-'}</td>
                    <td className="px-6 py-4">
                      <span className={cn("px-2 py-1 rounded-md border text-[10px] font-black uppercase", row.buyer.arrears_status ? "bg-rose-500/10 text-rose-400 border-rose-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20")}>
                        {row.buyer.arrears_status ? 'In Arrears' : row.buyer.payment_status?.replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">{formatMoney(row.contractValue)}</td>
                    <td className="px-6 py-4 text-right text-emerald-400 font-bold">{formatMoney(row.verifiedStand)}</td>
                    <td className="px-6 py-4 text-right text-amber-400">{formatMoney(row.pending)}</td>
                    <td className="px-6 py-4 text-right font-black text-rose-400">{formatMoney(row.estimatedOutstanding)}</td>
                    <td className="px-6 py-4 text-secondary-400">{formatDate(row.lastPayment)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'methods' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="glass rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 bg-white/5">
              <h2 className="font-black">Payment Methods</h2>
              <p className="text-xs text-secondary-400 mt-1">Breakdown by method for cash-up and bank channel reconciliation.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-white/5 text-secondary-400 text-xs font-bold uppercase tracking-wider">
                  <tr><th className="px-6 py-4">Method</th><th className="px-6 py-4">Count</th><th className="px-6 py-4 text-right">Verified</th><th className="px-6 py-4 text-right">Pending</th><th className="px-6 py-4 text-right">Total</th></tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {methodSummary.map((row) => (
                    <tr key={row.method}><td className="px-6 py-4 font-bold">{row.method}</td><td className="px-6 py-4">{row.count}</td><td className="px-6 py-4 text-right text-emerald-400">{formatMoney(row.verified)}</td><td className="px-6 py-4 text-right text-amber-400">{formatMoney(row.pending)}</td><td className="px-6 py-4 text-right font-black">{formatMoney(row.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="glass rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 bg-white/5">
              <h2 className="font-black">Daily Collections</h2>
              <p className="text-xs text-secondary-400 mt-1">Date-based totals for receipts and daily close-off review.</p>
            </div>
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left">
                <thead className="bg-white/5 text-secondary-400 text-xs font-bold uppercase tracking-wider sticky top-0">
                  <tr><th className="px-6 py-4">Date</th><th className="px-6 py-4">Payments</th><th className="px-6 py-4 text-right">Collected</th></tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {dateSummary.map((row) => (
                    <tr key={row.date}><td className="px-6 py-4 font-bold">{formatDate(row.date)}</td><td className="px-6 py-4">{row.count}</td><td className="px-6 py-4 text-right font-black">{formatMoney(row.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'transactions' && (
        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          totalPages={totalPages}
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      )}
      {selectedProofPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-secondary-950/80 backdrop-blur-sm" onClick={() => setSelectedProofPayment(null)} />
          <div className="glass w-full max-w-3xl rounded-[2rem] border border-white/10 overflow-hidden relative z-10 shadow-2xl">
            <div className="p-6 border-b border-white/10 flex items-center justify-between bg-white/5">
              <div>
                <h3 className="text-xl font-black">Proof of Payment</h3>
                <p className="text-sm text-secondary-400 mt-1">
                  {selectedProofPayment.buyer.first_name} {selectedProofPayment.buyer.last_name} - ${Number(selectedProofPayment.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <button
                onClick={() => setSelectedProofPayment(null)}
                className="p-2 rounded-xl text-secondary-400 hover:text-white hover:bg-white/10 transition-all"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              <div className="h-[60vh] rounded-2xl bg-black/30 border border-white/10 overflow-hidden flex items-center justify-center">
                {isImageProofUrl(getProofUrl(selectedProofPayment)) ? (
                  <img
                    src={getProofUrl(selectedProofPayment)}
                    alt="Proof of payment"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : getProofUrl(selectedProofPayment) ? (
                  <iframe
                    src={getProofUrl(selectedProofPayment)}
                    title="Proof of payment"
                    className="w-full h-full border-0 bg-white"
                  />
                ) : (
                  <div className="px-6 text-center text-secondary-400">
                    This proof was saved as a phone-only file path and cannot be opened from admin. Ask the purchaser to re-upload it.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-3 mt-5">
                {getProofUrl(selectedProofPayment) && (
                  <a
                    href={getProofUrl(selectedProofPayment)}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-bold transition-all"
                  >
                    Open in New Tab
                  </a>
                )}
                <button
                  onClick={() => downloadProof(selectedProofPayment)}
                  disabled={!getProofUrl(selectedProofPayment)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold transition-all"
                >
                  <Download size={16} />
                  Download
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Payments;
