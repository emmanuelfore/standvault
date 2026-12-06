import { useEffect, useState } from 'react';
import { Bell, Clock, Info, MessageSquare } from 'lucide-react';
import api from '../lib/api';
import { EmptyState, ScreenHeader, Spinner } from '../components/MobileUI';

const Announcements = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    api
      .get('/notifications/mine')
      .then((response) => {
        if (!mounted) return;
        const list = Array.isArray(response.data) ? response.data : [];
        setItems(list.filter((item: any) => item.type === 'ANNOUNCEMENT'));
        setError('');
      })
      .catch((err: any) => {
        if (!mounted) return;
        setItems([]);
        setError(err.response?.data?.error || err.message || 'Unable to load announcements.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const markAsRead = async (item: any) => {
    if (item.is_read) return;
    const previous = items;
    setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)));
    try {
      await api.patch(`/notifications/${item.id}/read`);
    } catch {
      setItems(previous);
    }
  };

  const formatDate = (value: any) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-[#111827] pb-8">
      <ScreenHeader title="Updates" subtitle="Project news and notices" back />

      <div className="mx-4 mt-4 flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-4">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-500/10 text-teal-400">
          <MessageSquare size={20} />
        </span>
        <div>
          <p className="text-sm font-black text-white">Need help?</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">Contact the project administration office.</p>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <div className="px-5 py-10 text-center text-sm text-red-300">{error}</div>
      ) : items.length === 0 ? (
        <EmptyState title="No Updates" text="Project announcements and notices will appear here." />
      ) : (
        <div className="px-4 pt-4">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => markAsRead(item)}
              disabled={item.is_read}
              className={`mb-3 flex w-full gap-4 rounded-2xl border p-4 text-left transition ${
                item.is_read
                  ? 'border-white/5 bg-white/[0.02]'
                  : 'border-teal-400/20 bg-teal-500/[0.06]'
              }`}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5">
                <Info size={20} className="text-teal-400" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] ${item.is_read ? 'font-bold text-slate-300' : 'font-black text-white'}`}>
                  {item.title}
                </span>
                <span className="mt-1 block text-sm leading-5 text-slate-400">{item.message}</span>
                <span className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Clock size={12} /> {formatDate(item.created_at)}
                </span>
              </span>
              {!item.is_read && <Bell size={14} className="mt-1 shrink-0 text-teal-400" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default Announcements;
