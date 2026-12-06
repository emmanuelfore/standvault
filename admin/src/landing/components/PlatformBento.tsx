import { FolderOpen, Map, ReceiptText } from 'lucide-react';

const featureGroups = [
  {
    title: 'Stand sales',
    icon: Map,
    surface: 'border-slate-200 bg-[#f2f5f7] text-slate-950',
    features: [
      {
        title: 'Track stand availability',
        description: 'See which stands are available, reserved, held, or allocated in the list or site map.',
      },
      {
        title: 'Manage purchases and allocations',
        description: 'Keep the buyer, allocated stand, contract value, and payment plan together.',
      },
    ],
  },
  {
    title: 'Collections',
    icon: ReceiptText,
    surface: 'border-[#10263d] bg-[#10263d] text-white shadow-xl shadow-slate-900/15 lg:-translate-y-4',
    featured: true,
    features: [
      {
        title: 'Verify proof of payment',
        description: 'Review submitted receipts and verify payments against the right buyer account.',
      },
      {
        title: 'Follow balances and transactions',
        description: 'See what each buyer has paid, what’s outstanding, and the history of payments and fees.',
      },
    ],
  },
  {
    title: 'Buyer records',
    icon: FolderOpen,
    surface: 'border-teal-900/15 bg-[#eaf4f1] text-slate-950',
    features: [
      {
        title: 'Keep buyer documents together',
        description: 'Store agreements and other purchase documents in the buyer’s Document Vault.',
      },
      {
        title: 'Give buyers self-service access',
        description: 'Let buyers view statements and submit proof of payment through the Client Portal.',
      },
    ],
  },
];

export function PlatformBento() {
  return (
    <section id="features" className="bg-white py-16 sm:py-20 lg:py-28" aria-labelledby="features-title">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <h2 id="features-title" className="max-w-4xl text-4xl font-bold leading-[1.04] tracking-[-0.04em] text-slate-950 sm:text-5xl lg:text-6xl">
          Manage sales, <span className="text-teal-800">collections,</span> and buyer records
        </h2>

        <div className="mt-9 grid gap-4 sm:mt-12 lg:mt-16 lg:grid-cols-[1fr_1.12fr_1fr] lg:gap-5">
          {featureGroups.map(({ title, icon: Icon, surface, featured, features }) => (
            <article key={title} className={`relative isolate overflow-hidden rounded-2xl border p-6 sm:p-8 ${surface}`}>
              {featured && (
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 -z-10 size-52 rotate-[-28deg] rounded-[2.5rem] border border-teal-200/25 bg-teal-300/5">
                  <div className="absolute inset-4 rounded-[1.75rem] border border-teal-200/20" />
                  <div className="absolute inset-8 rounded-xl border border-teal-200/15" />
                </div>
              )}
              <div className="flex items-center gap-3 sm:gap-4">
                <Icon className={`size-7 shrink-0 ${featured ? 'text-teal-200' : 'text-teal-800'}`} aria-hidden="true" />
                <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h3>
              </div>
              <ul role="list" className={`mt-7 divide-y border-t ${featured ? 'divide-white/20 border-white/20' : 'divide-slate-900/15 border-slate-900/15'}`}>
                {features.map((feature) => (
                  <li key={feature.title} className="py-4 last:pb-0">
                    <p className="text-base font-bold">{feature.title}</p>
                    <p className={`mt-1.5 max-w-sm text-sm leading-relaxed sm:text-base ${featured ? 'text-slate-200' : 'text-slate-700'}`}>
                      {feature.description}
                    </p>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
