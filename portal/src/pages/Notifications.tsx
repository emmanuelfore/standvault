import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Info } from 'lucide-react';
import api from '../lib/api';
import { EmptyState, ScreenHeader, Spinner } from '../components/MobileUI';

const Notifications = () => {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const response = await api.get('/notifications/mine');
      setNotifications(Array.isArray(response.data) ? response.data : []);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAsRead = async (item: any) => {
    if (item.is_read) return;
    const previous = notifications;
    setNotifications((current) => current.map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)));
    try {
      await api.patch(`/notifications/${item.id}/read`);
    } catch {
      setNotifications(previous);
    }
  };

  const markAll = async () => {
    const previous = notifications;
    setNotifications((current) => current.map((entry) => ({ ...entry, is_read: true })));
    try {
      await api.patch('/notifications/read-all');
    } catch {
      setNotifications(previous);
    }
  };

  const iconFor = (type: string) => {
    if (type === 'POP_APPROVED' || type === 'MILESTONE_REACHED' || type === 'SUCCESS') {
      return <CheckCircle2 size={20} className="text-emerald-400" />;
    }
    if (type === 'POP_REJECTED' || type === 'ERROR') {
      return <AlertCircle size={20} className="text-red-400" />;
    }
    if (type === 'FEE_ADDED' || type === 'CHARGE_ADDED' || type === 'WARNING') {
      return <AlertCircle size={20} className="text-amber-400" />;
    }
    if (type === 'ANNOUNCEMENT' || type === 'DOCUMENT_UPLOADED') {
      return <Info size={20} className="text-teal-400" />;
    }
    return <Info size={20} className="text-teal-400" />;
  };

  const formatDate = (value: any) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return '—';
    return `${date.toLocaleDateString()} at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div className="min-h-screen bg-[#020617]">
      <ScreenHeader
        title="Notifications"
        back
        action={
          <button type="button" onClick={markAll} className="text-[13px] font-bold text-indigo-400">
            Mark all read
          </button>
        }
      />
      {loading ? (
        <Spinner />
      ) : error ? (
        <div className="px-5 py-10 text-center text-sm text-red-300">{error}</div>
      ) : notifications.length === 0 ? (
        <EmptyState title="All caught up!" text="No new notifications for you right now." />
      ) : (
        <div className="flex flex-col gap-3 p-4 pb-8">
          {notifications.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => markAsRead(item)}
              disabled={item.is_read}
              className={`flex w-full gap-4 rounded-2xl border p-4 text-left transition ${
                item.is_read
                  ? 'border-white/5 bg-white/[0.03]'
                  : 'border-indigo-400/20 bg-indigo-500/[0.08]'
              }`}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5">
                {iconFor(item.type)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className={`text-[15px] ${item.is_read ? 'font-bold text-slate-400' : 'font-black text-white'}`}>
                    {item.title}
                  </span>
                  {!item.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-400" />}
                </span>
                <span className="mt-1 block text-sm leading-5 text-slate-500">{item.message}</span>
                <span className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <Clock size={12} /> {formatDate(item.created_at)}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default Notifications;
