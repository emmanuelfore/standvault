import { ArrowRight } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface FinalCtaAndFooterProps {
  onBookWalkthrough: () => void;
  onOpenAdminSignIn: () => void;
}

const footerLink = 'rounded-sm underline-offset-4 hover:text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';

export function FinalCtaAndFooter({
  onBookWalkthrough,
  onOpenAdminSignIn,
}: FinalCtaAndFooterProps) {
  return (
    <>
      <section id="demo" className="landing-section-cut landing-demo-surface relative isolate overflow-hidden bg-[#10263d] py-16 text-white sm:py-24 lg:py-32" aria-labelledby="demo-title">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_right,#195952,transparent_60%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-28 -z-10 size-64 rotate-[-28deg] rounded-[3rem] border border-teal-200/30 sm:right-8 sm:size-[30rem] lg:right-[10%]">
          <div className="absolute inset-6 rounded-[2.5rem] border border-teal-200/25 sm:inset-10" />
          <div className="absolute inset-12 rounded-[2rem] border border-teal-200/20 sm:inset-20" />
        </div>
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 id="demo-title" className="text-4xl font-bold leading-[1.04] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
              See StandVault in action
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
              Bring a project you’re working on. We’ll walk through how your team can allocate stands, verify payments, and give buyers access to their statements.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <button
                type="button"
                onClick={onBookWalkthrough}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-3 rounded-lg bg-teal-200 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-200"
              >
                Request a demo
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <a href="tel:+263776344339" className="inline-flex min-h-12 items-center font-semibold text-white underline decoration-teal-200/60 underline-offset-4 hover:decoration-teal-200">
                Call 077 634 4339
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-[#f2f5f7] text-slate-700">
        <div className="mx-auto max-w-[1440px] px-4 pb-24 pt-12 sm:px-6 sm:pt-16 lg:px-8">
          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_0.8fr_1fr]">
            <div>
              <a href="#" className="inline-flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-950">
                <BrandMark className="size-8" />
                <span>StandVault</span>
              </a>
              <p className="mt-4 max-w-xs text-sm leading-relaxed">
                Stand sales, payment verification, and buyer statements in one workspace.
              </p>
            </div>

            <nav aria-labelledby="footer-product">
              <h2 id="footer-product" className="font-bold text-slate-950">Product</h2>
              <ul className="mt-3 grid gap-3 text-sm">
                <li><a className={footerLink} href="#platform">Project Overview</a></li>
                <li><a className={footerLink} href="#features">Features</a></li>
                <li><a className={footerLink} href="#workflow">Workflow</a></li>
                <li><a className={footerLink} href="#buyer-app">Buyer experience</a></li>
                <li><a className={footerLink} href="#trust">Project safeguards</a></li>
                <li><a className={footerLink} href="#pricing">Pricing</a></li>
              </ul>
            </nav>

            <nav aria-labelledby="footer-access">
              <h2 id="footer-access" className="font-bold text-slate-950">Sign in</h2>
              <ul className="mt-3 grid gap-3 text-sm">
                <li><button type="button" onClick={onOpenAdminSignIn} className={footerLink + ' cursor-pointer'}>Admin sign in</button></li>
                <li><a className={footerLink} href="/portal/login">Client Portal</a></li>
              </ul>
            </nav>

            <div>
              <h2 className="font-bold text-slate-950">Contact</h2>
              <ul className="mt-3 grid gap-3 break-words text-sm">
                <li><a className={footerLink} href="mailto:hello@standvault.co.zw">hello@standvault.co.zw</a></li>
                <li><a className={footerLink} href="tel:+263776344339">077 634 4339</a></li>
              </ul>
            </div>
          </div>

          <p className="mt-10 border-t border-slate-300 pt-6 text-xs text-slate-600">© {new Date().getFullYear()} StandVault. All rights reserved.</p>
        </div>
      </footer>
    </>
  );
}
