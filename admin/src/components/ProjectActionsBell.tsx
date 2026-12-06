import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../lib/api';

type Counts = { pendingProofs: number; missingProofs: number };

export default function ProjectActionsBell({ projectId }: { projectId?: string }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ projectId: string; counts: Counts | null }>();
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const counts = result?.projectId === projectId ? result?.counts : undefined;
  const total = counts ? counts.pendingProofs + counts.missingProofs : 0;

  useEffect(() => {
    if (!projectId) return;
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      void api.get<Counts>('/projects/' + projectId + '/action-counts', { signal: request.signal })
        .then(({ data }) => {
          if (!request.signal.aborted) setResult({ projectId, counts: data });
        })
        .catch(() => {
          if (!request.signal.aborted) setResult({ projectId, counts: null });
        });
    };
    refresh();
    const interval = window.setInterval(refresh, 60000);
    window.addEventListener('project-actions:changed', refresh);
    return () => {
      controller?.abort();
      window.clearInterval(interval);
      window.removeEventListener('project-actions:changed', refresh);
    };
  }, [projectId]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const items = [
    { label: 'Proofs awaiting review', count: counts?.pendingProofs, url: '/pop-queue' },
    { label: 'Payments missing proof', count: counts?.missingProofs, url: '/payments?proof=missing' },
  ];

  return (
    <div ref={container} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="project-action-notifications"
        aria-label={total ? `Project notifications, ${total} actions` : 'Project notifications'}
        onClick={() => {
          if (!open && projectId) window.dispatchEvent(new Event('project-actions:changed'));
          setOpen(!open);
        }}
        className={total > 0
          ? 'relative inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-2.5 text-amber-200 hover:bg-amber-400/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300'
          : 'relative inline-flex min-h-11 items-center rounded-xl px-2.5 text-secondary-400 hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400'}
      >
        <Bell size={22} aria-hidden="true" />
        {total > 0 && (
          <>
            <span aria-hidden="true" className="hidden whitespace-nowrap text-xs font-bold xl:inline">Needs attention</span>
            <span aria-hidden="true" className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-300 px-1 text-xs font-extrabold text-slate-950">{total > 99 ? '99+' : total}</span>
          </>
        )}
      </button>
      <span className="sr-only" aria-live="polite">{total > 0 ? `${total} project actions need attention.` : ''}</span>
      {open && (
        <section id="project-action-notifications" aria-label="Project notifications" className="absolute right-0 top-full z-50 mt-3 w-64 rounded-xl border border-white/10 bg-secondary-900 p-2 shadow-xl">
          <h2 className="px-2 py-2 text-sm font-bold">Project notifications</h2>
          {!projectId ? (
            <p className="px-2 pb-2 text-sm text-secondary-400">Select a project to see what needs attention.</p>
          ) : counts ? (
            total === 0 ? <p className="px-2 pb-2 text-sm text-secondary-400">You’re all caught up.</p> : items.map(({ label, count, url }) => (
              <Link key={url} to={url} onClick={() => setOpen(false)} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 text-sm text-secondary-200 hover:bg-white/10">
                {label}
                <span className="rounded-md bg-white/10 px-2 py-0.5 tabular-nums">{count}</span>
              </Link>
            ))
          ) : (
            <p role="status" className="px-2 pb-2 text-sm text-secondary-400">{counts === null ? 'Could not load project notifications.' : 'Loading…'}</p>
          )}
        </section>
      )}
    </div>
  );
}
