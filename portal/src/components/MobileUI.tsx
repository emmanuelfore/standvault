import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Inbox, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../lib/utils';

export const money = (value: unknown, decimals = 0) => {
  const num = Number(value);
  return Number.isFinite(num)
    ? num.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : '0';
};

export const ScreenHeader = ({
  title,
  subtitle,
  back = false,
  action,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  action?: React.ReactNode;
}) => {
  const navigate = useNavigate();

  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-6 pb-5 bg-[#0b1220] border-b border-white/5">
      <div className="flex items-center gap-3 min-w-0">
        {back && (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 border border-white/10 text-white active:scale-95 transition"
            aria-label="Go back"
          >
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-[22px] font-black leading-tight tracking-tight text-white truncate">{title}</h1>
          {subtitle && <p className="mt-0.5 text-xs font-semibold text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
};

export const LogoutButton = ({ className }: { className?: string }) => {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={async () => {
        await logout();
        navigate('/login');
      }}
      className={cn(
        'grid h-10 w-10 place-items-center rounded-xl bg-white/5 border border-white/10 text-slate-400 active:scale-95 transition',
        className
      )}
      aria-label="Log out"
    >
      <LogOut size={20} />
    </button>
  );
};

export const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('rounded-3xl border border-white/[0.06] bg-[#0f172a] p-6', className)}>{children}</div>
);

export const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">{children}</h2>
);

export const Spinner = ({ label }: { label?: string }) => (
  <div className="flex min-h-[320px] flex-col items-center justify-center gap-4">
    <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-teal-600 border-t-transparent" />
    {label && <p className="text-sm font-medium text-slate-400">{label}</p>}
  </div>
);

export const EmptyState = ({ title, text }: { title: string; text: string }) => (
  <div className="flex flex-col items-center justify-center px-8 py-20 text-center">
    <div className="mb-5 grid h-20 w-20 place-items-center rounded-full bg-white/[0.03] text-slate-700">
      <Inbox size={36} strokeWidth={1.5} aria-hidden="true" />
    </div>
    <p className="text-lg font-black text-white">{title}</p>
    <p className="mt-2 max-w-[260px] text-sm leading-5 text-slate-500">{text}</p>
  </div>
);

export const Label = ({ children }: { children: React.ReactNode }) => (
  <label className="mb-2 block text-[11px] font-black uppercase tracking-[0.08em] text-slate-400">{children}</label>
);

export const Field = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('mb-5', className)}>{children}</div>
);

export const inputClass =
  'w-full rounded-xl border border-white/15 bg-slate-900/80 px-4 py-3.5 text-[15px] font-semibold text-white outline-none transition placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-500/20';

export const chipClass =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[9px] font-black uppercase tracking-wider';

export const StatusChip = ({ status }: { status: string }) => {
  const styles =
    status === 'VERIFIED' || status === 'APPROVED' || status === 'HEALTHY'
      ? 'bg-emerald-400/15 text-emerald-300'
      : status === 'PENDING'
        ? 'bg-amber-400/15 text-amber-300'
        : status === 'REJECTED' || status === 'ARREARS'
          ? 'bg-red-400/15 text-red-300'
          : 'bg-white/5 text-slate-400';

  return <span className={cn(chipClass, styles)}>{status}</span>;
};

export const LinkRow = ({
  to,
  icon,
  title,
  subtitle,
  iconClass = 'bg-indigo-500/10 text-teal-500',
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  iconClass?: string;
}) => (
  <Link
    to={to}
    className="flex items-center gap-4 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-4 active:bg-white/[0.06] transition"
  >
    <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', iconClass)}>{icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-black text-white">{title}</span>
      <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">{subtitle}</span>
    </span>
    <span className="text-slate-700">›</span>
  </Link>
);
