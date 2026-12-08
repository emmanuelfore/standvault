import { useState, useEffect, useMemo } from 'react';
import TablePagination from '../components/TablePagination';
import { usePagination } from '../hooks/usePagination';
import { 
  ClipboardCheck, 
  CheckCircle2, 
  XCircle, 
  Eye, 
  Calendar, 
  User, 
  FileText,
  DollarSign,
  Download,
  Loader2,
  Search,
  ExternalLink
} from 'lucide-react';
import { cn } from '../lib/utils';
import api from '../lib/api';
import { resolveProofUrl as getReachableProofUrl } from '../lib/proofUrl';
import { useProject } from '../contexts/ProjectContext';
import { useNavigate } from 'react-router-dom';

interface PoPSubmission {
  id: string;
  buyer_id: string;
  buyer_name: string;
  stand_number: string;
  amount: number;
  date_submitted: string;
  date_submitted_date: string;
  date_submitted_time: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  file_url: string;
  rejection_count: number;
  payment_method?: string;
  reference_number?: string;
}

const isPdfUrl = (url: string) => /\.pdf(?:[?#].*)?$/i.test(url);

const isLocalDeviceProof = (value?: string) => {
  if (!value) return false;

  try {
    const parsed = JSON.parse(value);
    return typeof parsed?.uri === 'string' && parsed.uri.startsWith('file://');
  } catch {
    return value.startsWith('file://');
  }
};

const validateProofBeforeApproval = async (submissionId: string) => {
  try {
    await api.get(`/pop/${submissionId}/proof-status`);
    return '';
  } catch (err: any) {
    return (
      err.response?.data?.error ||
      err.response?.data?.message ||
      'Unable to verify the proof file. Ask the purchaser to re-upload it.'
    );
  }
};

const ProofPreview = ({ url }: { url?: string }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const proofUrl = getReachableProofUrl(url);

  useEffect(() => {
    setImageFailed(false);
  }, [url]);

  if (!proofUrl) {
    if (isLocalDeviceProof(url)) {
      return (
        <div className="flex min-h-[300px] flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-300">
            <FileText size={26} />
          </div>
          <div>
            <p className="font-bold text-white">Proof was not uploaded</p>
            <p className="text-sm text-secondary-500 mt-1">
              This submission saved a phone-only file path. Ask the purchaser to re-upload the proof from the updated app.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="p-12 text-secondary-500 text-sm font-bold">No Image Attached</div>
    );
  }

  if (isPdfUrl(proofUrl)) {
    return (
      <iframe
        src={proofUrl}
        title="Proof of Payment"
        className="h-[420px] w-full border-0 bg-white"
      />
    );
  }

  if (imageFailed) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-secondary-400">
          <FileText size={26} />
        </div>
        <div>
          <p className="font-bold text-white">Preview unavailable</p>
          <p className="text-sm text-secondary-500 mt-1">Open the proof in a new tab to view or download it.</p>
        </div>
        <a
          href={proofUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold transition-colors"
        >
          <ExternalLink size={14} />
          Open Proof
        </a>
      </div>
    );
  }

  return (
    <img
      src={proofUrl}
      alt="Proof of Payment"
      className="max-h-[420px] max-w-full object-contain"
      onError={() => setImageFailed(true)}
    />
  );
};

const PopQueue = () => {
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState<PoPSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubmission, setSelectedSubmission] = useState<PoPSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingAction, setProcessingAction] = useState<'approve' | 'approve-open' | 'reject' | null>(null);
  const { selectedProject, can } = useProject();
  const isProcessing = processingAction !== null;

  const fetchQueue = async () => {
    if (!selectedProject) {
      setSubmissions([]);
      setSelectedSubmission(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await api.get(`/projects/${selectedProject.id}/pop/queue`);
      const list = Array.isArray(response.data) ? response.data : [];
      const mapped = list.filter((s: any) => s?.buyer).map((s: any) => {
        const created = s.created_at ? new Date(s.created_at) : null;
        const validDate = created && !Number.isNaN(created.getTime());
        const amount = Number(s.amount);
        return {
          id: s.id,
          buyer_id: s.buyer.id,
          buyer_name: `${s.buyer.first_name ?? ''} ${s.buyer.last_name ?? ''}`.trim() || 'Unknown buyer',
          stand_number: s.buyer.stand?.stand_number ?? '—',
          amount: Number.isFinite(amount) ? amount : 0,
          date_submitted: validDate ? created.toLocaleString() : '—',
          date_submitted_date: validDate ? created.toLocaleDateString() : '—',
          date_submitted_time: validDate ? created.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
          status: s.status,
          file_url: s.file_url,
          rejection_count: s.rejection_count || 0,
          payment_method: s.payment_method,
          reference_number: s.reference_number
        };
      });
      setSubmissions(mapped);
    } catch (err) {
      console.error('Failed to fetch PoP queue', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredSubmissions = useMemo(() => {
    return submissions.filter(s => 
      s.buyer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.stand_number.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [submissions, searchTerm]);

  const {
    currentPage,
    pageSize,
    paginatedItems: paginatedSubmissions,
    rangeEnd,
    rangeStart,
    totalItems,
    totalPages,
    setCurrentPage,
    setPageSize,
  } = usePagination(filteredSubmissions, 8);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, setCurrentPage]);

  useEffect(() => {
    fetchQueue();
  }, [selectedProject]);

  useEffect(() => {
    if (loading) return;

    if (filteredSubmissions.length === 0) {
      if (selectedSubmission) {
        setSelectedSubmission(null);
        setRejectReason('');
      }
      return;
    }

    const selectedIsVisible = selectedSubmission
      ? filteredSubmissions.some((submission) => submission.id === selectedSubmission.id)
      : false;

    if (!selectedIsVisible) {
      setSelectedSubmission(filteredSubmissions[0]);
      setRejectReason('');
    }
  }, [filteredSubmissions, loading, selectedSubmission?.id]);

  const handleApprove = async (submission: PoPSubmission, openStatement = false) => {
    setProcessingAction(openStatement ? 'approve-open' : 'approve');
    try {
      const proofError = await validateProofBeforeApproval(submission.id);
      if (proofError) {
        alert(proofError);
        return;
      }

      await api.post(`/pop/${submission.id}/approve`);
      window.dispatchEvent(new Event("project-actions:changed"));
      setSubmissions(prev => prev.filter(s => s.id !== submission.id));
      setSelectedSubmission(null);
      if (openStatement) {
        navigate(`/buyers/${submission.buyer_id}?tab=ledger`);
      }
    } catch (err: any) {
      console.error('Failed to approve PoP', err);
      alert(err.response?.data?.error || err.response?.data?.message || 'Failed to approve PoP');
    } finally {
      setProcessingAction(null);
    }
  };

  const handleReject = async (id: string) => {
    if (!rejectReason) return;
    setProcessingAction('reject');
    try {
      await api.post(`/pop/${id}/reject`, { reason: rejectReason });
      window.dispatchEvent(new Event("project-actions:changed"));
      setSubmissions(prev => prev.filter(s => s.id !== id));
      setSelectedSubmission(null);
      setRejectReason('');
    } catch (err: any) {
      console.error('Failed to reject PoP', err);
      alert(err.response?.data?.error || err.response?.data?.message || 'Failed to reject PoP');
    } finally {
      setProcessingAction(null);
    }
  };

  if (!selectedProject) {
    return (
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Proof of Payment Queue</h1>
          <p className="text-secondary-400 mt-1">Review and approve proof of payment submissions from purchasers.</p>
        </div>
        <div className="glass rounded-3xl p-12 text-center border border-white/10">
          <p className="text-lg font-bold">Select a project from the top bar to continue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Proof of Payment Queue</h1>
          <p className="text-secondary-400 mt-1">Review and approve proof of payment submissions from purchasers.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500" size={16} />
            <input 
              type="text" 
              placeholder="Search by name or stand..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-secondary-950 border border-white/10 rounded-xl py-2 pl-9 pr-4 text-xs font-medium focus:ring-2 focus:ring-primary-600/50 outline-none w-64"
            />
          </div>
          <div className="flex items-center gap-2 px-4 py-2 bg-primary-600/10 text-primary-400 rounded-xl border border-primary-500/20 font-bold">
            <ClipboardCheck size={20} />
            <span>{submissions.length} Pending Actions</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
        <div className="flex flex-col gap-4">
          {loading ? (
            Array(4).fill(0).map((_, i) => (
              <div key={i} className="h-24 glass rounded-2xl animate-pulse"></div>
            ))
          ) : submissions.length === 0 ? (
            <div className="glass rounded-3xl p-12 text-center flex flex-col items-center gap-4 justify-center">
              <div className="w-16 h-16 rounded-full bg-white/5 text-secondary-600 flex items-center justify-center">
                <ClipboardCheck size={32} />
              </div>
              <h3 className="text-xl font-bold">Queue is empty</h3>
              <p className="text-secondary-500">There are no pending proof of payments to review.</p>
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="glass rounded-3xl p-12 text-center flex flex-col items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-secondary-900 text-secondary-500 flex items-center justify-center">
                <Search size={32} />
              </div>
              <h3 className="text-xl font-bold">No matches found</h3>
              <p className="text-secondary-500">Try adjusting your search criteria.</p>
            </div>
          ) : (
            <>
              {paginatedSubmissions.map((sub) => (
            <div 
              key={sub.id} 
              onClick={() => {
                setSelectedSubmission(sub);
                setRejectReason('');
              }}
              className={cn(
                "glass p-5 rounded-2xl flex items-center justify-between cursor-pointer border transition-all",
                selectedSubmission?.id === sub.id ? "bg-white/10 border-primary-500/50 shadow-lg shadow-primary-600/10" : "bg-white/5 border-white/5 hover:bg-white/10"
              )}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-secondary-900 border border-white/10 flex items-center justify-center text-secondary-400">
                  <FileText size={20} />
                </div>
                <div>
                  <h4 className="font-bold">{sub.buyer_name}</h4>
                  <div className="flex items-center gap-3 mt-0.5 text-xs text-secondary-500">
                    <span className="flex items-center gap-1"><DollarSign size={10} /> {sub.amount}</span>
                    <span className="flex items-center gap-1 font-bold text-secondary-400 uppercase tracking-tighter">Stand {sub.stand_number}</span>
                    {sub.rejection_count > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-500 text-[8px] font-black border border-red-500/20">
                            {sub.rejection_count} PAST REJECTIONS
                        </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-secondary-500 uppercase font-black tracking-widest">{sub.date_submitted_date}</p>
                <p className="text-xs text-secondary-400 mt-0.5">{sub.date_submitted_time}</p>
              </div>
            </div>
              ))}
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
            </>
          )}
        </div>

        {/* Action Panel */}
        <div className="lg:sticky lg:top-28 h-fit">
          {selectedSubmission ? (
            <div className="glass rounded-3xl overflow-hidden animate-in border-primary-500/20">
              <div className="p-8 border-b border-white/10 bg-white/5">
                <div className="flex items-center justify-between mb-6">
                  <span className="px-3 py-1 rounded-full bg-orange-500/10 text-orange-400 text-[10px] font-black tracking-widest uppercase border border-orange-500/20">
                    Awaiting Review
                  </span>
                  <div className="flex gap-2">
                    {getReachableProofUrl(selectedSubmission.file_url) ? (
                      <a 
                        href={getReachableProofUrl(selectedSubmission.file_url)} 
                        download
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-3 py-2 text-secondary-200 hover:text-white bg-white/5 rounded-lg border border-white/10 text-xs font-bold transition-colors hover:bg-white/10"
                        title="Download Proof"
                      >
                        <Download size={16} />
                        Download
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center justify-center gap-2 px-3 py-2 text-secondary-600 bg-white/5 rounded-lg border border-white/10 text-xs font-bold cursor-not-allowed"
                        title="Proof file is not available"
                      >
                        <Download size={16} />
                        Download
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-6">
                  <div className="flex flex-col gap-1">
                    <p className="text-xs text-secondary-500 font-bold uppercase tracking-widest">Purchaser</p>
                    <div className="flex items-center gap-2">
                      <User size={16} className="text-primary-400" />
                      <h3 className="text-xl font-bold">{selectedSubmission.buyer_name}</h3>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="flex flex-col gap-1">
                      <p className="text-xs text-secondary-500 font-bold uppercase tracking-widest">Amount Reported</p>
                      <div className="flex items-center gap-1.5">
                        <DollarSign size={16} className="text-green-400" aria-hidden="true" />
                        <h4 className="text-xl font-bold">{selectedSubmission.amount.toLocaleString()}</h4>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-xs text-secondary-500 font-bold uppercase tracking-widest">Date Reported</p>
                      <div className="flex items-center gap-2">
                        <Calendar size={16} className="text-secondary-400" />
                        <h4 className="text-sm font-medium">{selectedSubmission.date_submitted}</h4>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="flex flex-col gap-1">
                      <p className="text-xs text-secondary-500 font-bold uppercase tracking-widest">Payment Method</p>
                      <h4 className="text-sm font-bold text-white">{selectedSubmission.payment_method || 'Not Specified'}</h4>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-xs text-secondary-500 font-bold uppercase tracking-widest">Reference No.</p>
                      <h4 className="text-sm font-bold text-white">{selectedSubmission.reference_number || 'N/A'}</h4>
                    </div>
                  </div>

                  {/* Auto-Preview Image */}
                  <div className="mt-4 min-h-[320px] border border-white/10 rounded-xl overflow-hidden bg-black/20 flex items-center justify-center">
                    <ProofPreview url={selectedSubmission.file_url} />
                  </div>
                </div>
              </div>

              <div className="p-8 flex flex-col gap-6">
                {can('pop:review') ? (
                  <>
                    <div className="flex flex-col gap-3">
                      <label className="text-xs font-bold text-secondary-400 uppercase tracking-widest">Rejection Reason (Required if rejecting)</label>
                      <textarea 
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Enter reason for rejection..."
                        className="w-full bg-secondary-950 border border-white/10 rounded-xl py-3 px-4 focus:ring-2 focus:ring-red-500/30 outline-none transition-all resize-none text-sm"
                        rows={3}
                      ></textarea>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <button 
                        onClick={() => handleReject(selectedSubmission.id)}
                        disabled={!rejectReason || isProcessing}
                        className="flex items-center justify-center gap-2 py-4 rounded-2xl bg-red-500/10 text-red-400 border border-red-500/20 font-black tracking-widest uppercase text-xs hover:bg-red-500 hover:text-white transition-all disabled:opacity-30 disabled:hover:bg-red-500/10 disabled:hover:text-red-400"
                      >
                        {processingAction === 'reject' ? <Loader2 size={18} className="animate-spin" /> : <XCircle size={18} />}
                        Reject submission
                      </button>
                      <button 
                        onClick={() => handleApprove(selectedSubmission)}
                        disabled={isProcessing}
                        className="flex items-center justify-center gap-2 py-4 rounded-2xl bg-green-500 text-white font-black tracking-widest uppercase text-xs hover:bg-green-600 shadow-lg shadow-green-500/20 transition-all disabled:opacity-50"
                      >
                        {processingAction === 'approve' ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                        Approve & Verify
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <button
                        onClick={() => navigate(`/buyers/${selectedSubmission.buyer_id}`)}
                        className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-white/5 text-white border border-white/10 font-bold text-xs hover:bg-white/10 transition-all"
                      >
                        View Profile
                      </button>
                      <button
                        onClick={() => handleApprove(selectedSubmission, true)}
                        disabled={isProcessing}
                        className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-primary-600 text-white font-bold text-xs hover:bg-primary-700 transition-all disabled:opacity-50"
                      >
                        {processingAction === 'approve-open' ? <Loader2 size={14} className="animate-spin" /> : null}
                        Approve & Open Statement
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-4">
                    <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-secondary-300">
                      Read-only view: Finance or Project Owner permissions are required to approve or reject proof of payment submissions.
                    </p>
                    <button
                      onClick={() => navigate(`/buyers/${selectedSubmission.buyer_id}`)}
                      className="flex items-center justify-center gap-2 py-3 rounded-2xl bg-white/5 text-white border border-white/10 font-bold text-xs hover:bg-white/10 transition-all"
                    >
                      View Profile
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="glass rounded-3xl p-12 text-center flex flex-col items-center gap-4 justify-center min-h-[400px]">
              <div className="w-16 h-16 rounded-full bg-white/5 text-secondary-600 flex items-center justify-center">
                <Eye size={32} />
              </div>
              <p className="text-secondary-500 max-w-xs mx-auto">Select a submission from the queue to review and take action.</p>
            </div>
          )}
        </div>
      </div>

      {/* Removed File Viewer Modal Mock */}
    </div>
  );
};

export default PopQueue;
