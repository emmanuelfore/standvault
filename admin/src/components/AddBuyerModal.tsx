import React, { useState, useEffect } from 'react';
import { X, User, Mail, Phone, MapPin, CreditCard, CheckCircle2, AlertCircle, Calendar, Plus, Trash2 } from 'lucide-react';
import api from '../lib/api';

interface AddBuyerModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  onSuccess: () => void;
}

interface HistoricalPayment {
  id: string;
  amount: string;
  effectiveDate: string;
  description: string;
  paymentMethod: string;
}

const todayInputValue = () => new Date().toISOString().split('T')[0];

const AddBuyerModal: React.FC<AddBuyerModalProps> = ({ isOpen, onClose, projectId, onSuccess }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [allocationDate, setAllocationDate] = useState(new Date().toISOString().split('T')[0]);
  const [standId, setStandId] = useState('');
  const [stands, setStands] = useState<any[]>([]);
  const [projectConfig, setProjectConfig] = useState<any>(null);
  const [createPaymentPlan, setCreatePaymentPlan] = useState(false);
  const [firstDueDate, setFirstDueDate] = useState(todayInputValue());
  const [depositDate, setDepositDate] = useState(todayInputValue());
  const [customDeposit, setCustomDeposit] = useState('');
  const [customInstalments, setCustomInstalments] = useState('');
  const [historicalPayments, setHistoricalPayments] = useState<HistoricalPayment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [createdBuyerId, setCreatedBuyerId] = useState<string | null>(null);
  const [scheduleCreated, setScheduleCreated] = useState(false);
  const [recordedPaymentIds, setRecordedPaymentIds] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setCreatedBuyerId(null);
      setScheduleCreated(false);
      setRecordedPaymentIds([]);
      setStands([]);
      setStandId('');
      setError('');
      return;
    }
    if (isOpen && projectId) {
      const fetchInitialData = async () => {
        try {
          const [standsRes, projectRes] = await Promise.all([
            api.get(`/projects/${projectId}/stands`),
            api.get(`/projects/${projectId}`)
          ]);
          setStands(standsRes.data.filter((s: any) => s.status === 'AVAILABLE'));
          // API returns configs[] (latest first), not a singular `config`.
          const cfg = projectRes.data.configs?.[0] ?? projectRes.data.config ?? null;
          setProjectConfig(cfg);
          setCustomInstalments(cfg?.instalments_max?.toString() || '');
        } catch (err) {
          console.error('Failed to fetch registration context', err);
        }
      };
      fetchInitialData();
    }
  }, [isOpen, projectId]);

  useEffect(() => {
    setDepositDate(allocationDate);
    setFirstDueDate(allocationDate);
  }, [allocationDate]);

  const selectedStand = stands.find((stand) => stand.id === standId);
  const standPrice = selectedStand ? Number(selectedStand.size_sqm) * Number(selectedStand.price_per_sqm) : 0;
  const defaultDeposit = projectConfig
    ? projectConfig.deposit_type === 'FIXED'
      ? Number(projectConfig.deposit_amount || 0)
      : standPrice * (Number(projectConfig.deposit_pct || 0) / 100)
    : 0;
  const depositAmount = customDeposit !== '' ? Number(customDeposit) : defaultDeposit;

  const addHistoricalPayment = () => {
    setHistoricalPayments((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        amount: '',
        effectiveDate: allocationDate || todayInputValue(),
        description: 'Backdated payment',
        paymentMethod: ''
      }
    ]);
  };

  const updateHistoricalPayment = (id: string, patch: Partial<HistoricalPayment>) => {
    setHistoricalPayments((prev) => prev.map((payment) => (
      payment.id === id ? { ...payment, ...patch } : payment
    )));
  };

  const removeHistoricalPayment = (id: string) => {
    setHistoricalPayments((prev) => prev.filter((payment) => payment.id !== id));
  };

  const resetForm = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhoneNumber('');
    setIdNumber('');
    setAllocationDate(todayInputValue());
    setStandId('');
    setCreatePaymentPlan(false);
    setFirstDueDate(todayInputValue());
    setDepositDate(todayInputValue());
    setCustomDeposit('');
    setCustomInstalments(projectConfig?.instalments_max?.toString() || '');
    setHistoricalPayments([]);
    setCreatedBuyerId(null);
    setScheduleCreated(false);
    setRecordedPaymentIds([]);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      let buyerId = createdBuyerId;
      if (!buyerId) {
        const buyerRes = await api.post(`/projects/${projectId}/buyers`, {
          first_name: firstName,
          last_name: lastName,
          email,
          phone_number: phoneNumber,
          id_number: idNumber,
          stand_id: standId,
          allocation_date: allocationDate
        });

        buyerId = buyerRes.data.id;
        setCreatedBuyerId(buyerId);
      }

      if (createPaymentPlan && !scheduleCreated) {
        await api.post(`/buyers/${buyerId}/schedule`, {
          start_date: firstDueDate,
          deposit_date: depositDate,
          customDeposit: customDeposit !== '' ? Number(customDeposit) : undefined,
          customInstalments: customInstalments !== '' ? Number(customInstalments) : undefined
        });
        setScheduleCreated(true);
      }

      const validHistoricalPayments = historicalPayments.filter((payment) => Number(payment.amount) > 0 && payment.effectiveDate);
      for (const payment of validHistoricalPayments) {
        if (recordedPaymentIds.includes(payment.id)) continue;
        await api.post(`/buyers/${buyerId}/ledger/payments`, {
          amount: Number(payment.amount),
          description: payment.description || 'Backdated payment',
          effective_date: payment.effectiveDate,
          payment_method: payment.paymentMethod || undefined,
          allocation_type: 'STAND'
        });
        setRecordedPaymentIds((prev) => [...prev, payment.id]);
      }
      
      setSuccess(true);
      setTimeout(() => {
        onSuccess();
        onClose();
        setSuccess(false);
        resetForm();
      }, 2000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to register purchaser');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-secondary-950/80 backdrop-blur-sm animate-in fade-in" onClick={onClose}></div>
      
      <div className="glass w-full max-w-2xl rounded-[2.5rem] border-white/10 shadow-2xl relative z-10 animate-in zoom-in-95 duration-200 overflow-hidden">
        {success ? (
            <div className="p-12 flex flex-col items-center justify-center text-center gap-6">
            <div className="w-20 h-20 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center border-4 border-green-500/20">
              <CheckCircle2 size={40} />
            </div>
            <div>
              <h2 className="text-2xl font-bold">Purchaser Registered!</h2>
              <p className="text-secondary-400 mt-2">Stand allocation, payment plan, and backdated transactions were saved.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="p-8 border-b border-white/5 flex items-center justify-between bg-white/5">
              <div>
                <h2 className="text-xl font-bold">Register Purchaser</h2>
                <p className="text-xs text-secondary-400 mt-1">Allocate a property and create a purchaser profile</p>
              </div>
              <button 
                onClick={onClose}
                className="p-2 hover:bg-white/10 rounded-xl transition-colors text-secondary-400 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-8 flex flex-col gap-6 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-6">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">First Name</label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                    <input 
                      type="text" 
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="John"
                      className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold"
                      required
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Last Name</label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                    <input 
                      type="text" 
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Email Address</label>
                <div className="relative group">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                  <input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="john.doe@example.com"
                    className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Phone Number</label>
                  <div className="relative group">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                    <input 
                      type="tel" 
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+..."
                      className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-medium"
                      required
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">ID / Passport</label>
                  <div className="relative group">
                    <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                    <input 
                      type="text" 
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="ID Number"
                      className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-medium"
                      required
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Allocation / Agreement Date</label>
                <div className="relative group">
                  <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                  <input 
                    type="date" 
                    value={allocationDate}
                    onChange={(e) => setAllocationDate(e.target.value)}
                    onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
                    className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-medium text-white"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 pb-4">
                <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Select Property</label>
                <div className="relative group">
                  <MapPin className="absolute left-6 top-1/2 -translate-y-1/2 text-secondary-600 group-focus-within:text-primary-400 transition-colors" size={20} />
                  <select 
                    value={standId}
                    onChange={(e) => setStandId(e.target.value)}
                    className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-4 pl-14 pr-6 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold appearance-none cursor-pointer"
                    required
                  >
                    <option value="">Select a property...</option>
                    {stands.map(s => (
                      <option key={s.id} value={s.id}>Stand {s.stand_number} ({s.size_sqm}m²) - ${ (Number(s.size_sqm) * Number(s.price_per_sqm)).toLocaleString() }</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-6 flex flex-col gap-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest">Payment Plan & Backdated Payments</h3>
                    <p className="text-xs text-secondary-500 mt-1">Set historical plan dates and payments made before capture.</p>
                  </div>
                  <label className="flex items-center gap-3 text-sm font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createPaymentPlan}
                      onChange={(e) => setCreatePaymentPlan(e.target.checked)}
                      className="h-4 w-4 accent-primary-600"
                    />
                    Create plan now
                  </label>
                </div>

                {createPaymentPlan && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">First Instalment Due Date</label>
                        <div className="relative">
                          <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600" size={18} />
                          <input
                            type="date"
                            value={firstDueDate}
                            onChange={(e) => setFirstDueDate(e.target.value)}
                            onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
                            className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-3 pl-11 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold text-white"
                            required={createPaymentPlan}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Deposit Paid Date</label>
                        <div className="relative">
                          <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary-600" size={18} />
                          <input
                            type="date"
                            value={depositDate}
                            onChange={(e) => setDepositDate(e.target.value)}
                            onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
                            className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-3 pl-11 pr-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold text-white"
                            required={createPaymentPlan}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Deposit Amount ($)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={customDeposit}
                          onChange={(e) => setCustomDeposit(e.target.value)}
                          placeholder={defaultDeposit ? defaultDeposit.toFixed(2) : 'Project default'}
                          className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-3 px-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold text-emerald-400"
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-bold text-secondary-500 uppercase tracking-widest ml-1">Plan Duration (Months)</label>
                        <input
                          type="number"
                          min="1"
                          value={customInstalments}
                          onChange={(e) => setCustomInstalments(e.target.value)}
                          className="w-full bg-secondary-950 border border-white/10 rounded-2xl py-3 px-4 focus:ring-4 focus:ring-primary-600/20 outline-none transition-all font-bold text-primary-400"
                        />
                      </div>
                    </div>

                    {selectedStand && (
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div className="rounded-2xl bg-white/5 p-4">
                          <p className="text-secondary-500 font-bold uppercase tracking-widest">Stand Value</p>
                          <p className="text-lg font-black mt-1">${standPrice.toLocaleString()}</p>
                        </div>
                        <div className="rounded-2xl bg-white/5 p-4">
                          <p className="text-secondary-500 font-bold uppercase tracking-widest">Deposit</p>
                          <p className="text-lg font-black mt-1 text-emerald-400">${depositAmount.toLocaleString()}</p>
                        </div>
                        <div className="rounded-2xl bg-white/5 p-4">
                          <p className="text-secondary-500 font-bold uppercase tracking-widest">Financed</p>
                          <p className="text-lg font-black mt-1">${Math.max(0, standPrice - depositAmount).toLocaleString()}</p>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-widest text-secondary-400">Historical Payments</h4>
                    <p className="text-xs text-secondary-600 mt-1">Add older payments with their actual payment dates.</p>
                  </div>
                  <button
                    type="button"
                    onClick={addHistoricalPayment}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold transition-all"
                  >
                    <Plus size={14} />
                    Add payment
                  </button>
                </div>

                {historicalPayments.map((payment) => (
                  <div key={payment.id} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr_auto] gap-3 items-end rounded-2xl bg-secondary-950/50 border border-white/10 p-4">
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-bold text-secondary-500 uppercase tracking-widest ml-1">Amount</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={payment.amount}
                        onChange={(e) => updateHistoricalPayment(payment.id, { amount: e.target.value })}
                        className="w-full bg-secondary-950 border border-white/10 rounded-xl py-2.5 px-3 focus:ring-4 focus:ring-primary-600/20 outline-none font-bold"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-bold text-secondary-500 uppercase tracking-widest ml-1">Payment Date</label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-600" size={16} />
                        <input
                          type="date"
                          value={payment.effectiveDate}
                          onChange={(e) => updateHistoricalPayment(payment.id, { effectiveDate: e.target.value })}
                          onClick={(e) => (e.currentTarget as HTMLInputElement).showPicker?.()}
                          className="w-full bg-secondary-950 border border-white/10 rounded-xl py-2.5 pl-9 pr-3 focus:ring-4 focus:ring-primary-600/20 outline-none font-bold text-white"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-bold text-secondary-500 uppercase tracking-widest ml-1">Method</label>
                      <select
                        value={payment.paymentMethod}
                        onChange={(e) => updateHistoricalPayment(payment.id, { paymentMethod: e.target.value })}
                        className="w-full bg-secondary-950 border border-white/10 rounded-xl py-2.5 px-3 focus:ring-4 focus:ring-primary-600/20 outline-none font-bold"
                      >
                        <option value="">Not specified</option>
                        <option value="CASH">Cash</option>
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                        <option value="ZIPIT">ZIPIT</option>
                        <option value="BANK_DEPOSIT">Bank Deposit</option>
                        <option value="RTGS">RTGS</option>
                        <option value="ECOCASH">EcoCash</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeHistoricalPayment(payment.id)}
                      className="h-10 w-10 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center"
                      title="Remove payment"
                    >
                      <Trash2 size={16} />
                    </button>
                    <div className="md:col-span-4">
                      <input
                        type="text"
                        value={payment.description}
                        onChange={(e) => updateHistoricalPayment(payment.id, { description: e.target.value })}
                        placeholder="Description"
                        className="w-full bg-secondary-950 border border-white/10 rounded-xl py-2.5 px-3 focus:ring-4 focus:ring-primary-600/20 outline-none text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {error && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-3">
                  <AlertCircle size={16} />
                  {error}
                </div>
              )}

              <button 
                type="submit"
                disabled={loading}
                className="w-full py-4 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl font-black text-lg transition-all shadow-xl shadow-primary-600/30 flex items-center justify-center gap-3"
              >
                {loading ? <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : (
                  <>
                    <CheckCircle2 size={24} />
                    Confirm Allocation
                  </>
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default AddBuyerModal;
