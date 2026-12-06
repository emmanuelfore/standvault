import { useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from 'motion/react';
import { Menu, Phone, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  onOpenAdminSignIn: () => void;
  onBookWalkthrough: () => void;
}

export function Navbar({ onOpenAdminSignIn, onBookWalkthrough }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY, scrollYProgress } = useScroll();
  useMotionValueEvent(scrollY, 'change', (position) => setScrolled(position > 24));
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 34,
    restDelta: 0.001,
  });

  const handleLinkClick = () => {
    setMobileOpen(false);
  };

  return (
    <header onKeyDown={(event) => {
      if (event.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
        mobileToggle.current?.focus();
      }
    }} className={`sticky top-0 z-40 border-b border-slate-200 transition-colors motion-reduce:transition-none ${
      scrolled && !mobileOpen ? 'bg-white/90 shadow-sm backdrop-blur-xl' : 'bg-white'
    }`}>
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-17 sm:h-20 flex items-center justify-between gap-2 lg:gap-5">
        {/* Zone 1: Single-line brand lockup */}
        <a
          href="#"
          className="inline-flex items-center gap-2 text-xl font-bold sm:gap-3 sm:text-2xl tracking-tight text-[#0D111C] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 rounded-sm"
        >
          <BrandMark className="size-7 text-[#0D111C] sm:size-9" />
          <span>StandVault</span>
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-7 text-base font-semibold text-slate-600"
        >
          <a
            href="#platform"
            className="whitespace-nowrap shrink-0 hover:text-[#0D111C] hover:underline underline-offset-4 decoration-primary-700/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 rounded-sm"
          >
            Platform
          </a>
          <a
            href="#workflow"
            className="whitespace-nowrap shrink-0 hover:text-[#0D111C] hover:underline underline-offset-4 decoration-primary-700/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 rounded-sm"
          >
            Workflow
          </a>
          <a
            href="#pricing"
            className="whitespace-nowrap shrink-0 hover:text-[#0D111C] hover:underline underline-offset-4 decoration-primary-700/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 rounded-sm"
          >
            Pricing
          </a>
          <button
            type="button"
            onClick={onOpenAdminSignIn}
            className="whitespace-nowrap shrink-0 text-slate-700 hover:text-[#0D111C] hover:underline underline-offset-4 decoration-primary-700/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 rounded-sm"
          >
            Sign in
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-1 shrink-0 sm:gap-3">
          <a
            href="tel:+263776344339"
            aria-label="Call StandVault on 077 634 4339"
            className="hidden min-h-11 min-w-9 min-[380px]:inline-flex items-center justify-center gap-2 rounded-lg text-primary-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary-700 sm:px-2"
          >
            <Phone className="size-4" aria-hidden="true" />
            <span className="hidden whitespace-nowrap text-sm font-semibold sm:inline lg:hidden xl:inline">077 634 4339</span>
          </a>
          <a href="/portal/login" className="hidden lg:inline-flex shrink-0 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold text-primary-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary-700 sm:px-3 sm:text-sm">
            Client Portal
          </a>
          <button
            type="button"
            onClick={onBookWalkthrough}
            className="hidden lg:inline-flex min-h-11 items-center justify-center px-2.5 sm:px-4 text-sm font-semibold text-white bg-primary-700 hover:bg-primary-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-700"
          >
            Request a demo
          </button>
          <a href={import.meta.env.BASE_URL + 'signup'} className="hidden lg:inline-flex min-h-11 items-center whitespace-nowrap rounded-lg bg-primary-700 px-3 text-sm font-semibold text-white hover:bg-primary-800 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-700">
            Sign up
          </a>

          <button
            type="button"
            ref={mobileToggle}
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? 'mobile-navigation' : undefined}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="lg:hidden inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700"
          >
            {mobileOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {/* Subtle reading progress hairline */}
      <motion.div
        style={{ scaleX }}
        aria-hidden="true"
        className="h-[2px] bg-primary-700 origin-left"
      />

      {/* Mobile navigation drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            id="mobile-navigation"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden max-h-[calc(100dvh-5.25rem)] overflow-y-auto bg-white border-b border-slate-200 px-4 py-4 space-y-1 shadow-lg"
          >
            <a
              href="#platform"
              onClick={handleLinkClick}
              className="flex items-center min-h-[44px] px-3 text-base font-medium text-slate-700 hover:text-[#0D111C] hover:bg-slate-50 rounded-lg"
            >
              Platform
            </a>
            <a
              href="#workflow"
              onClick={handleLinkClick}
              className="flex items-center min-h-[44px] px-3 text-base font-medium text-slate-700 hover:text-[#0D111C] hover:bg-slate-50 rounded-lg"
            >
              Workflow
            </a>
            <a
              href="#buyer-app"
              onClick={handleLinkClick}
              className="flex items-center min-h-[44px] px-3 text-base font-medium text-slate-700 hover:text-[#0D111C] hover:bg-slate-50 rounded-lg"
            >
              Buyer app
            </a>
            <a
              href="#trust"
              onClick={handleLinkClick}
              className="flex items-center min-h-[44px] px-3 text-base font-medium text-slate-700 hover:text-[#0D111C] hover:bg-slate-50 rounded-lg"
            >
              Trust
            </a>
            <a
              href="#pricing"
              onClick={handleLinkClick}
              className="flex items-center min-h-[44px] px-3 text-base font-medium text-slate-700 hover:text-[#0D111C] hover:bg-slate-50 rounded-lg"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAdminSignIn();
              }}
              className="w-full flex items-center min-h-[44px] text-left px-3 text-base font-medium text-slate-700 hover:text-[#0D111C] hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Sign in
            </button>
            <a
              href={import.meta.env.BASE_URL + 'signup'}
              onClick={handleLinkClick}
              className="flex min-h-11 items-center rounded-lg px-3 text-base font-semibold text-primary-700 hover:bg-slate-50"
            >
              Sign up
            </a>
            <button type="button" onClick={() => {
              setMobileOpen(false);
              onBookWalkthrough();
            }} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary-700 hover:bg-slate-50">Request a demo</button>
            <a
              href="/portal/login"
              className="flex items-center min-h-11 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
            >
              Client Portal
            </a>
            <a
              href="tel:+263776344339"
              className="flex items-center min-h-11 gap-2 px-3 text-sm font-medium text-primary-700 hover:bg-slate-50 rounded-lg sm:hidden"
            >
              <Phone className="size-4" aria-hidden="true" />
              077 634 4339
            </a>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
