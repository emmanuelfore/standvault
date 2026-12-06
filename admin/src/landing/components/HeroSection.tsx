import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowRight, Check, CheckCircle2, Clock, MapPin } from 'lucide-react';

import AERIAL_IMAGE_URL from '../assets/images/zimbabwe_housing_development_1795782726238.jpg';

interface HeroSectionProps {
  onBookWalkthrough: () => void;
}

type StandStatus = 'sold' | 'reserved' | 'available';

interface StandSample {
  id: string;
  plot: string;
  block: string;
  size: string;
  status: StandStatus;
  statusLabel: string;
  buyerLine: string;
  price: string;
  paid: string;
  outstanding: string;
  paidPercent: number;
  ledgerNote: string;
  pinPosition: { top: string; left: string };
}

const STAND_SAMPLES: StandSample[] = [
  {
    id: 'B-14',
    plot: 'Plot B-14',
    block: 'Block 2',
    size: '450 m²',
    status: 'sold',
    statusLabel: 'Sold · Active plan',
    buyerLine: 'Allocated · Verified instalments',
    price: '$22,500',
    paid: '$15,300',
    outstanding: '$7,200',
    paidPercent: 68,
    ledgerNote: 'Transfer verified · Statement current',
    pinPosition: { top: '67%', left: '68%' },
  },
  {
    id: 'A-08',
    plot: 'Plot A-08',
    block: 'Block 1',
    size: '400 m²',
    status: 'reserved',
    statusLabel: 'Reserved · POP in review',
    buyerLine: 'Deposit submitted via Client Portal',
    price: '$20,000',
    paid: '$3,000',
    outstanding: '$17,000',
    paidPercent: 15,
    ledgerNote: '1 POP awaiting finance review',
    pinPosition: { top: '66%', left: '29%' },
  },
  {
    id: 'C-21',
    plot: 'Plot C-21',
    block: 'Block 3',
    size: '500 m²',
    status: 'available',
    statusLabel: 'Available · Surveyed',
    buyerLine: 'Open in project inventory',
    price: '$24,000',
    paid: '$0',
    outstanding: '$24,000',
    paidPercent: 0,
    ledgerNote: 'Ready for allocation & payment plan',
    pinPosition: { top: '45%', left: '47%' },
  },
];

const STATUS_STYLES: Record<
  StandStatus,
  {
    dot: string;
    badge: string;
    bar: string;
    pinRing: string;
  }
> = {
  sold: {
    dot: 'bg-emerald-400',
    badge: 'bg-emerald-400/15 text-emerald-200 ring-1 ring-inset ring-emerald-400/35',
    bar: 'bg-emerald-400',
    pinRing: 'ring-emerald-300/55',
  },
  reserved: {
    dot: 'bg-amber-400',
    badge: 'bg-amber-400/15 text-amber-200 ring-1 ring-inset ring-amber-400/35',
    bar: 'bg-amber-400',
    pinRing: 'ring-amber-300/55',
  },
  available: {
    dot: 'bg-sky-300',
    badge: 'bg-sky-400/15 text-sky-200 ring-1 ring-inset ring-sky-300/35',
    bar: 'bg-sky-300',
    pinRing: 'ring-sky-300/55',
  },
};

const ASSURANCES = [
  'Stand inventory',
  'Payment verification',
  'Buyer statements',
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function HeroSection({ onBookWalkthrough }: HeroSectionProps) {
  const [imgError, setImgError] = useState(false);
  const [standIdx, setStandIdx] = useState(0);
  const visualRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reducedMotion = useReducedMotion();

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % STAND_SAMPLES.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + STAND_SAMPLES.length) % STAND_SAMPLES.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = STAND_SAMPLES.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setStandIdx(nextIdx);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const mouseX = useMotionValue(52);
  const mouseY = useMotionValue(46);
  const smoothX = useSpring(mouseX, { stiffness: 220, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 220, damping: 28 });
  const crosshairGlow = useMotionTemplate`radial-gradient(240px circle at ${smoothX}% ${smoothY}%, rgba(45, 212, 191, 0.16), transparent 72%)`;

  const activeStand = STAND_SAMPLES[standIdx];
  const activeStyle = STATUS_STYLES[activeStand.status];

  const { scrollYProgress } = useScroll({
    target: visualRef,
    offset: ['start end', 'end start'],
  });

  const imageScale = useTransform(scrollYProgress, [0, 1], [1.01, 1.07]);
  const imageY = useTransform(scrollYProgress, [0, 1], [-5, 9]);

  const handleMapPointerMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    mouseX.set(xPct);
    mouseY.set(yPct);
  };

  return (
    <section className="landing-hero-surface relative overflow-hidden pb-14 pt-8 sm:pb-20 sm:pt-12 lg:pb-24 lg:pt-14">
      <div
        aria-hidden="true"
        className="landing-hero-grid pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[62%] [mask-image:radial-gradient(ellipse_85%_80%_at_78%_38%,black_15%,transparent_80%)]"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16">
          {/* Left column: Editorial proposition */}
          <div className="lg:col-span-5 xl:col-span-5 flex flex-col justify-center">
            <h1 className="max-w-[15.5ch] text-[clamp(2.35rem,7.2vw,3.15rem)] sm:text-[clamp(2.85rem,5vw,3.65rem)] lg:text-[clamp(2.85rem,3.9vw,4.15rem)] font-extrabold leading-[1.03] tracking-[-0.038em] text-[#10263d] [text-wrap:balance]">
              Know which stands are sold,{' '}
              <span className="text-[#0f766e]">who’s paid, and what’s outstanding.</span>
            </h1>

            <p className="mt-5 sm:mt-6 max-w-[46ch] text-[15.5px] sm:text-[17px] leading-[1.65] text-slate-600">
              Manage stand inventory, verify buyer payments, and give buyers access to their statements across your developments.
            </p>

            <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <motion.button
                type="button"
                onClick={onBookWalkthrough}
                whileHover={reducedMotion ? undefined : { y: -1.5 }}
                whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="group inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#0f766e] px-6 py-3 text-[15px] font-semibold text-white shadow-[0_12px_24px_-10px_rgba(15,118,110,0.65)] transition-colors hover:bg-[#115e59] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f766e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f5f7]"
              >
                <span>Request a demo</span>
                <ArrowRight
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </motion.button>

              <motion.a
                href="#platform"
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="inline-flex min-h-[50px] items-center justify-center rounded-xl border border-slate-300/90 bg-white px-5 py-3 text-[15px] font-semibold text-[#10263d] shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f766e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f5f7]"
              >
                See the platform
              </motion.a>
            </div>

            <ul className="mt-8 sm:mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-slate-300/80 pt-5 sm:pt-6 text-[13.5px] font-semibold text-slate-700">
              {ASSURANCES.map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-teal-800/10 text-teal-800">
                    <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" />
                  </span>
                  <span className="whitespace-nowrap">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right column: Framed interactive aerial stand map + docked ledger panel */}
          <div className="lg:col-span-7 xl:col-span-7" ref={visualRef}>
            <div className="rounded-[1.75rem] bg-white/90 p-2 shadow-[0_28px_70px_-24px_rgba(16,38,61,0.28),0_2px_10px_rgba(16,38,61,0.06)] ring-1 ring-slate-900/10 sm:p-2.5">
              <div className="overflow-hidden rounded-[1.35rem] bg-[#0B1524]">
                {/* Top Region: Unobstructed Aerial Development Viewport */}
                <div
                  onMouseMove={handleMapPointerMove}
                  className="relative h-[250px] sm:h-[325px] lg:h-[365px] w-full overflow-hidden bg-slate-950"
                >
                  {!imgError ? (
                    <motion.img
                      style={reducedMotion ? undefined : { scale: imageScale, y: imageY }}
                      src={AERIAL_IMAGE_URL}
                      alt="Aerial view of a residential housing development with surveyed stands and paved roads"
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      className="absolute inset-0 h-full w-full object-cover object-center will-change-transform"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-[#0E3A36] p-8 text-slate-300">
                      <MapPin className="mb-3 size-8 text-emerald-400" aria-hidden="true" />
                      <p className="text-center text-sm font-medium">
                        Aerial view of a housing development with surveyed stands
                      </p>
                    </div>
                  )}

                  {/* Controlled atmospheric scrim for top pill and pin legibility */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#09131F]/45 via-transparent 42% to-[#0B1524]/45"
                  />

                  {/* Pointer-reactive surveyor spotlight */}
                  {!reducedMotion && (
                    <motion.div
                      aria-hidden="true"
                      style={{ background: crosshairGlow }}
                      className="pointer-events-none absolute inset-0 z-10 hidden sm:block"
                    />
                  )}

                  {/* Subtle architectural registration corners */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-3 z-10 sm:inset-3.5">
                    <span className="absolute left-0 top-0 h-3.5 w-3.5 rounded-tl-sm border-l-2 border-t-2 border-white/40" />
                    <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-tr-sm border-r-2 border-t-2 border-white/40" />
                  </div>

                  {/* Single-row top bar: project label & quick stand switcher */}
                  <div className="relative z-20 flex items-center justify-between gap-2 p-3 sm:p-4">
                    <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-white/15 bg-[#09131F]/72 px-2.5 py-1 text-[11.5px] font-semibold text-white backdrop-blur-md sm:gap-2 sm:px-3 sm:py-1.5 sm:text-xs">
                      <MapPin className="size-3.5 shrink-0 text-teal-300" aria-hidden="true" />
                      <span className="truncate">Greenbrook Phase 2</span>
                      <span className="hidden text-white/40 sm:inline" aria-hidden="true">·</span>
                      <span className="hidden font-normal text-slate-200 sm:inline">Sample site map</span>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Inspect sample stands"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-white/15 bg-[#09131F]/72 p-1 backdrop-blur-md sm:gap-1"
                    >
                      {STAND_SAMPLES.map((stand, idx) => {
                        const selected = standIdx === idx;
                        return (
                          <button
                            key={`tab-${stand.id}`}
                            ref={(el) => {
                              tabRefs.current[idx] = el;
                            }}
                            id={`hero-stand-tab-${stand.id}`}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-controls="hero-stand-panel"
                            tabIndex={selected ? 0 : -1}
                            onClick={() => setStandIdx(idx)}
                            onKeyDown={(e) => handleTabKeyDown(e, idx)}
                            className={`font-landing-mono rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer sm:px-2.5 sm:py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 ${
                              selected
                                ? 'bg-white text-[#10263d] shadow-xs'
                                : 'text-slate-200 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            {stand.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive plot pins anchored directly over surveyed stands */}
                  <div className="pointer-events-none absolute inset-0 z-20">
                    {STAND_SAMPLES.map((stand, idx) => {
                      const selected = standIdx === idx;
                      const style = STATUS_STYLES[stand.status];
                      return (
                        <button
                          key={`pin-${stand.id}`}
                          type="button"
                          onClick={() => setStandIdx(idx)}
                          style={{ top: stand.pinPosition.top, left: stand.pinPosition.left }}
                          aria-label={`Inspect ${stand.plot}, ${stand.block} (${stand.statusLabel})`}
                          aria-pressed={selected}
                          className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold shadow-[0_8px_20px_rgba(9,19,31,0.45)] transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 ${
                            selected
                              ? `z-30 scale-105 bg-white text-[#10263d] ring-4 ${style.pinRing}`
                              : 'z-20 border border-white/25 bg-[#09131F]/85 text-white hover:scale-105 hover:bg-[#09131F]'
                          }`}
                        >
                          <span
                            className={`size-2 shrink-0 rounded-full ${style.dot}`}
                            aria-hidden="true"
                          />
                          <span className="font-landing-mono tabular-nums tracking-tight">
                            {stand.id}
                          </span>
                          {selected && (
                            <span className="hidden text-[11px] font-semibold text-slate-600 sm:inline">
                              · {stand.status === 'sold' ? 'Sold' : stand.status === 'reserved' ? 'Reserved' : 'Available'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Region: Docked Stand Ledger Readout */}
                <div
                  id="hero-stand-panel"
                  role="tabpanel"
                  aria-labelledby={`hero-stand-tab-${activeStand.id}`}
                  className="border-t border-white/10 bg-[#0B1524] px-4 py-4 text-white sm:px-5 sm:py-5"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeStand.id}
                      initial={reducedMotion ? false : { opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
                              {activeStand.plot}
                            </h2>
                            <span className="font-landing-mono text-xs text-slate-300">
                              {activeStand.block} · {activeStand.size}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-300">
                            {activeStand.buyerLine}
                          </p>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${activeStyle.badge}`}
                        >
                          <span className={`size-1.5 rounded-full ${activeStyle.dot}`} aria-hidden="true" />
                          {activeStand.statusLabel}
                        </span>
                      </div>

                      <dl className="mt-3.5 grid grid-cols-3 gap-3 border-t border-white/10 pt-3.5">
                        <div>
                          <dt className="text-[11px] font-medium text-slate-400">Stand price</dt>
                          <dd className="font-landing-mono mt-0.5 text-sm font-semibold tabular-nums text-white sm:text-base">
                            {activeStand.price}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-medium text-slate-400">Verified paid</dt>
                          <dd className="font-landing-mono mt-0.5 text-sm font-semibold tabular-nums text-emerald-300 sm:text-base">
                            {activeStand.paid}
                          </dd>
                        </div>
                        <div className="text-right">
                          <dt className="text-[11px] font-medium text-slate-400">Outstanding</dt>
                          <dd className="font-landing-mono mt-0.5 text-sm font-semibold tabular-nums text-white sm:text-base">
                            {activeStand.outstanding}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-3.5">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                          <motion.div
                            key={`bar-${activeStand.id}`}
                            initial={reducedMotion ? false : { scaleX: 0 }}
                            animate={{ scaleX: Math.max(activeStand.paidPercent / 100, 0.02) }}
                            transition={{ duration: 0.45, ease: EASE_OUT }}
                            className={`h-full w-full origin-left rounded-full ${
                              activeStand.paidPercent > 0 ? activeStyle.bar : 'bg-white/25'
                            }`}
                          />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            {activeStand.status === 'reserved' ? (
                              <Clock className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="size-3.5 shrink-0 text-teal-300" aria-hidden="true" />
                            )}
                            <span>{activeStand.ledgerNote}</span>
                          </span>
                          <span className="font-landing-mono shrink-0 font-semibold tabular-nums text-slate-200">
                            {activeStand.paidPercent}% paid
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
