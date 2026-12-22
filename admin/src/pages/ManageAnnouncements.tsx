import React, { useState, useEffect } from 'react';
import { 
  Megaphone, 
  Plus, 
  Search, 
  Trash2, 
  Users, 
  Info,
  AlertCircle,
  BellRing,
  CheckCircle2,
  Send
} from 'lucide-react';
import { cn } from '../lib/utils';
import api from '../lib/api';
import { useProject } from '../contexts/ProjectContext';
import { usePagination } from '../hooks/usePagination';
import TablePagination from '../components/TablePagination';

/**
 * ManageAnnouncements component.
 * Standardizes hook usage to avoid invalid hook call errors during HMR.
 */
const ManageAnnouncements = () => {
  const { selectedProject, can } = useProject();
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [error, setError] = useState('');
  
  // New Announcement Form
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH'>('NORMAL');

  // Monthly Payment Reminders
  const [reminderDays, setReminderDays] = useState<7 | 14 | 30>(7);
  const [includeOverdue, setIncludeOverdue] = useState(true);
  const [reminderNote, setReminderNote] = useState('');
  const [reminderPreview, setReminderPreview] = useState<{
    recipientCount: number;
    totalAmount: number;
    recipients: Array<{
      buyer_id: string;
      purchaser_name: string;
      stand_number: string;
      currency: string;
      overdue_amount: number;
      due_soon_amount: number;
      total_due: number;
      next_due_date: string | null;
    }>;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderError, setReminderError] = useState('');

  const fetchReminderPreview = async () => {
    if (!selectedProject || !can('announcements:manage')) {
      setReminderPreview(null);
      return;
    }
    setPreviewLoading(true);
    setReminderError('');
    try {
      const response = await api.get(`/projects/${selectedProject.id}/payment-reminders/preview`, {
        params: { daysAhead: reminderDays, includeOverdue },
      });
      setReminderPreview(response.data);
    } catch (err: any) {
      setReminderError(err.response?.data?.error || 'Could not load payment reminder preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    fetchReminderPreview();
  }, [selectedProject?.id, reminderDays, includeOverdue]);

  const handleSendReminders = async () => {
    if (!selectedProject || !reminderPreview?.recipientCount) return;
    if (
      !window.confirm(
        `Send monthly payment reminders to ${reminderPreview.recipientCount} buyer(s) totaling $${reminderPreview.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}?`
      )
    ) {
      return;
    }
    setSendingReminders(true);
    setReminderError('');
    setReminderMessage('');
    try {
      const response = await api.post(`/projects/${selectedProject.id}/payment-reminders/send`, {
        daysAhead: reminderDays,
        includeOverdue,
        customNote: reminderNote.trim() || undefined,
      });
      setReminderMessage(`Sent ${response.data.sentCount} monthly payment reminder(s) to buyer portals.`);
      setReminderNote('');
      fetchReminderPreview();
    } catch (err: any) {
      setReminderError(err.response?.data?.error || 'Failed to send monthly reminders.');
    } finally {
      setSendingReminders(false);
    }
  };

  const fetchAnnouncements = async () => {
    if (!selectedProject) {
      setAnnouncements([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      // announcements logic currently mixes with notifications table. 
      // We will fetch where type = ANNOUNCEMENT for this project
      const response = await api.get(`/projects/${selectedProject.id}/announcements`);
      setAnnouncements(response.data);
    } catch (err: any) {
      console.error('Failed to fetch announcements', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, [selectedProject]);

  const filteredAnnouncements = announcements.filter(a =>
    String(a.title ?? '').toLowerCase().includes(search.toLowerCase()) ||
    String(a.message ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const {
    currentPage,
    pageSize,
    paginatedItems: paginatedAnnouncements,
    rangeEnd,
    rangeStart,
    totalItems,
    totalPages,
    setCurrentPage,
    setPageSize,
  } = usePagination(filteredAnnouncements, 10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, setCurrentPage]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    setModalLoading(true);
    setError('');
    try {
      await api.post(`/projects/${selectedProject.id}/announcements`, {
        title,
        message,
        priority // Added priority if the backend supports it, else it will be ignored
      });
      setIsModalOpen(false);
      setTitle('');
      setMessage('');
      fetchAnnouncements();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to broadcast announcement');
    } finally {
      setModalLoading(false);
    }
  };

  if (!selectedProject) {
    return (
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold">Project Announcements</h1>
          <p className="text-secondary-400 mt-1">Broadcast important updates and notices to all project purchasers.</p>
        </div>
        <div className="glass rounded-3xl p-12 text-center border border-white/10">
          <p className="text-lg font-bold">Select a project from the top bar to continue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold">Project Announcements</h1>
          <p className="text-secondary-400 mt-1">Broadcast important updates and notices to all project purchasers.</p>
        </div>
        {can('announcements:manage') && (
          <button 
            onClick={() => setIsModalOpen(true)}
            className="px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl font-bold flex items-center gap-2 shadow-lg shadow-primary-600/20 transition-all active:scale-95"
          >
            <Plus size={20} /> Broadcast Notice
          </button>
        )}
      </div>

      {can('announcements:manage') && (
        <div className="glass rounded-3xl p-6 border border-primary-500/20 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-primary-600/20 text-primary-300 border border-primary-500/20">
                <BellRing size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold">Monthly Payment Reminders</h2>
                <p className="text-xs text-secondary-400 mt-0.5">
                  Send personalized due &amp; overdue instalment reminders straight to buyer portals.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSendReminders}
              disabled={sendingReminders || previewLoading || !reminderPreview?.recipientCount}
              className="px-5 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-600/40 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap"
            >
              <Send size={15} />
              {sendingReminders
                ? 'Sending...'
                : `Send Reminders${reminderPreview?.recipientCount ? ` (${reminderPreview.recipientCount})` : ''}`}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs font-bold text-secondary-300">
              Due window:
              <select
                value={reminderDays}
                onChange={(e) => setReminderDays(Number(e.target.value) as 7 | 14 | 30)}
                className="bg-secondary-950/70 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-bold text-white outline-none focus:ring-2 focus:ring-primary-600/50"
              >
                <option value={7}>Next 7 days</option>
                <option value={14}>Next 14 days</option>
                <option value={30}>Next 30 days</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-secondary-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeOverdue}
                onChange={(e) => setIncludeOverdue(e.target.checked)}
                className="size-4 accent-primary-600"
              />
              Include overdue instalments
            </label>
            {reminderPreview && (
              <span className="text-xs font-bold text-primary-300 ml-auto">
                {reminderPreview.recipientCount} buyer(s) due · Total{' '}
                ${reminderPreview.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
          </div>

          <input
            value={reminderNote}
            onChange={(e) => setReminderNote(e.target.value)}
            maxLength={400}
            placeholder="Optional note (e.g. bank details or payment deadline)..."
            className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary-600/50"
          />

          {reminderMessage && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 size={16} />
              {reminderMessage}
            </div>
          )}
          {reminderError && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-red-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} />
              {reminderError}
            </div>
          )}

          {previewLoading ? (
            <p className="text-xs text-secondary-400">Checking active payment schedules...</p>
          ) : reminderPreview && reminderPreview.recipients.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-secondary-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Buyer</th>
                    <th className="px-4 py-2.5">Stand</th>
                    <th className="px-4 py-2.5">Earliest Due</th>
                    <th className="px-4 py-2.5 text-right">Overdue</th>
                    <th className="px-4 py-2.5 text-right">Upcoming</th>
                    <th className="px-4 py-2.5 text-right">Total Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {reminderPreview.recipients.slice(0, 10).map((r) => (
                    <tr key={r.buyer_id} className="hover:bg-white/5">
                      <td className="px-4 py-2.5 font-semibold text-white">{r.purchaser_name}</td>
                      <td className="px-4 py-2.5 text-secondary-300">{r.stand_number}</td>
                      <td className="px-4 py-2.5 text-secondary-400">{r.next_due_date || '—'}</td>
                      <td className="px-4 py-2.5 text-right text-amber-300">
                        {r.overdue_amount > 0 ? `${r.currency} ${r.overdue_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-secondary-200">
                        {r.due_soon_amount > 0 ? `${r.currency} ${r.due_soon_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-white">
                        {r.currency} {r.total_due.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-secondary-400">No buyers have overdue or upcoming instalments in this window.</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-3 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500" size={18} />
          <input 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements..."
            className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 outline-none focus:ring-2 focus:ring-primary-600/50"
          />
        </div>
        <div className="glass p-3 rounded-xl flex items-center gap-3 border-white/10">
          <Users size={20} className="text-secondary-500" />
          <span className="text-sm font-bold">{announcements.length} Total Broadcasts</span>
        </div>
      </div>

      <div className="glass rounded-3xl overflow-hidden border border-white/10">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-secondary-500 text-[10px] font-black uppercase tracking-widest border-b border-white/10">
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Title</th>
                <th className="px-6 py-4">Broadcast Message</th>
                <th className="px-6 py-4">Date Sent</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {loading ? (
                 Array(3).fill(0).map((_, i) => (
                   <tr key={i} className="animate-pulse">
                     <td colSpan={5} className="px-6 py-8"><div className="h-4 bg-white/5 rounded"></div></td>
                   </tr>
                 ))
              ) : paginatedAnnouncements.map((ann) => (
                <tr key={ann.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest",
                      ann.priority === 'HIGH' ? "bg-red-500/10 text-red-500 border border-red-500/20" : 
                      "bg-primary-500/10 text-primary-500 border border-primary-500/20"
                    )}>
                      {ann.priority || 'NORMAL'}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-bold">{ann.title}</td>
                  <td className="px-6 py-4 text-secondary-400 max-w-md truncate">{ann.message}</td>
                  <td className="px-6 py-4 text-secondary-500 font-mono text-xs">{new Date(ann.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4 text-right">
                    <button
                      className="p-2 text-secondary-600 cursor-not-allowed transition-colors"
                      title="Announcement deletion is not supported by the API yet"
                      disabled
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && announcements.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-secondary-500 italic">No historical announcements found.</td>
                </tr>
              ) }
            </tbody>
          </table>
        </div>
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
      </div>

      {/* Broadcast Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-secondary-950/80 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>
          <div className="glass w-full max-w-lg rounded-[2.5rem] p-8 border-white/10 relative z-10 animate-in zoom-in-95 overflow-hidden">
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-primary-600/20 rounded-2xl text-primary-400">
                  <Megaphone size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold italic uppercase tracking-tighter">Broadcast Update</h3>
                  <p className="text-xs text-secondary-500">Send a notification to all project purchasers</p>
                </div>
              </div>

              <form onSubmit={handleBroadcast} className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-black text-secondary-500 uppercase tracking-widest ml-1">Announcement Title</label>
                  <input 
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Phase 2 Road Taring Commencement"
                    className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 px-6 outline-none focus:ring-4 focus:ring-primary-600/20 transition-all font-bold"
                    required
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-black text-secondary-500 uppercase tracking-widest ml-1">Priority Level</label>
                  <div className="flex gap-4">
                    {['LOW', 'NORMAL', 'HIGH'].map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p as any)}
                        className={cn(
                          "flex-1 py-3 rounded-xl text-xs font-bold transition-all border",
                          priority === p 
                            ? "bg-secondary-800 text-white border-white/20 shadow-xl" 
                            : "bg-secondary-950 text-secondary-600 border-white/5 hover:border-white/10"
                        )}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-black text-secondary-500 uppercase tracking-widest ml-1">Message Content</label>
                  <textarea 
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    placeholder="Provide full details of the update..."
                    className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 px-6 outline-none focus:ring-4 focus:ring-primary-600/20 transition-all resize-none leading-relaxed"
                    required
                  ></textarea>
                </div>

                {error && (
                  <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-3">
                    <AlertCircle size={16} />
                    {error}
                  </div>
                )}

                <div className="flex flex-col gap-4">
                  <div className="p-4 rounded-2xl bg-primary-600/5 border border-primary-500/10 flex items-start gap-3">
                    <Info size={16} className="text-primary-500 shrink-0 mt-0.5" />
                    <p className="text-[10px] text-secondary-400 leading-relaxed italic">
                      This broadcast will be visible instantly to all purchasers on their private portal. It will also trigger in-app notifications.
                    </p>
                  </div>
                  <button 
                    type="submit"
                    disabled={modalLoading}
                    className="w-full py-5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-2xl font-black text-lg transition-all shadow-xl shadow-primary-600/20 active:scale-95"
                  >
                    {modalLoading ? 'Broadcasting...' : 'Confirm & Broadcast Now'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageAnnouncements;
