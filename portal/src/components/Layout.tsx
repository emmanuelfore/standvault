import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Bell, CalendarDays, FileText, LayoutDashboard, Plus, ReceiptText, User } from 'lucide-react';
import { cn } from '../lib/utils';

const desktopLinks = [
  { to: '/schedule', label: 'Payment plan', icon: CalendarDays },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'My profile', icon: User },
];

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
      <div className="relative flex min-h-screen w-full max-w-[430px] flex-col bg-[#111827] sm:max-w-2xl lg:max-w-[1440px] lg:flex-row shadow-[0_0_80px_rgba(0,0,0,0.5)]">
        <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-white/10 bg-slate-950 px-4 py-7 lg:flex">
          <Link to="/" className="mb-9 flex items-center gap-3 px-2">
            <img src={import.meta.env.BASE_URL + "standvault-on-dark.svg"} alt="" className="h-9 w-9 shrink-0" />
            <span><span className="block font-bold text-white">StandVault</span><span className="block text-xs text-slate-400">Client Portal</span></span>
          </Link>
          <nav aria-label="Client Portal" className="flex flex-col gap-1">
            {[...tabs, ...desktopLinks].map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} aria-current={isActive(to) ? "page" : undefined} className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors",
                isActive(to) ? "bg-teal-900/60 text-teal-200" : "text-slate-400 hover:bg-white/5 hover:text-white"
              )}>
                <Icon size={19} aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 overflow-hidden pb-[88px] lg:pb-0">
          <Suspense fallback={<p role="status" className="p-6 text-sm text-slate-400">Loading page…</p>}>
            <Outlet />
          </Suspense>
        </main>

        <nav aria-label="Client Portal" className="fixed bottom-0 left-1/2 z-50 w-full max-w-[430px] -translate-x-1/2 border-t border-slate-100 bg-white pb-[env(safe-area-inset-bottom)] sm:max-w-2xl lg:hidden shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
          <div className="grid h-[68px] grid-cols-4 items-start">
            {tabs.map((tab) => {
              const active = isActive(tab.to);
              const Icon = tab.icon;

              if (tab.primary) {
                return (
                  <Link
                    key={tab.to}
                    to={tab.to}
                  aria-current={active ? "page" : undefined}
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
                  aria-current={active ? "page" : undefined}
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
