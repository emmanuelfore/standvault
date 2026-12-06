import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightCircle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Upload,
  X,
} from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { resolveProofUrl, isImageProofUrl, isPdfProofUrl } from '../lib/proofUrl';
import { computeVerifiedFeePaid, isFeeEntry } from '../lib/ledgerMath';
import { cn } from '../lib/utils';
import { Field, inputClass, Label, money, ScreenHeader, StatusChip } from '../components/MobileUI';

const PAYMENT_METHODS = [
  { id: 'CASH', label: 'Cash' },
  { id: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { id: 'ZIPIT', label: 'ZIPIT' },
  { id: 'BANK_DEPOSIT', label: 'Bank Deposit' },
  { id: 'RTGS', label: 'RTGS' },
  { id: 'ECOCASH', label: 'EcoCash' },
];

const today = () => new Date().toISOString().slice(0, 10);

const PopUpload = () => {
  const { user } = useAuth();
  const buyerId = user?.buyerId;
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(today);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [allocation, setAllocation] = useState<'STAND' | 'FEE'>('STAND');
  const [fees, setFees] = useState<any[]>([]);
  const [selectedFeeId, setSelectedFeeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(true);

  const fetchSubmissions = async (id?: string | null) => {
    if (!id) {
      setSubmissionsLoading(false);
      return;
    }
    try {
      const response = await api.get(`/buyers/${id}/pop`);
      setSubmissions(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error('Failed to fetch submissions', err);
    } finally {
      setSubmissionsLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions(buyerId);
  }, [buyerId]);

  useEffect(() => {
    if (!buyerId) return;
    let mounted = true;
    api
      .get(`/buyers/${buyerId}/ledger`)
      .then((response) => {
        if (!mounted || !Array.isArray(response.data)) return;
        const entries = response.data;
        const unpaidFees = entries
          .filter((entry: any) => entry.is_verified && isFeeEntry(entry))
          .map((fee: any) => {
            const paid = computeVerifiedFeePaid(entries, fee.id);
            const amount = Number(fee.amount || 0);
            const remaining = Math.max(0, amount - paid);
            return { ...fee, amount, paid, remaining };
          })
          .filter((fee: any) => fee.remaining > 0);
        setFees(unpaidFees);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [buyerId]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const pickFile = (picked?: File | null) => {
    if (!picked) return;
    if (picked.size > 5 * 1024 * 1024) {
      setError('File must be 5MB or smaller (PDF, JPG, PNG, HEIC).');
      return;
    }
    setError('');
    setFile(picked);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(picked.type.startsWith('image/') ? URL.createObjectURL(picked) : '');
  };

  const handleDownload = async (sub: any) => {
    const url = resolveProofUrl(sub.file_url);
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('fetch failed');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const ext = (url.split('.').pop()?.split(/[?#]/)[0] || 'bin').slice(0, 8);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `proof-${String(sub.id ?? 'payment').slice(0, 8)}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedAmount = Number(amount);
    const parsedDate = date ? new Date(date) : null;
    if (!buyerId) {
      setError('Your account is not linked to a buyer profile yet. Please contact support.');
      return;
    }
    if (!file) {
      setError('Please choose a proof document to upload.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid payment amount greater than zero.');
      return;
    }
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      setError('Please choose a valid payment date.');
      return;
    }
    if (allocation === 'FEE' && !selectedFeeId) {
      setError('Please select which fee this payment is for.');
      return;
    }
    if (paymentMethod !== 'CASH' && !reference.trim()) {
      setError('A transaction reference number is required for non-cash payments.');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await api.post('/upload', formData);
      const fileUrl = uploadRes.data?.url;
      if (!fileUrl) throw new Error('Upload did not return a file URL. Please try again.');

      const selectedFee = fees.find((fee) => fee.id === selectedFeeId);
      await api.post(`/buyers/${buyerId}/pop`, {
        amount: parsedAmount,
        payment_date: parsedDate.toISOString(),
        file_url: fileUrl,
        payment_method: paymentMethod,
        reference_number: reference.trim(),
        notes: allocation === 'FEE' ? `For Fee: ${selectedFee?.description || selectedFeeId}` : 'Installment Payment',
        allocation_type: allocation,
        ...(allocation === 'FEE' ? { allocation_target_id: selectedFeeId } : {}),
      });

      setSuccess(true);
      setAmount('');
      setReference('');
      setFile(null);
      setPreview('');
      setAllocation('STAND');
      setSelectedFeeId(null);
      fetchSubmissions(buyerId);
    } catch (err: any) {
      console.error('Failed to submit PoP', err);
      setError(err.response?.data?.error || err.response?.data?.message || err.message || 'Submission failed');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#111827] px-8 text-center">
        <div className="mb-6 grid h-24 w-24 place-items-center rounded-full border-4 border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
          <CheckCircle2 size={48} />
        </div>
        <h2 className="text-2xl font-black text-white">Proof Submitted!</h2>
        <p className="mt-2 max-w-[300px] text-sm leading-5 text-slate-400">
          Your proof of payment has been queued for verification. You will be notified once an administrator approves it.
        </p>
        <Link
          to="/payments"
          className="mt-8 w-full max-w-[300px] rounded-2xl bg-teal-600 py-4 text-sm font-black text-white"
        >
          View Statement
        </Link>
        <button
          type="button"
          onClick={() => setSuccess(false)}
          className="mt-3 text-sm font-bold text-slate-500"
        >
          Submit another payment
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="min-h-screen bg-[#111827] pb-32">
      <ScreenHeader title="Submit Proof" subtitle="Upload a photo of your payment receipt" back />

      {error && (
        <p className="mx-6 mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-center text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="px-6 pt-6">
        <Field>
          <Label>Amount Paid ($)</Label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 1500.00"
            className={inputClass}
          />
        </Field>

        <Field>
          <Label>Payment Method</Label>
          <div className="flex flex-wrap gap-2.5">
            {PAYMENT_METHODS.map((method) => (
              <button
                key={method.id}
                type="button"
                onClick={() => setPaymentMethod(method.id)}
                className={cn(
                  'rounded-xl border px-3.5 py-2 text-[11px] font-black uppercase tracking-wide transition',
                  paymentMethod === method.id
                    ? 'border-teal-400/40 bg-teal-500/15 text-teal-300'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-500'
                )}
              >
                {method.label}
              </button>
            ))}
          </div>
        </Field>

        <Field>
          <Label>What is this payment for?</Label>
          <div className="flex rounded-[20px] border border-white/5 bg-white/[0.03] p-1">
            {(['STAND', 'FEE'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setAllocation(option)}
                className={cn(
                  'flex-1 rounded-2xl py-3 text-sm font-bold transition',
                  allocation === option ? 'border border-white/10 bg-[#0f172a] text-white' : 'text-slate-600'
                )}
              >
                {option === 'STAND' ? 'Installment' : 'Specific Fee'}
              </button>
            ))}
          </div>
        </Field>

        {allocation === 'FEE' && (
          <Field>
            <Label>Select Fee</Label>
            <div className="flex flex-col gap-2">
              {fees.length === 0 ? (
                <p className="text-xs text-slate-500">No unpaid fees found in your ledger.</p>
              ) : (
                fees.map((fee) => (
                  <button
                    key={fee.id}
                    type="button"
                    onClick={() => setSelectedFeeId(fee.id)}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left',
                      selectedFeeId === fee.id
                        ? 'border-teal-400/40 bg-teal-500/10'
                        : 'border-white/5 bg-white/[0.02]'
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-white">{fee.description}</span>
                      <span className="text-xs font-semibold text-slate-400">
                        ${money(fee.remaining, 2)} remaining
                        {fee.paid > 0 ? ` of $${money(fee.amount, 2)}` : ''}
                      </span>
                    </span>
                    {selectedFeeId === fee.id && <Check size={18} className="shrink-0 text-teal-400" />}
                  </button>
                ))
              )}
            </div>
          </Field>
        )}

        <Field>
          <Label>Image Evidence</Label>
          {file ? (
            <div className="relative overflow-hidden rounded-3xl border border-white/10">
              {preview ? (
                <img src={preview} alt="Proof preview" className="max-h-72 w-full object-cover" />
              ) : (
                <div className="flex min-h-40 items-center justify-center bg-white/[0.03]">
                  <FileText size={48} className="text-slate-600" />
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setPreview('');
                }}
                className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"
                aria-label="Remove proof"
              >
                <X size={17} />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-8">
              <Upload size={32} className="text-teal-500" />
              <span className="text-sm font-bold text-white">Select payment receipt</span>
              <span className="text-[11px] text-slate-500">PDF, JPG or PNG · max 5MB</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,image/*"
                className="hidden"
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )}
          <div className="mt-3 flex gap-3">
            <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] py-3 text-xs font-bold text-slate-400">
              <Camera size={17} className="text-teal-600" /> Take Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] py-3 text-xs font-bold text-slate-400">
              <ImageIcon size={17} className="text-teal-600" /> Upload File
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.heic,.heif,image/*"
                className="hidden"
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </Field>

        <Field>
          <Label>Payment Date</Label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>

        <Field>
          <Label>Transaction Reference {paymentMethod === 'CASH' ? '(Optional)' : '(Required)'}</Label>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Bank ref, Trans ID..."
            className={inputClass}
          />
        </Field>
      </div>

      <div className="fixed bottom-[84px] left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 border-t border-white/5 bg-[#111827] px-6 py-4 sm:max-w-2xl lg:static lg:mx-auto lg:max-w-xl lg:translate-x-0 lg:border-0">
        <button
          type="submit"
          disabled={loading || !file || !amount}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 py-4 text-[15px] font-black text-white disabled:opacity-40"
        >
          {loading ? 'Submitting...' : 'Submit Proof of Payment'}
          {!loading && <ArrowRightCircle size={20} />}
        </button>
      </div>

      <div className="px-6 pt-6">
        <h2 className="mb-4 text-lg font-black text-white">Your Submissions</h2>
        {!submissionsLoading && submissions.length === 0 && (
          <p className="text-xs text-slate-500">Your uploaded proofs will appear here for preview and download.</p>
        )}
        {submissions.map((sub) => {
          const url = resolveProofUrl(sub.file_url);
          const created = sub.created_at ? new Date(sub.created_at) : null;
          return (
            <div key={String(sub.id)} className="mb-3 rounded-3xl border border-white/5 bg-white/[0.02] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-black text-white">${money(sub.amount)}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {created && !Number.isNaN(created.getTime()) ? created.toLocaleDateString() : '—'}
                    {sub.reference_number ? ` · Ref ${sub.reference_number}` : ''}
                  </p>
                </div>
                <StatusChip status={sub.status || 'PENDING'} />
              </div>
              {url && isImageProofUrl(url) && (
                <a href={url} target="_blank" rel="noreferrer" className="mt-4 block overflow-hidden rounded-2xl">
                  <img src={url} alt="Proof of payment" className="max-h-56 w-full object-cover" loading="lazy" />
                </a>
              )}
              {url && isPdfProofUrl(url) && (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm font-bold text-white"
                >
                  <FileText size={22} className="text-red-400" /> View PDF proof
                </a>
              )}
              {sub.status === 'REJECTED' && sub.rejection_reason && (
                <p className="mt-3 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
                  Rejected: {sub.rejection_reason}
                </p>
              )}
              {url && (
                <div className="mt-4 flex gap-3">
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-white"
                  >
                    <Eye size={15} /> Preview
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDownload(sub)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-xs font-black text-white"
                  >
                    <Download size={15} /> Download
                  </button>
                </div>
              )}
              {!url && (
                <p className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
                  <Clock size={12} /> Proof file unavailable — please re-upload.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </form>
  );
};

export default PopUpload;
