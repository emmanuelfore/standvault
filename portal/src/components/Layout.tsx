import { Link, Outlet, useLocation } from 'react-router-dom';
import { FileText, LayoutDashboard, Plus, ReceiptText } from 'lucide-react';
import { cn } from '../lib/utils';

const tabs = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/payments', label: 'Statement', icon: ReceiptText },
  { to: '/pop-upload', label: 'Submit POP', icon: Plus, primary: true },
  { to: '/documents', label: 'Docs', icon: FileText },
];

export const Layout = () => {
  const location = useLocation();
  const normalizedPath = location.pathname.replace(/^\/portal/, '') || '/';
  const isActive = (href: string) => (href === '/' ? normalizedPath === '/' : normalizedPath.startsWith(href));

  return (
    <div className="min-h-screen bg-[#020617] flex justify-center">
      <div className="relative flex min-h-screen w-full max-w-[430px] flex-col bg-[#111827] shadow-[0_0_80px_rgba(0,0,0,0.5)]">
        <main className="flex-1 overflow-hidden pb-[88px]">
          <Outlet />
        </main>

        <nav className="fixed bottom-0 left-1/2 z-50 w-full max-w-[430px] -translate-x-1/2 border-t border-slate-100 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
          <div className="grid h-[68px] grid-cols-4 items-start">
            {tabs.map((tab) => {
              const active = isActive(tab.to);
              const Icon = tab.icon;

              if (tab.primary) {
                return (
                  <Link
                    key={tab.to}
                    to={tab.to}
                    className="flex flex-col items-center gap-1 pt-2"
                  >
                    <span
                      className={cn(
                        'grid h-11 w-11 place-items-center rounded-2xl transition',
                        active ? 'bg-teal-500 text-white' : 'bg-slate-100 text-slate-400'
                      )}
                    >
                      <Icon size={20} strokeWidth={2.5} />
                    </span>
                    <span className={cn('text-[9px] font-black uppercase tracking-wide', active ? 'text-teal-600' : 'text-slate-400')}>
                      {tab.label}
                    </span>
                  </Link>
                );
              }

              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  className="flex flex-col items-center gap-1 pt-3"
                >
                  <Icon size={22} className={active ? 'text-teal-600' : 'text-slate-400'} strokeWidth={2.2} />
                  <span className={cn('text-[9px] font-black uppercase tracking-wide', active ? 'text-teal-600' : 'text-slate-400')}>
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
