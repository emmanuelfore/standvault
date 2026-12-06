import { useState, type FormEvent, type MouseEvent } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react';
import {
  Check,
  Clock,
  Download,
  FileText,
  Home,
  Receipt,
  TrendingUp,
  Upload,
} from 'lucide-react';

type MobileTab = 'home' | 'statement' | 'pop' | 'docs';
type StatementSubTab = 'transactions' | 'fees';

interface PopSubmission {
  reference: string;
  amount: string;
  bank: string;
}

import CONTEMPORARY_HOME_IMG from '../assets/images/zimbabwe_contemporary_home_1795787108817.jpg';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function BuyerExperienceSection() {
  const [activeTab, setActiveTab] = useState<MobileTab>('home');
  const [statementSubTab, setStatementSubTab] = useState<StatementSubTab>('transactions');
  const [bank, setBank] = useState('CBZ Bank');
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [submittedPop, setSubmittedPop] = useState<PopSubmission | null>(null);
  const [simulatedApproved, setSimulatedApproved] = useState(false);
  const [formError, setFormError] = useState('');
  const [downloadedDoc, setDownloadedDoc] = useState<string | null>(null);
  const [homeImgErr, setHomeImgErr] = useState(false);

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const smoothRotateX = useSpring(rotateX, { stiffness: 180, damping: 24 });
  const smoothRotateY = useSpring(rotateY, { stiffness: 180, damping: 24 });

  const handleStageMove = (e: MouseEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = (e.clientX - rect.left) / rect.width - 0.5;
    const yNorm = (e.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(xNorm * 6);
    rotateX.set(-yNorm * 6);
  };

  const handleStageLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  const pendingCount = simulatedApproved ? 0 : submittedPop ? 2 : 1;
  const arrearsAmount = simulatedApproved ? '$0.00' : '$1,240';
  const progressPct = simulatedApproved ? 73 : 68;
  const totalPaid = simulatedApproved ? '$16,540' : '$15,300';
  const remainingAmount = simulatedApproved ? '$5,960' : '$7,200';

  const handlePopSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!reference.trim() || !amount.trim()) {
      setFormError('Enter your bank reference and transfer amount.');
      return;
    }
    setFormError('');
    setSimulatedApproved(false);
    setSubmittedPop({
      reference: reference.trim(),
      amount: amount.trim(),
      bank,
    });
    setReference('');
    setAmount('');
  };

  const handleDocDownload = (docName: string) => {
    setDownloadedDoc(docName);
    setTimeout(() => {
      setDownloadedDoc((current) => (current === docName ? null : current));
    }, 3000);
  };

  return (
    <section
      id="buyer-app"
      className="relative py-16 sm:py-20 lg:py-28 landing-section-cut landing-buyer-surface border-b border-slate-200 overflow-hidden"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-8 lg:gap-16 items-center">
          {/* Left column: Buyer experience narrative + grounded home visual */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="md:col-span-6"
          >
            <h2 className="text-4xl sm:text-5xl font-bold leading-[1.06] tracking-[-0.04em] text-[#0D111C] [text-wrap:balance]">
              Give purchasers the same clarity on their phone.
            </h2>
            <p className="mt-4 text-base lg:text-lg text-slate-600 leading-relaxed">
              StandVault’s buyer app and portal show live balances, statements, documents and
              proof-of-payment status — without another call to the office.
            </p>

            <ul className="mt-7 sm:mt-8 space-y-3.5 border-t border-slate-200 pt-6 sm:pt-7">
              <li className="flex items-start gap-3 text-slate-800 font-medium">
                <Check className="w-5 h-5 text-primary-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>See exactly what has been paid</span>
              </li>
              <li className="flex items-start gap-3 text-slate-800 font-medium">
                <Check className="w-5 h-5 text-primary-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Submit proof in a few taps</span>
              </li>
              <li className="flex items-start gap-3 text-slate-800 font-medium">
                <Check className="w-5 h-5 text-primary-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Download statements anytime</span>
              </li>
            </ul>

            {/* Grounded physical home card connecting ledger to real stand ownership */}
            <div className="mt-7 sm:mt-8 rounded-2xl border border-teal-200 bg-white/90 shadow-sm p-3 flex flex-col sm:flex-row md:flex-col lg:flex-row items-stretch gap-4">
              <div className="relative sm:w-44 md:w-full lg:w-44 h-40 md:h-36 lg:h-auto rounded-xl overflow-hidden bg-slate-900 shrink-0">
                {!homeImgErr ? (
                  <img
                    src={CONTEMPORARY_HOME_IMG}
                    alt="Completed contemporary Zimbabwean residential home on a surveyed stand"
                    referrerPolicy="no-referrer"
                    onError={() => setHomeImgErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-800 text-emerald-400">
                    <Home className="w-6 h-6" />
                  </div>
                )}
              </div>
              <div className="py-1 px-1 sm:py-1.5 sm:pr-2 flex flex-col justify-between">
                <div>
                  <p className="text-xs tabular-nums text-primary-700 font-semibold">
                    Plot B-14 · Purchaser portal
                  </p>
                  <p className="mt-1 text-base font-bold text-[#0D111C]">
                    Clear records from stand pegging to handover
                  </p>
                </div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  Every deposit, instalment, and signed agreement stays linked to the stand until
                  final settlement.
                </p>
              </div>
            </div>
          </motion.div>

          {/* Right column: Studio-framed Interactive Buyer App Preview with subtle 3D perspective */}
          <div
            className="md:col-span-6 relative flex justify-center md:justify-end [perspective:1100px]"
            onMouseMove={handleStageMove}
            onMouseLeave={handleStageLeave}
          >
            {/* Soft studio radial stage */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -m-8 bg-[radial-gradient(circle_at_55%_50%,rgba(21,122,110,0.11)_0%,rgba(13,17,28,0.04)_45%,transparent_75%)]"
            />

            <motion.div
              style={{ rotateX: smoothRotateX, rotateY: smoothRotateY }}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
              className="relative w-full max-w-[356px] lg:max-w-[380px] bg-[#0D111C] rounded-[30px] sm:rounded-[32px] p-2.5 sm:p-3 border border-slate-300 shadow-[0_32px_70px_-20px_rgba(13,17,28,0.36)] will-change-transform"
            >
              <div className="bg-[#0D111C] rounded-[22px] sm:rounded-[24px] overflow-hidden flex flex-col min-h-[540px] sm:min-h-[580px] text-white">
                {/* Phone header bar */}
                <div className="px-5 pt-5 pb-4 border-b border-white/10">
                  <p className="text-[11px] font-medium text-slate-400 tracking-wide">
                    Property dashboard
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-white">
                      Welcome back, Tapiwa
                    </h3>
                    <span className="text-xs tabular-nums text-emerald-400">
                      Plot B-14
                    </span>
                  </div>
                </div>

                {/* Tab viewport */}
                <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between">
                  <AnimatePresence mode="wait">
                    {activeTab === 'home' && (
                      <motion.div
                        key="tab-home"
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="space-y-3.5"
                      >
                        <div className="bg-[#151B2B] border border-white/10 rounded-xl p-4 sm:p-5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-medium text-slate-400 tracking-wide">
                              Current arrears
                            </p>
                            <span className="text-[11px] font-semibold text-emerald-400">
                              {simulatedApproved ? 'Good standing' : 'Active plan'}
                            </span>
                          </div>
                          <p className="mt-1 text-3xl font-bold text-emerald-400 tabular-nums">
                            {arrearsAmount}
                          </p>

                          <div className="mt-4">
                            <div className="w-full h-2 bg-white/10 rounded-sm overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: progressPct / 100 }}
                                transition={{ duration: 0.7, ease: EASE_OUT }}
                                className="h-full w-full origin-left bg-[#199082] rounded-sm"
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between text-xs">
                              <span className="text-emerald-400 font-semibold">
                                {progressPct}% complete
                              </span>
                              <span className="tabular-nums text-slate-400">
                                Total: $22,500
                              </span>
                            </div>
                          </div>

                          <div className="mt-4 pt-3.5 border-t border-white/10 grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <p className="text-[10px] tracking-wide text-slate-400">
                                Total paid
                              </p>
                              <p className="mt-0.5 tabular-nums font-semibold text-white">
                                {totalPaid}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] tracking-wide text-slate-400">
                                Remaining
                              </p>
                              <p className="mt-0.5 tabular-nums font-semibold text-sky-400">
                                {remainingAmount}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Two mini stat tiles */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-[#151B2B] border border-white/10 rounded-xl p-3.5">
                            <TrendingUp className="w-4 h-4 text-emerald-400 mb-2" aria-hidden="true" />
                            <p className="text-[11px] text-slate-400">Collection</p>
                            <p className="mt-0.5 tabular-nums text-sm font-bold text-white">
                              {totalPaid}
                            </p>
                          </div>
                          <div className="bg-[#151B2B] border border-white/10 rounded-xl p-3.5">
                            <Clock className="w-4 h-4 text-amber-400 mb-2" aria-hidden="true" />
                            <p className="text-[11px] text-slate-400">Unpaid fees</p>
                            <p className="mt-0.5 tabular-nums text-sm font-bold text-white">
                              $50
                            </p>
                          </div>
                        </div>

                        {submittedPop && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-emerald-950/70 border border-emerald-700/60 rounded-xl p-3 text-xs text-emerald-200"
                          >
                            <p className="font-semibold text-white">
                              POP {simulatedApproved ? 'verified' : 'submitted'} · Ref {submittedPop.reference}
                            </p>
                            <p className="mt-0.5 text-emerald-300">
                              {submittedPop.bank} · ${submittedPop.amount} {simulatedApproved ? 'verified & posted' : 'awaiting verification'}
                            </p>
                          </motion.div>
                        )}

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setActiveTab('pop')}
                          className="w-full text-left bg-primary-700 hover:bg-primary-800 text-white rounded-xl p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold">Submit proof of payment</p>
                              <p className="text-xs text-emerald-100/90 mt-0.5">
                                Notify office of a new transfer
                              </p>
                            </div>
                            <Upload
                              className="w-4 h-4 text-emerald-100 shrink-0"
                              aria-hidden="true"
                            />
                          </div>
                        </motion.button>

                        {pendingCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => setSimulatedApproved(true)}
                            className="w-full bg-[#151B2B] hover:bg-[#1A2236] border border-amber-500/30 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-300 transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {pendingCount}{' '}
                                {pendingCount === 1
                                  ? 'proof awaiting verification'
                                  : 'proofs awaiting verification'}
                              </span>
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-400">
                              Simulate approval
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSimulatedApproved(false);
                              setSubmittedPop(null);
                            }}
                            className="w-full bg-emerald-950/50 border border-emerald-500/30 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-300 cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>POP verified · Arrears cleared</span>
                            </span>
                            <span className="text-[11px] text-slate-400">Reset</span>
                          </button>
                        )}
                      </motion.div>
                    )}

                    {activeTab === 'statement' && (
                      <motion.div
                        key="tab-statement"
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="space-y-3"
                      >
                        <div className="grid grid-cols-3 gap-2 text-xs bg-[#151B2B] border border-white/10 rounded-xl p-3">
                          <div>
                            <p className="text-[10px] text-slate-400">Price</p>
                            <p className="tabular-nums font-bold text-white mt-0.5">
                              $22,500
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-400">Paid</p>
                            <p className="tabular-nums font-bold text-emerald-400 mt-0.5">
                              {totalPaid}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-400">Balance</p>
                            <p className="tabular-nums font-bold text-sky-400 mt-0.5">
                              {remainingAmount}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 p-1 bg-[#151B2B] rounded-lg border border-white/10 text-xs">
                          <button
                            type="button"
                            onClick={() => setStatementSubTab('transactions')}
                            className={`py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                              statementSubTab === 'transactions'
                                ? 'bg-[#0D111C] text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Transactions
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatementSubTab('fees')}
                            className={`py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                              statementSubTab === 'fees'
                                ? 'bg-[#0D111C] text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Fee status
                          </button>
                        </div>

                        {statementSubTab === 'transactions' ? (
                          <div className="space-y-2.5">
                            {simulatedApproved && (
                              <div className="bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between text-xs ring-2 ring-emerald-400">
                                <div>
                                  <p className="font-semibold text-slate-900">
                                    POP approved · EFT
                                  </p>
                                  <p className="text-slate-500 tabular-nums mt-0.5">
                                    Just now
                                  </p>
                                </div>
                                <div className="text-right">
                                  <span className="tabular-nums font-bold text-emerald-600">
                                    +$1,240
                                  </span>
                                  <p className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                                    Verified
                                  </p>
                                </div>
                              </div>
                            )}
                            <div className="bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-semibold text-slate-900">Bank transfer · CBZ</p>
                                <p className="text-slate-500 tabular-nums mt-0.5">
                                  15 Apr 2026
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="tabular-nums font-bold text-emerald-600">
                                  +$5,000
                                </span>
                                <p className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                                  Verified
                                </p>
                              </div>
                            </div>
                            <div className="bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-semibold text-slate-900">Monthly instalment</p>
                                <p className="text-slate-500 tabular-nums mt-0.5">
                                  12 Apr 2026
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="tabular-nums font-bold text-red-600">
                                  −$1,200
                                </span>
                                <p className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                                  Verified
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-semibold text-slate-900">Legal fee</p>
                                <p className="text-slate-500 tabular-nums mt-0.5">
                                  Due 01 May 2026
                                </p>
                              </div>
                              <span className="tabular-nums font-bold text-amber-700">
                                $50 unpaid
                              </span>
                            </div>
                            <div className="bg-white text-slate-900 rounded-xl p-3.5 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-semibold text-slate-900">Allocation admin fee</p>
                                <p className="text-slate-500 tabular-nums mt-0.5">
                                  Paid 02 Mar 2026
                                </p>
                              </div>
                              <span className="tabular-nums font-bold text-emerald-700">
                                Settled
                              </span>
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDocDownload('Statement · Apr 2026')}
                          className="w-full py-2 px-3 rounded-lg bg-[#151B2B] border border-white/10 hover:border-white/25 text-xs font-semibold text-emerald-400 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          Download full statement
                        </button>
                        {downloadedDoc === 'Statement · Apr 2026' && (
                          <p className="text-xs font-medium text-emerald-400 text-center">
                            Statement PDF prepared for download.
                          </p>
                        )}
                      </motion.div>
                    )}

                    {activeTab === 'pop' && (
                      <motion.form
                        key="tab-pop"
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        onSubmit={handlePopSubmit}
                        className="space-y-3.5"
                      >
                        <p className="text-xs font-semibold text-slate-300">
                          Notify office of a new transfer
                        </p>
                        <div>
                          <label
                            htmlFor="buyer-bank"
                            className="block text-xs font-medium text-slate-400 mb-1"
                          >
                            Bank
                          </label>
                          <select
                            id="buyer-bank"
                            value={bank}
                            onChange={(e) => setBank(e.target.value)}
                            className="w-full px-3 py-2 text-base sm:text-xs bg-[#151B2B] border border-white/15 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          >
                            <option value="CBZ Bank">CBZ Bank</option>
                            <option value="Stanbic Bank">Stanbic Bank</option>
                            <option value="FBC Bank">FBC Bank</option>
                            <option value="Ecobank">Ecobank</option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="buyer-ref"
                            className="block text-xs font-medium text-slate-400 mb-1"
                          >
                            Transfer reference
                          </label>
                          <input
                            id="buyer-ref"
                            type="text"
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                            placeholder="e.g. CBZ-88412"
                            className="w-full px-3 py-2 text-base sm:text-xs bg-[#151B2B] border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="buyer-amount"
                            className="block text-xs font-medium text-slate-400 mb-1"
                          >
                            Amount (USD)
                          </label>
                          <input
                            id="buyer-amount"
                            type="number"
                            min="1"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            placeholder="1240"
                            className="w-full px-3 py-2 text-base sm:text-xs bg-[#151B2B] border border-white/15 rounded-lg text-white placeholder:text-slate-500 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          />
                        </div>
                        {formError && <p className="text-xs text-red-400">{formError}</p>}
                        <button
                          type="submit"
                          className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-primary-700 hover:bg-primary-800 rounded-lg transition-colors cursor-pointer"
                        >
                          Submit proof of payment
                        </button>
                        {submittedPop && (
                          <p className="text-xs font-medium text-emerald-400">
                            Sent to project finance queue ({submittedPop.reference}).
                          </p>
                        )}
                      </motion.form>
                    )}

                    {activeTab === 'docs' && (
                      <motion.div
                        key="tab-docs"
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        className="space-y-3"
                      >
                        <p className="text-xs font-semibold text-slate-300">
                          Stand documents · Plot B-14
                        </p>
                        <div className="bg-white text-slate-900 rounded-xl divide-y divide-slate-100">
                          {[
                            'Agreement of Sale',
                            'Stand Allocation Letter',
                            'Verified Payment Receipts',
                          ].map((doc) => (
                            <div
                              key={doc}
                              className="p-3.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium text-slate-900 truncate">{doc}</span>
                              <button
                                type="button"
                                onClick={() => handleDocDownload(doc)}
                                className="inline-flex items-center gap-1 text-primary-700 hover:text-[#0F5D54] font-semibold shrink-0 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                PDF
                              </button>
                            </div>
                          ))}
                        </div>
                        {downloadedDoc && (
                          <p className="text-xs font-medium text-emerald-400">
                            {downloadedDoc} ready.
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Bottom Tab Bar with spring indicator */}
                <nav
                  aria-label="Buyer app preview tabs"
                  className="bg-white border-t border-slate-200 grid grid-cols-4"
                >
                  {[
                    { id: 'home' as const, label: 'Home', icon: Home },
                    { id: 'statement' as const, label: 'Statement', icon: Receipt },
                    { id: 'pop' as const, label: 'POP', icon: Upload },
                    { id: 'docs' as const, label: 'Docs', icon: FileText },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative py-3 flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-700 ${
                          active
                            ? 'text-primary-700 font-semibold'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="buyer-tab-indicator"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute top-0 inset-x-4 h-[2px] bg-primary-700 rounded-full"
                            aria-hidden="true"
                          />
                        )}
                        <Icon className="w-4 h-4" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
