import { motion, useReducedMotion } from 'motion/react';
import overview from '../assets/images/admin-project-overview.png';

export function ProductTour() {
  const reducedMotion = useReducedMotion();

  return (
    <section id="platform" className="landing-section-cut landing-overview-surface border-b border-slate-200 bg-slate-100 py-16 sm:py-24" aria-labelledby="product-tour-title">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid items-end gap-4 border-t border-slate-300 pt-6 lg:grid-cols-[1fr_0.75fr] lg:gap-14">
          <h2 id="product-tour-title" className="max-w-xl text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-slate-950 sm:text-5xl">
            A clear view of every project
          </h2>
          <p className="max-w-lg text-base leading-relaxed text-slate-600 lg:justify-self-end">
            See how many buyers are on a project, how much you’ve collected, what’s outstanding, and which proofs of payment are waiting for review.
          </p>
        </div>
        <motion.figure
          className="mt-8 rounded-2xl border border-slate-300/80 bg-white p-2 shadow-xl shadow-slate-900/10 sm:mt-10 sm:p-3"
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: reducedMotion ? 0 : 0.45, ease: 'easeOut' }}
        >
          <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
            <img
              src={overview}
              alt="Greenbrook Developments project overview showing total buyers, collections, outstanding balances, and pending proofs of payment."
              loading="lazy"
              decoding="async"
              className="block h-auto w-full"
            />
          </div>
          <figcaption className="px-2 py-2 text-sm text-slate-600">Greenbrook Developments project overview</figcaption>
        </motion.figure>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-600">
          Buyers submit proof of payment and view their statements in the Client Portal. Your team reviews those submissions in StandVault and verifies payments against buyer accounts.
        </p>
      </div>
    </section>
  );
}
