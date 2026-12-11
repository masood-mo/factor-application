import { PaymentRecord, SalesInvoice } from '../types';

/**
 * Payment state of an invoice is ALWAYS derived from its payment records:
 *   paid amount = sum of payments, remaining = total - paid, settled = total > 0 && remaining === 0.
 * A stored "paid" flag must never be trusted on its own: it goes stale as soon as the total changes.
 */

/** Title of the system generated payment created by the "mark as settled" button. */
export const SETTLEMENT_STAGE_TITLE = 'تسویه کامل';

export function sumPayments(payments?: PaymentRecord[] | null): number {
  return (payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

export interface PaymentState {
  totalPaidAmount: number;
  remainingBalance: number;
  paid: boolean;
}

export function computePaymentState(totalPayable: number, payments?: PaymentRecord[] | null): PaymentState {
  const total = Number(totalPayable) || 0;
  const totalPaidAmount = sumPayments(payments);
  const remainingBalance = Math.max(0, total - totalPaidAmount);
  return { totalPaidAmount, remainingBalance, paid: total > 0 && remainingBalance === 0 };
}

/** Amount already paid on a stored invoice, tolerant of legacy records that have no payment rows. */
export function paidAmountOf(inv: Partial<SalesInvoice>): number {
  if (inv.payments && inv.payments.length > 0) return sumPayments(inv.payments);
  const stored = Number(inv.totalPaidAmount) || 0;
  if (stored > 0) return stored;
  return inv.paid ? Number(inv.totalPayable) || 0 : 0;
}

/** Remaining debt of a stored invoice (0 for fully paid invoices). */
export function remainingOf(inv: Partial<SalesInvoice>): number {
  return Math.max(0, (Number(inv.totalPayable) || 0) - paidAmountOf(inv));
}

export function isInvoiceSettled(inv: Partial<SalesInvoice>): boolean {
  return (Number(inv.totalPayable) || 0) > 0 && remainingOf(inv) === 0;
}

/** Builds the system "settlement" payment record. */
export function makeSettlementPayment(invoiceId: string, amount: number, date: string): PaymentRecord {
  return {
    id: `pay-${Date.now()}`,
    invoiceId,
    invoiceType: 'SALES',
    amount,
    date,
    method: 'POS',
    stageTitle: SETTLEMENT_STAGE_TITLE,
    createdAt: new Date().toISOString()
  };
}
