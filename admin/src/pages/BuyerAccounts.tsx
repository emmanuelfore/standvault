import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Mail, RefreshCw, Search, User, Edit3, KeyRound, Trash2, Lock, Unlock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useProject } from '../contexts/ProjectContext';
import TablePagination from '../components/TablePagination';
import { usePagination } from '../hooks/usePagination';
import SetPasswordModal from '../components/SetPasswordModal';

type BuyerAccount = {
  buyer_id: string;
  purchaser_name: string;
  email: string;
  stand_number: string;
  has_local_account: boolean;
  has_supabase_account: boolean;
  is_active: boolean;
  auth_status: 'ACTIVE' | 'INVITED' | 'NOT_PROVISIONED';
  last_sign_in_at: string | null;
  supabase_user_id: string | null;
};

type StatusFilter = 'ALL' | BuyerAccount['auth_status'] | 'RESTRICTED';

const BuyerAccounts = () => {
  const navigate = useNavigate();
  const { selectedProject, can } = useProject();
  const [accounts, setAccounts] = useState<BuyerAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingBuyerId, setSendingBuyerId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [selectedBuyer, setSelectedBuyer] = useState<any>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const fetchAccounts = async () => {
    if (!selectedProject) {
      setAccounts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await api.get(`/projects/${selectedProject.id}/buyer-accounts`);
      setAccounts(response.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load buyer accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, [selectedProject]);

  const filteredAccounts = useMemo(() => {
    return accounts.filter((account) => {
      const haystack = `${account.purchaser_name} ${account.email} ${account.stand_number}`.toLowerCase();
      const matchesSearch = haystack.includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === 'ALL'
          ? true
          : statusFilter === 'RESTRICTED'
            ? account.is_active === false
            : account.auth_status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [accounts, search, statusFilter]);

  const restrictedCount = useMemo(
    () => accounts.filter((account) => account.is_active === false).length,
    [accounts]
  );

  const allFilteredSelected =
    filteredAccounts.length > 0 && filteredAccounts.every((account) => selectedIds.has(account.buyer_id));

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredAccounts.forEach((account) => next.delete(account.buyer_id));
      } else {
        filteredAccounts.forEach((account) => next.add(account.buyer_id));
      }
      return next;
    });
  };

  const toggleSelectOne = (buyerId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(buyerId)) next.delete(buyerId);
      else next.add(buyerId);
      return next;
    });
  };

  const {
    currentPage,
    pageSize,
    paginatedItems: paginatedAccounts,
    rangeEnd,
    rangeStart,
    totalItems,
    totalPages,
    setCurrentPage,
    setPageSize,
  } = usePagination(filteredAccounts, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, setCurrentPage, statusFilter]);

  const handleSendAccess = async (buyerId: string) => {
    if (!selectedProject) return;
    setSendingBuyerId(buyerId);
    setError('');
    setMessage('');
    try {
      await api.post(`/projects/${selectedProject.id}/buyer-accounts/${buyerId}/send-access`);
      setMessage('Password reset email requested.');
      fetchAccounts();
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to send access email');
    } finally {
      setSendingBuyerId('');
    }
  };

  const handleToggleAccess = async (account: BuyerAccount) => {
    if (!selectedProject) return;
    const nextActive = account.is_active === false;
    setTogglingIds((prev) => new Set(prev).add(account.buyer_id));
    setError('');
    setMessage('');
    try {
      await api.patch(`/projects/${selectedProject.id}/buyer-accounts/${account.buyer_id}/access`, {
        is_active: nextActive,
      });
      setAccounts((prev) =>
        prev.map((item) =>
          item.buyer_id === account.buyer_id ? { ...item, is_active: nextActive } : item
        )
      );
      setMessage(
        nextActive
          ? `Portal access restored for ${account.purchaser_name}.`
          : `Portal access restricted for ${account.purchaser_name}.`
      );
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to update buyer access');
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(account.buyer_id);
        return next;
      });
    }
  };

  const handleBulkAccess = async (isActive: boolean) => {
    if (!selectedProject || selectedIds.size === 0) return;
    const actionLabel = isActive ? 'restore portal access for' : 'restrict portal access for';
    if (!window.confirm(`Are you sure you want to ${actionLabel} ${selectedIds.size} selected buyer(s)?`)) {
      return;
    }

    setBulkUpdating(true);
    setError('');
    setMessage('');
    try {
      const buyer_ids = Array.from(selectedIds);
      const response = await api.post(`/projects/${selectedProject.id}/buyer-accounts/bulk-access`, {
        buyer_ids,
        is_active: isActive,
      });
      const updatedSet = new Set<string>(response.data?.buyer_ids || buyer_ids);
      setAccounts((prev) =>
        prev.map((item) => (updatedSet.has(item.buyer_id) ? { ...item, is_active: isActive } : item))
      );
      setSelectedIds(new Set());
      setMessage(
        isActive
          ? `Portal access restored for ${updatedSet.size} buyer(s).`
          : `Portal access restricted for ${updatedSet.size} buyer(s).`
      );
    } catch (err: any) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to update selected buyers');
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleDeleteAccount = async (buyerId: string, name: string) => {
    if (!window.confirm(`Are you SURE you want to permanently delete the account for ${name}? This will destroy all financial records and reset the stand status. This action CANNOT be undone.`)) {
       return;
    }

    setDeletingIds(prev => new Set(prev).add(buyerId));
    setError('');
    setMessage('');
    try {
      await api.delete(`/buyers/${buyerId}`);
      setMessage(`Account for ${name} has been deleted.`);
      fetchAccounts();
    } catch (err: any) {
      console.error('Delete failed:', err);
      const errorMsg = err.response?.data?.error || err.message || 'Failed to delete account';
      setError(name + ': ' + errorMsg);
      alert('Delete failed for ' + name + ': ' + errorMsg);
    } finally {
      setDeletingIds(prev => {
        const next = new Set(prev);
        next.delete(buyerId);
        return next;
      });
    }
  };

  const statusClass = (status: BuyerAccount['auth_status']) => {
    if (status === 'ACTIVE') return 'bg-green-500/10 text-green-400 border-green-500/20';
    if (status === 'INVITED') return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
    return 'bg-orange-500/10 text-orange-300 border-orange-500/20';
  };

  if (!selectedProject) {
    return (
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Buyer Accounts</h1>
          <p className="text-secondary-400 mt-1">See portal account status, resend access emails, and confirm purchasers have working user accounts.</p>
        </div>
        <div className="glass rounded-2xl p-12 text-center border border-white/10">
          <p className="text-lg font-bold">Select a project from the top bar to continue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold">Buyer Accounts</h1>
        <p className="text-secondary-400 mt-1">See portal account status, resend access emails, and confirm purchasers have working user accounts.</p>
      </div>

      <div className="glass rounded-2xl p-5 border border-white/10 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative max-w-xl flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500" size={18} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by purchaser, stand, or email"
              className="w-full bg-secondary-950/50 border border-white/10 rounded-xl py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="bg-secondary-950/50 border border-white/10 rounded-xl py-3 px-4 focus:outline-none focus:ring-2 focus:ring-primary-600/50 text-sm font-bold"
          >
            <option value="ALL">All account statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INVITED">Invited</option>
            <option value="NOT_PROVISIONED">Needs Invite</option>
            <option value="RESTRICTED">Restricted (Unpaid)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="glass rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Accounts</p>
            <p className="text-2xl font-bold mt-2">{accounts.length}</p>
          </div>
          <div className="glass rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Active</p>
            <p className="text-2xl font-bold mt-2">{accounts.filter((account) => account.auth_status === 'ACTIVE' && account.is_active !== false).length}</p>
          </div>
          <div className="glass rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-secondary-500">Needs Access</p>
            <p className="text-2xl font-bold mt-2">{accounts.filter((account) => account.auth_status !== 'ACTIVE' && account.is_active !== false).length}</p>
          </div>
          <div className="glass rounded-2xl p-4 border border-red-500/20">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-red-400">Restricted</p>
            <p className="text-2xl font-bold mt-2 text-red-300">{restrictedCount}</p>
          </div>
        </div>

        {can('buyers:manage') && selectedIds.size > 0 && (
          <div className="rounded-2xl border border-primary-500/30 bg-primary-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-primary-200">{selectedIds.size} buyer(s) selected</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleBulkAccess(true)}
                disabled={bulkUpdating}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2"
              >
                <Unlock size={14} />
                Restore Access
              </button>
              <button
                onClick={() => handleBulkAccess(false)}
                disabled={bulkUpdating}
                className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2"
              >
                <Lock size={14} />
                Restrict Access
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                disabled={bulkUpdating}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-bold"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {message && (
          <div className="rounded-2xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-green-300 text-sm flex items-center gap-3">
            <CheckCircle2 size={18} />
            {message}
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-red-300 text-sm">
            {error}
          </div>
        )}
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-white/5 text-secondary-400 text-xs font-bold uppercase tracking-wider">
                {can('buyers:manage') && (
                  <th className="px-4 py-4 border-b border-white/10 w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      aria-label="Select all filtered buyers"
                      className="size-4 accent-primary-600 cursor-pointer"
                    />
                  </th>
                )}
                <th className="px-4 py-3.5 border-b border-white/10">Purchaser</th>
                <th className="px-4 py-3.5 border-b border-white/10">Stand</th>
                <th className="px-4 py-3.5 border-b border-white/10">Email</th>
                <th className="px-4 py-3.5 border-b border-white/10 whitespace-nowrap">Account Status</th>
                <th className="px-4 py-3.5 border-b border-white/10 whitespace-nowrap">Portal Access</th>
                <th className="px-4 py-3.5 border-b border-white/10 whitespace-nowrap">Last Sign In</th>
                <th className="px-4 py-3.5 border-b border-white/10">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {loading ? (
                Array(5).fill(0).map((_, index) => (
                  <tr key={index} className="animate-pulse">
                    <td colSpan={can('buyers:manage') ? 8 : 7} className="px-6 py-4"><div className="h-4 bg-white/10 rounded w-full"></div></td>
                  </tr>
                ))
              ) : paginatedAccounts.map((account) => (
                <tr key={account.buyer_id} className="hover:bg-white/5 transition-colors">
                  {can('buyers:manage') && (
                    <td className="px-4 py-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(account.buyer_id)}
                        onChange={() => toggleSelectOne(account.buyer_id)}
                        aria-label={`Select ${account.purchaser_name}`}
                        className="size-4 accent-primary-600 cursor-pointer"
                      />
                    </td>
                  )}
                  <td className="px-4 py-3.5 font-semibold whitespace-nowrap">{account.purchaser_name}</td>
                  <td className="px-4 py-3.5 whitespace-nowrap">{account.stand_number}</td>
                  <td className="px-4 py-3.5 text-secondary-300">{account.email}</td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className={`inline-flex whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${statusClass(account.auth_status)}`}>
                      {account.auth_status === 'NOT_PROVISIONED' ? 'Needs Invite' : account.auth_status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className={`inline-flex whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                      account.is_active === false
                        ? 'bg-red-500/10 text-red-400 border-red-500/20'
                        : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    }`}>
                      {account.is_active === false ? 'Restricted' : 'Allowed'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-secondary-400 whitespace-nowrap">
                    {account.last_sign_in_at ? new Date(account.last_sign_in_at).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-[260px]">
                      <button
                        onClick={() => navigate(`/buyers/${account.buyer_id}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <User size={13} />
                        Profile
                      </button>
                      {can('buyers:manage') && (
                        <button
                          onClick={() => navigate(`/buyers/${account.buyer_id}?tab=profile`)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Edit3 size={13} />
                          Edit
                        </button>
                      )}
                      {can('buyers:manage') && (
                        <button
                          onClick={() => handleToggleAccess(account)}
                          disabled={togglingIds.has(account.buyer_id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border disabled:opacity-50 whitespace-nowrap ${
                            account.is_active === false
                              ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/20 text-emerald-400'
                              : 'bg-red-500/10 hover:bg-red-500/20 border-red-500/20 text-red-400'
                          }`}
                        >
                          {togglingIds.has(account.buyer_id) ? (
                            <RefreshCw size={13} className="animate-spin" />
                          ) : account.is_active === false ? (
                            <Unlock size={13} />
                          ) : (
                            <Lock size={13} />
                          )}
                          {account.is_active === false ? 'Restore Access' : 'Restrict Access'}
                        </button>
                      )}
                      {can('buyers:reset_password') && (
                        <button
                          onClick={() => {
                            setSelectedBuyer({ id: account.buyer_id, ...account });
                            setIsPasswordModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/20 text-orange-400 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <KeyRound size={13} />
                          Set Password
                        </button>
                      )}
                      {can('buyers:manage') && (
                        <button
                          onClick={() => handleSendAccess(account.buyer_id)}
                          disabled={sendingBuyerId === account.buyer_id || account.is_active === false}
                          title={account.is_active === false ? 'Restore access before sending an invite' : 'Send Access Email'}
                          className="px-2.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 disabled:bg-primary-600/40 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          {sendingBuyerId === account.buyer_id ? <RefreshCw size={13} className="animate-spin" /> : <Mail size={13} />}
                          Send Access
                        </button>
                      )}
                      {can('buyers:delete') && (
                        <button
                          onClick={() => handleDeleteAccount(account.buyer_id, account.purchaser_name)}
                          disabled={deletingIds.has(account.buyer_id)}
                          className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 disabled:opacity-50 border border-red-500/20 text-red-400 transition-colors"
                          title="Delete Account"
                        >
                          {deletingIds.has(account.buyer_id) ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && filteredAccounts.length === 0 && (
          <div className="p-10 text-center text-secondary-500">No buyer accounts found for this project.</div>
        )}
      </div>

      <SetPasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        buyer={selectedBuyer}
        onSuccess={fetchAccounts}
      />

      {!loading && (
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
    </div>
  );
};

export default BuyerAccounts;
