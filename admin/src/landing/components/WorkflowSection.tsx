import { BarChart3, Building2, ClipboardCheck, Map, ReceiptText, ShieldCheck, Users } from 'lucide-react';

const steps = [
  { title: 'Set up the project', detail: 'Define phases, payment terms, and team access.', icon: Building2 },
  { title: 'Import the stands', detail: 'Add plot sizes, prices, and availability.', icon: Map },
  { title: 'Allocate to buyers', detail: 'Link each purchase to its stand and payment plan.', icon: Users },
  { title: 'Verify payments', detail: 'Review receipts submitted through the Client Portal.', icon: ClipboardCheck },
  { title: 'Update balances', detail: 'Post approved payments and keep statements current.', icon: ReceiptText },
  { title: 'Review collections', detail: 'See what’s collected, outstanding, and overdue.', icon: BarChart3 },
];

const safeguards = [
  'Separate project workspaces',
  'Documents linked to buyer records',
  'Audit trail for payment actions',
  'Mobile access for buyers',
];

export function WorkflowSection() {
  return (
    <section id="workflow" className="landing-section-cut landing-workflow-surface py-20 text-white lg:py-28" aria-labelledby="workflow-title">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <h2 id="workflow-title" className="max-w-3xl text-4xl font-bold leading-[1.06] tracking-[-0.04em] sm:text-5xl">
          From first stand to final statement
        </h2>

        <ol role="list" className="mt-10 rounded-2xl border border-teal-100/20 bg-slate-950/35 px-5 py-6 sm:mt-12 sm:p-8 xl:grid xl:grid-cols-6">
          {steps.map(({ title, detail, icon: Icon }, index) => (
            <li key={title} className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 pb-7 last:pb-0 xl:block xl:pb-0 xl:pr-5">
              {index < steps.length - 1 && (
                <span className="absolute bottom-0 left-6 top-6 w-px bg-teal-300/45 xl:bottom-auto xl:h-px xl:w-full" aria-hidden="true" />
              )}
              <span className="relative flex size-12 items-center justify-center rounded-xl border border-teal-300/55 bg-[#10263d] text-teal-200">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div className="relative pt-0.5 xl:mt-5">
                <p className="text-xs font-semibold tabular-nums text-teal-200">Step {index + 1}</p>
                <h3 className="mt-1.5 text-lg font-semibold leading-tight">{title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-200">{detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <ul id="trust" className="mt-7 grid scroll-mt-24 gap-x-8 gap-y-3 border-t border-teal-100/20 pt-6 text-sm text-slate-200 sm:grid-cols-2 xl:grid-cols-4">
          {safeguards.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal-300" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
