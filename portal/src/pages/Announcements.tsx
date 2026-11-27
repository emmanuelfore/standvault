import { useEffect, useState } from 'react';
import { AlertCircle, Bell, CheckCircle2, Clock, Info, MessageSquare } from 'lucide-react';
import api from '../lib/api';
import { EmptyState, ScreenHeader, Spinner } from '../components/MobileUI';

const Announcements = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/notifications/mine')
      .then((response) => setItems(Array.isArray(response.data) ? response.data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const iconFor = (type: string) => {
    if (type === 'SUCCESS') return <CheckCircle2 size={20} className="text-emerald-400" />;
    if (type === 'WARNING') return <AlertCircle size={20} className="text-amber-400" />;
    if (type === 'ERROR') return <AlertCircle size={20} className="text-red-400" />;
    return <Info size={20} className="text-blue-400" />;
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
      ) : items.length === 0 ? (
        <EmptyState title="No Updates" text="Project announcements and notices will appear here." />
      ) : (
        <div className="px-4 pt-4">
          {items.map((item) => (
            <div key={item.id} className="mb-3 flex gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5">
                {iconFor(item.type)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-black text-white">{item.title}</p>
                <p className="mt-1 text-sm leading-5 text-slate-500">{item.message}</p>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <Clock size={12} /> {formatDate(item.created_at)}
                </p>
              </div>
              {!item.is_read && <Bell size={14} className="mt-1 shrink-0 text-indigo-400" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Announcements;
