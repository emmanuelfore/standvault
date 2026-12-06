/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import './index.css';
import { useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import { MotionConfig } from 'motion/react';
import { MessageCircle } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { PlatformBento } from './components/PlatformBento';
import { ProductTour } from './components/ProductTour';
import { WorkflowSection } from './components/WorkflowSection';
import { BuyerExperienceSection } from './components/BuyerExperienceSection';
import { PricingSection } from './components/PricingSection';
import { FinalCtaAndFooter } from './components/FinalCtaAndFooter';

const whatsappUrl = 'https://wa.me/263776344339';
const analyticsUrl = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '') + '/owner/landing-events';

function trackLandingEvent(event: string) {
  void fetch(analyticsUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => undefined);
}

export default function LandingPage() {
  const viewTracked = useRef(false);
  useEffect(() => {
    if (viewTracked.current) return;
    viewTracked.current = true;
    trackLandingEvent('landing_view');
  }, []);

  const trackLink = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a');
    if (!link) return;
    if (link.pathname === '/admin/signup') trackLandingEvent('signup_click');
    if (link.pathname === '/portal/login') trackLandingEvent('buyer_portal_click');
    if (['tel:', 'mailto:'].includes(link.protocol) || link.hostname === 'wa.me') trackLandingEvent('contact_click');
  };
  const bookWalkthrough = () => {
    trackLandingEvent('demo_click');
    const message = encodeURIComponent('Hi StandVault, I’d like to book a walkthrough for my development project.');
    window.open(whatsappUrl + '?text=' + message, '_blank', 'noopener,noreferrer');
  };
  const openLogin = () => {
    trackLandingEvent('admin_login_click');
    window.location.assign('/admin/login');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div data-landing onClickCapture={trackLink} className="standvault-landing min-h-screen flex flex-col font-sans bg-[#F8FAFC] text-[#0D111C]">
        <Navbar
          onOpenAdminSignIn={openLogin}
          onBookWalkthrough={bookWalkthrough}
        />

        <main className="flex-1">
          <HeroSection onBookWalkthrough={bookWalkthrough} />
          <ProductTour />
          <PlatformBento />
          <WorkflowSection />
          <BuyerExperienceSection />
          <PricingSection />
          <FinalCtaAndFooter
            onBookWalkthrough={bookWalkthrough}
            onOpenAdminSignIn={openLogin}
          />
        </main>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with StandVault on WhatsApp"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-30 inline-flex size-12 items-center justify-center gap-2 rounded-full bg-emerald-700 sm:w-auto sm:px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/20 transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 sm:bottom-6 sm:right-6"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      </div>
    </MotionConfig>
  );
}
