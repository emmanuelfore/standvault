export interface LedgerLikeEntry {
  id?: string;
  entry_type?: string;
  amount?: number | string | null;
  is_verified?: boolean;
  allocation_type?: string | null;
  allocation_target_id?: string | null;
  reverses_id?: string | null;
}

export const FEE_ENTRY_TYPES = ['FEE', 'PENALTY', 'CHARGE'] as const;

export function isFeeEntry(entry: LedgerLikeEntry | null | undefined): boolean {
  return Boolean(entry?.entry_type && (FEE_ENTRY_TYPES as readonly string[]).includes(entry.entry_type));
}

export function computeVerifiedFeePaid(entries: LedgerLikeEntry[], feeId: string | null | undefined): number {
  if (!feeId || !Array.isArray(entries)) return 0;

  const feePaymentIds = new Set<string>();
  let paid = 0;

  for (const entry of entries) {
    if (entry?.entry_type === 'PAYMENT' && entry.is_verified && entry.allocation_target_id === feeId) {
      paid += Number(entry.amount || 0);
      if (entry.id) feePaymentIds.add(entry.id);
    }
  }

  let reversed = 0;
  for (const entry of entries) {
    if (entry?.entry_type === 'REVERSAL' && entry.is_verified) {
      const matchesPayment = Boolean(entry.reverses_id && feePaymentIds.has(entry.reverses_id));
      const matchesFeeAllocation = entry.allocation_type === 'FEE' && entry.allocation_target_id === feeId;
      if (matchesPayment || matchesFeeAllocation) {
        reversed += Number(entry.amount || 0);
      }
    }
  }

  return Math.max(0, paid - reversed);
}

export function computeFeeRemaining(entries: LedgerLikeEntry[], fee: LedgerLikeEntry): number {
  const amount = Number(fee?.amount || 0);
  const paid = computeVerifiedFeePaid(entries, fee?.id);
  return Math.max(0, amount - paid);
}
