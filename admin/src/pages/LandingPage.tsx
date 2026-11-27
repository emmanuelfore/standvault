import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderCheck,
  Home,
  LockKeyhole,
  MapPinned,
  Plus,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  UsersRound,
  WalletCards
} from 'lucide-react';

const asset = (name: string) => `${import.meta.env.BASE_URL}${name}`;

const features = [
  {
    icon: MapPinned,
    title: 'Stand inventory',
    text: 'Track every plot from available to allocated, with ownership and project context attached.'
  },
  {
    icon: WalletCards,
    title: 'Collections control',
    text: 'See paid, due, overdue and verified amounts without rebuilding spreadsheets every week.'
  },
  {
    icon: UploadCloud,
    title: 'Proof review',
    text: 'Buyers submit POP, admins approve it, and the ledger updates from one clean workflow.'
  },
  {
    icon: FileText,
    title: 'Statements and documents',
    text: 'Give purchasers self-service access to balances, statements, agreements and notices.'
  },
  {
    icon: UsersRound,
    title: 'Buyer self-service',
    text: 'Cut office follow-ups with a clear mobile-ready account view for every purchaser.'
  },
  {
    icon: ShieldCheck,
    title: 'Permissioned operations',
    text: 'Keep system admins, project teams and purchasers in the right data lane.'
  }
] as const;

const workflow = [
  [Building2, 'Create project'],
  [MapPinned, 'Load stands'],
  [UsersRound, 'Add buyers'],
  [UploadCloud, 'Review POP'],
  [ReceiptText, 'Update ledger'],
  [BarChart3, 'Report live']
] as const;

const trustItems = [
  [LockKeyhole, 'Tenant-isolated workspaces'],
  [FolderCheck, 'Document-ready buyer records'],
  [ClipboardCheck, 'Audit trail for payment actions'],
  [Smartphone, 'Mobile purchaser access']
] as const;

const ledgerRows = [
  ['Apr 15', 'Bank transfer · CBZ', '+$5,000', 'text-landing-accent'],
  ['Apr 12', 'Monthly instalment', '-$1,200', 'text-red-400'],
  ['Apr 10', 'Proof submitted', 'Pending', 'text-amber-400']
] as const;

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-landing-accent">{children}</p>
);

const SectionHeading = ({ title, text }: { title: string; text: string }) => (
  <div className="mx-auto mb-12 max-w-3xl text-center">
    <SectionLabel>Why StandVault</SectionLabel>
    <h2 className="text-3xl font-semibold leading-[1.1] tracking-tight text-landing-fg sm:text-4xl md:text-5xl">{title}</h2>
    <p className="mt-5 text-base leading-7 text-landing-muted-text sm:text-lg">{text}</p>
  </div>
);

const ImagePanel = ({ src, alt, className = '' }: { src: string; alt: string; className?: string }) => (
  <div
    className={`overflow-hidden rounded-lg border border-landing-border bg-landing-card shadow-xl shadow-black/30 ${className}`}
  >
    <img
      src={src}
      alt={alt}
      className="h-full w-full object-cover"
      onError={(event) => {
        (event.currentTarget.closest('div') as HTMLElement | null)?.style.setProperty('display', 'none');
      }}
    />
  </div>
);

const PhotoInset = ({
  src,
  alt,
  caption,
  className = ''
}: {
  src: string;
  alt: string;
  caption: string;
  className?: string;
}) => (
  <figure
    className={`flex flex-col overflow-hidden rounded-lg border border-landing-border bg-landing-card shadow-xl shadow-black/40 ${className}`}
  >
    <div className="min-h-0 flex-1">
      <img
        src={src}
        alt={alt}
        className="h-full w-full object-cover"
        onError={(event) => {
          (event.currentTarget.closest('figure') as HTMLElement | null)?.style.setProperty('display', 'none');
        }}
      />
    </div>
    <figcaption className="shrink-0 border-t border-white/10 bg-landing-bg/90 px-3 py-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-landing-muted-text">
      {caption}
    </figcaption>
  </figure>
);

const StandRecordCard = () => (
  <div className="rounded-xl border border-landing-border bg-landing-card/95 p-5 shadow-2xl shadow-black/50 backdrop-blur-md">
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-landing-accent/15 text-landing-accent">
          <MapPinned size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-landing-muted-text">Stand record</p>
          <p className="truncate text-lg font-semibold text-landing-fg">Plot B-14 · Block 2</p>
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-landing-accent/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-landing-accent">
        <span className="h-1.5 w-1.5 rounded-full bg-landing-accent" />
        Allocated
      </span>
    </div>
    <div className="mt-5 grid grid-cols-2 gap-3">
      <div className="rounded-lg bg-landing-muted/80 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-landing-muted-text">Buyer</p>
        <p className="mt-1 truncate text-sm font-semibold text-landing-fg">T. Moyo</p>
      </div>
      <div className="rounded-lg bg-landing-muted/80 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-landing-muted-text">Balance</p>
        <p className="mt-1 text-sm font-semibold text-landing-fg">$4,250</p>
      </div>
    </div>
    <div className="mt-4">
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-landing-muted-text">
        <span>Payment plan</span>
        <span className="text-landing-accent">68% paid</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-landing-muted">
        <div className="h-full w-[68%] rounded-full bg-landing-accent" />
      </div>
    </div>
    <p className="mt-4 border-t border-landing-border/70 pt-3 text-[9px] uppercase tracking-[0.14em] text-landing-muted-text">
      Example record · not live data
    </p>
  </div>
);

const LedgerPreview = () => (
  <div className="mt-8 rounded-lg border border-landing-border bg-landing-bg/60 p-4">
    <div className="mb-3 flex items-center justify-between">
      <p className="text-xs font-semibold text-landing-fg">Sample ledger</p>
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-landing-muted-text">Example</span>
    </div>
    <div className="flex flex-col gap-2">
      {ledgerRows.map(([date, label, amount, tone]) => (
        <div key={label} className="flex items-center justify-between gap-3 rounded-lg bg-landing-muted/70 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-landing-fg">{label}</p>
            <p className="text-[10px] text-landing-muted-text">{date}</p>
          </div>
          <span className={`shrink-0 text-sm font-semibold ${tone}`}>{amount}</span>
        </div>
      ))}
    </div>
  </div>
);

const PhonePreview = () => (
  <div className="relative mx-auto w-[286px] rounded-[36px] border-[9px] border-landing-border bg-landing-border shadow-[0_30px_70px_rgba(0,0,0,0.55)]">
    <div className="overflow-hidden rounded-[28px] bg-[#111827]">
      <div className="flex items-center justify-between px-5 pb-4 pt-9">
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Property dashboard</p>
          <p className="mt-1 text-lg font-semibold text-white">Welcome back, Tapiwa</p>
        </div>
        <div className="grid h-8 w-8 place-items-center rounded bg-white/5 text-slate-400">
          <ReceiptText size={15} aria-hidden="true" />
        </div>
      </div>
      <div className="px-4">
        <div className="rounded-lg border border-white/10 bg-[#0f172a] p-5">
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Current arrears</p>
          <p className="mt-2 text-3xl font-semibold text-landing-accent">$1,240</p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-[68%] rounded-full bg-landing-accent" />
          </div>
          <p className="mt-2 text-[10px] font-semibold text-landing-accent">68% complete</p>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-lg bg-landing-accent p-4">
          <div className="grid h-9 w-9 place-items-center rounded bg-landing-accent-ink/15 text-landing-accent-ink">
            <Plus size={18} aria-hidden="true" />
          </div>
          <div>
            <p className="text-[13px] font-semibold text-landing-accent-ink">Submit proof of payment</p>
            <p className="text-[10px] text-landing-accent-ink/80">Notify office of a new transfer</p>
          </div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-4 border-t border-white/10 bg-white py-3 text-slate-600">
        <div className="flex flex-col items-center gap-1 text-teal-700">
          <Home size={17} aria-hidden="true" /> <span className="text-[8px] font-semibold uppercase">Home</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <ReceiptText size={17} aria-hidden="true" /> <span className="text-[8px] font-semibold uppercase">Statement</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Plus size={17} aria-hidden="true" /> <span className="text-[8px] font-semibold uppercase">POP</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <FileText size={17} aria-hidden="true" /> <span className="text-[8px] font-semibold uppercase">Docs</span>
        </div>
      </div>
    </div>
  </div>
);

const LandingPage = () => {
  return (
    <main data-landing className="relative min-h-screen overflow-hidden bg-landing-bg text-landing-fg">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(34,197,94,0.14),transparent_38%),radial-gradient(circle_at_88%_8%,rgba(71,85,105,0.2),transparent_32%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:64px_64px]"
      />

      <header className="sticky top-0 z-50 border-b border-landing-border/60 bg-landing-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <img src={asset('logo.png')} alt="StandVault" className="h-10 w-10 rounded-lg object-cover" />
            <span className="text-base font-semibold tracking-tight sm:text-lg">StandVault</span>
          </Link>
          <nav className="hidden items-center gap-7 text-[11px] font-semibold uppercase tracking-[0.14em] text-landing-muted-text md:flex">
            <a href="#platform" className="transition-colors duration-200 hover:text-landing-accent">Platform</a>
            <a href="#workflow" className="transition-colors duration-200 hover:text-landing-accent">Workflow</a>
            <a href="#buyers" className="transition-colors duration-200 hover:text-landing-accent">Buyer app</a>
            <a href="#trust" className="transition-colors duration-200 hover:text-landing-accent">Trust</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="hidden rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-landing-muted-text transition-colors duration-200 hover:bg-white/5 hover:text-landing-fg sm:block">
              Admin sign in
            </Link>
            <Link to="/signup" className="inline-flex items-center gap-2 rounded-lg bg-landing-accent px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-landing-accent-ink transition-colors duration-200 hover:bg-landing-accent/90">
              Create workspace
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-24 pt-14 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:px-8 lg:pb-32 lg:pt-20">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded border border-landing-accent/30 bg-landing-accent/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-landing-accent">
            <ClipboardCheck size={15} aria-hidden="true" />
            Built for housing project teams
          </span>
          <h1 className="mt-6 max-w-3xl text-4xl font-semibold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
            Every stand. Every buyer.
            <span className="mt-2 block text-landing-accent">
              One live record.
            </span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-landing-muted-text sm:text-lg">
            StandVault replaces scattered spreadsheets and WhatsApp threads with one operating system for housing projects — from allocation to final statement.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/signup" className="inline-flex items-center justify-center gap-3 rounded-lg bg-landing-accent px-6 py-4 text-xs font-semibold uppercase tracking-[0.12em] text-landing-accent-ink transition-colors duration-200 hover:bg-landing-accent/90">
              Create workspace
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a href="#workflow" className="inline-flex items-center justify-center rounded-lg border border-landing-border bg-landing-card/60 px-6 py-4 text-xs font-semibold uppercase tracking-[0.12em] text-landing-fg transition-colors duration-200 hover:bg-landing-card">
              See how it works
            </a>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-landing-muted-text">
            {['No duplicate ledgers', 'No receipt chasing', 'No guesswork'].map((item) => (
              <span key={item} className="flex items-center gap-2">
                <Check size={15} className="text-landing-accent" aria-hidden="true" />
                {item}
              </span>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[560px] lg:ml-auto">
          <div aria-hidden="true" className="pointer-events-none absolute -inset-6 rounded-full bg-landing-accent/5 blur-3xl" />

          <div className="relative">
            <figure className="relative overflow-hidden rounded-xl border border-landing-border bg-landing-card shadow-2xl shadow-black/50">
              <img
                src={asset('hero-splash.png')}
                alt="StandVault housing development overview"
                className="h-[230px] w-full object-cover sm:h-[270px]"
              />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-landing-bg via-landing-bg/85 to-transparent px-4 pb-4 pt-14">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-landing-accent">Project overview</p>
                  <p className="mt-1 text-sm font-semibold text-landing-fg">Stand allocation, in context</p>
                </div>
                <span className="hidden shrink-0 rounded border border-white/15 bg-white/5 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-landing-muted-text sm:block">
                  Field view
                </span>
              </figcaption>
            </figure>
            <div className="absolute -bottom-5 left-4 z-20 flex max-w-[calc(100%-2rem)] items-center gap-2.5 rounded-lg border border-landing-accent/40 bg-landing-bg/95 px-3.5 py-2.5 shadow-xl shadow-black/50 backdrop-blur">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-landing-accent/15 text-landing-accent">
                <CheckCircle2 size={16} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-landing-fg">POP approved</p>
                <p className="truncate text-[10px] text-landing-muted-text">Ledger updated instantly</p>
              </div>
            </div>
          </div>

          <div className="mt-10 grid items-stretch gap-3 sm:grid-cols-[0.8fr_1.2fr]">
            <div className="hidden gap-3 sm:grid">
              <PhotoInset
                src={asset('standvault-office.png')}
                alt="StandVault office operations"
                caption="Office operations"
                className="h-[118px]"
              />
              <PhotoInset
                src={asset('standvault-field.png')}
                alt="StandVault field project view"
                caption="Site verification"
                className="h-[118px]"
              />
            </div>
            <StandRecordCard />
          </div>
        </div>
      </section>

      <section className="relative border-y border-landing-border/60 bg-landing-card/50">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-y-6 px-4 py-8 sm:px-6 md:grid-cols-4 lg:px-8">
          {[
            ['1', 'source of truth'],
            ['24/7', 'buyer access'],
            ['Minutes', 'to approve POP'],
            ['Audit', 'ready records']
          ].map(([value, label]) => (
            <div key={label}>
              <p className="text-2xl font-semibold text-landing-accent sm:text-3xl">{value}</p>
              <p className="mt-1 text-sm font-medium text-landing-muted-text">{label}</p>
            </div>
          ))}
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-landing-border/60 px-4 py-5 sm:px-6 lg:px-8">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-landing-muted-text">
            Built for daily operations, not demo theatre
          </p>
          <Link to="/signup" className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-landing-accent transition-colors duration-200 hover:text-landing-fg">
            Open a workspace
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section id="platform" className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <SectionHeading
          title="Built around the work your team actually does"
          text="Keep the daily operating layer practical: clear records, faster reconciliations, and fewer scattered conversations."
        />
        <div className="grid gap-4 md:grid-cols-3">
          <article className="rounded-lg border border-landing-accent/30 bg-landing-accent/[0.06] p-7 md:col-span-2">
            <span className="mb-6 grid h-12 w-12 place-items-center rounded-lg bg-landing-accent/15 text-landing-accent">
              <WalletCards size={24} aria-hidden="true" />
            </span>
            <h3 className="text-xl font-semibold">Collections you can trust</h3>
            <p className="mt-3 max-w-2xl leading-7 text-landing-muted-text">
              Every payment, fee and reversal lands in one chronological ledger. Balances update as POPs are verified, so your team and your buyers always see the same number.
            </p>
            <LedgerPreview />
          </article>
          {features.slice(0, 2).map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-lg border border-landing-border bg-landing-card/70 p-7 transition-colors duration-200 hover:border-landing-accent/40 hover:bg-landing-card">
              <span className="mb-6 grid h-12 w-12 place-items-center rounded-lg bg-landing-accent/10 text-landing-accent">
                <Icon size={24} aria-hidden="true" />
              </span>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-3 leading-7 text-landing-muted-text">{text}</p>
            </article>
          ))}
          {features.slice(2).map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-lg border border-landing-border bg-landing-card/70 p-7 transition-colors duration-200 hover:border-landing-accent/40 hover:bg-landing-card">
              <span className="mb-6 grid h-12 w-12 place-items-center rounded-lg bg-landing-accent/10 text-landing-accent">
                <Icon size={24} aria-hidden="true" />
              </span>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-3 leading-7 text-landing-muted-text">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="workflow" className="relative mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <SectionLabel>Workflow</SectionLabel>
            <h2 className="text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl md:text-5xl">
              From first stand to final statement.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-8 text-landing-muted-text sm:text-lg">
              The workflow follows how housing teams already operate — without the manual chasing and duplicate records.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-3">
              {trustItems.map(([Icon, text]) => (
                <div key={text} className="rounded-lg border border-landing-border bg-landing-card/70 p-4">
                  <Icon className="mb-3 text-landing-accent" size={20} aria-hidden="true" />
                  <p className="text-sm font-semibold leading-5 text-landing-fg">{text}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="relative rounded-lg border border-landing-border bg-landing-card/70 p-5 sm:p-7">
            <div className="absolute left-8 right-8 top-16 hidden h-px bg-landing-accent/30 sm:block" />
            <div className="relative grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {workflow.map(([Icon, title], index) => (
                <div key={title} className="rounded-lg border border-landing-border/70 bg-landing-muted/60 p-5">
                  <div className="mb-5 flex items-center justify-between">
                    <Icon className="text-landing-accent" size={22} aria-hidden="true" />
                    <span className="text-xs font-semibold text-landing-muted-text">0{index + 1}</span>
                  </div>
                  <p className="font-semibold">{title}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="buyers" className="relative mx-auto max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-lg border border-landing-border bg-landing-card/40">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_0.9fr]">
            <div className="p-8 sm:p-12 lg:p-14">
              <SectionLabel>Buyer experience</SectionLabel>
              <h2 className="text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl md:text-5xl">
                Give purchasers the same clarity on their phone.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-8 text-landing-muted-text sm:text-lg">
                StandVault’s buyer app and portal show live balances, statements, documents and proof-of-payment status — without another call to the office.
              </p>
              <div className="mt-8 flex flex-col gap-3">
                {['See exactly what has been paid', 'Submit proof in a few taps', 'Download statements anytime'].map((item) => (
                  <div key={item} className="flex items-center gap-3 text-sm font-semibold text-landing-fg">
                    <span className="grid h-7 w-7 place-items-center rounded bg-landing-accent/15 text-landing-accent">
                      <Check size={15} aria-hidden="true" />
                    </span>
                    {item}
                  </div>
                ))}
              </div>
            </div>
            <div className="relative flex justify-center bg-[radial-gradient(circle_at_center,rgba(34,197,94,0.14),transparent_65%)] px-6 pb-14 pt-10 lg:self-stretch lg:py-14">
              <PhonePreview />
            </div>
          </div>
        </div>
      </section>

      <section id="trust" className="relative mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-lg border border-landing-border bg-landing-card/40">
          <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
            <div className="p-8 sm:p-10 lg:p-12">
              <SectionLabel>Control and confidence</SectionLabel>
              <h2 className="max-w-2xl text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl md:text-5xl">
                Give buyers confidence. Give your team control.
              </h2>
              <p className="mt-5 max-w-2xl text-base leading-8 text-landing-muted-text sm:text-lg">
                Every payment, document and allocation stays visible enough for daily work and structured enough for audit trails.
              </p>
              <Link to="/signup" className="mt-8 inline-flex items-center gap-3 rounded-lg bg-landing-accent px-6 py-4 text-xs font-semibold uppercase tracking-[0.12em] text-landing-accent-ink transition-colors duration-200 hover:bg-landing-accent/90">
                Start your workspace
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <ImagePanel
              src={asset('standvault-pop-review.png')}
              alt="Proof of payment review workflow"
              className="min-h-[320px] rounded-none border-0 border-t border-landing-border lg:border-l lg:border-t-0"
            />
          </div>
        </div>
      </section>

      <footer className="relative mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-10 text-sm text-landing-muted-text sm:px-6 md:flex-row lg:px-8">
        <div className="flex items-center gap-3">
          <img src={asset('logo.png')} alt="StandVault" className="h-8 w-8 rounded object-cover" />
          <p>© 2026 StandVault. All rights reserved.</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[10px] font-semibold uppercase tracking-[0.12em]">
          <a href="#platform" className="transition-colors duration-200 hover:text-landing-accent">Platform</a>
          <a href="#workflow" className="transition-colors duration-200 hover:text-landing-accent">Workflow</a>
          <a href="#buyers" className="transition-colors duration-200 hover:text-landing-accent">Buyer app</a>
          <Link to="/login" className="transition-colors duration-200 hover:text-landing-accent">Admin sign in</Link>
        </div>
      </footer>
    </main>
  );
};

export default LandingPage;
