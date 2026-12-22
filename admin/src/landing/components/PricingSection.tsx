import { useState } from 'react';
import { Check } from 'lucide-react';

const FLAT_PRICE_PER_BUYER = 7;
const BUYER_PRESETS = [50, 100, 250, 500];

const included = [
  'Unlimited admin, finance, and site team seats',
  'Payment ledger and proof-of-payment review',
  'Client Portal, buyer statements, and document storage',
  'Separate project workspaces and an audit trail',
];

export function PricingSection() {
  const [buyerCount, setBuyerCount] = useState(100);
  const totalFee = buyerCount * FLAT_PRICE_PER_BUYER;

  return (
    <section id="pricing" className="bg-[#f2f5f7] py-16 sm:py-20 lg:py-28" aria-labelledby="pricing-title">
      <div className="mx-auto grid max-w-[1440px] gap-10 px-4 sm:px-6 md:grid-cols-[1fr_1fr] md:items-center lg:gap-20 lg:px-8">
        <div>
          <h2 id="pricing-title" className="flex flex-wrap items-baseline gap-x-4 gap-y-2 font-bold tracking-[-0.04em] text-slate-950">
            <span className="text-7xl leading-none text-teal-800 sm:text-8xl">${FLAT_PRICE_PER_BUYER}</span>
            <span className="text-3xl leading-tight sm:text-4xl">flat per buyer</span>
          </h2>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-700 sm:text-lg">
            Simple flat pricing based on your active buyers. No monthly subscription — team seats are included, and available stands are free.
          </p>
          <ul className="mt-8 grid gap-3.5 border-t border-slate-300 pt-6">
            {included.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm font-medium leading-relaxed text-slate-800 sm:text-base">
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-teal-800" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#10263d] p-5 text-white shadow-xl shadow-slate-900/15 sm:p-8 lg:p-10">
          <h3 className="text-xl font-bold tracking-tight sm:text-2xl">Estimate your total cost</h3>
          <div className="mt-6 border-b border-white/20 pb-6">
            <output htmlFor="buyer-count-slider" className="text-5xl font-bold leading-none tracking-[-0.04em] text-teal-200 tabular-nums">
              ${totalFee.toLocaleString()}<span className="ml-2 text-base font-medium tracking-normal text-slate-200">flat</span>
            </output>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <label htmlFor="buyer-count-slider" className="text-sm font-semibold text-slate-200">Active buyers</label>
            <span className="text-lg font-bold tabular-nums">{buyerCount.toLocaleString()}</span>
          </div>
          <input
            id="buyer-count-slider"
            type="range"
            min={10}
            max={1000}
            step={10}
            value={buyerCount}
            onChange={(event) => setBuyerCount(Number(event.target.value))}
            className="mt-2 block h-8 w-full cursor-pointer accent-teal-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-200"
          />
          <div aria-hidden="true" className="flex justify-between text-xs text-slate-200">
            <span>10 buyers</span>
            <span>1,000 buyers</span>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2" role="group" aria-label="Buyer count presets">
            {BUYER_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`${preset} buyers`}
                aria-pressed={buyerCount === preset}
                onClick={() => setBuyerCount(preset)}
                className={`min-h-11 cursor-pointer rounded-lg border px-1 text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-200 ${buyerCount === preset
                  ? 'border-teal-200 bg-teal-200 text-slate-950'
                  : 'border-white/25 text-white hover:bg-white/10'}`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
