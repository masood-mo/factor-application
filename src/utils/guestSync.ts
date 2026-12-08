import { Guest, SalesInvoice } from '../types';

/**
 * Guest profile is the single source of truth for a guest's identity
 * (name, phone, national code, job). Sales invoices keep a snapshot of those
 * fields (for printing / offline use) plus a `guestId` link. These helpers keep
 * the snapshot in sync with the profile.
 */

export interface GuestIdentitySnapshot {
  guestName: string;
  guestPhone: string;
  guestNationalCode: string;
  guestJob: string;
}

export function guestIdentityFields(guest: Guest): GuestIdentitySnapshot {
  return {
    guestName: (guest.name || '').trim(),
    guestPhone: (guest.phone || '').trim(),
    guestNationalCode: (guest.nationalCode || '').trim(),
    guestJob: (guest.job || '').trim(),
  };
}

/** True when the guest's identity fields (what invoices snapshot) differ between two versions. */
export function guestIdentityChanged(a: Guest, b: Guest): boolean {
  const x = guestIdentityFields(a);
  const y = guestIdentityFields(b);
  return (
    x.guestName !== y.guestName ||
    x.guestPhone !== y.guestPhone ||
    x.guestNationalCode !== y.guestNationalCode ||
    x.guestJob !== y.guestJob
  );
}

/**
 * Returns the invoice with the guest's current identity applied.
 * If nothing changes, the SAME object is returned so callers can detect changes
 * with `!==` and React memoization stays stable.
 */
export function applyGuestToInvoice<T extends Partial<SalesInvoice>>(inv: T, guest: Guest): T {
  const next = guestIdentityFields(guest);
  if (
    inv.guestId === guest.id &&
    (inv.guestName || '') === next.guestName &&
    (inv.guestPhone || '') === next.guestPhone &&
    (inv.guestNationalCode || '') === next.guestNationalCode &&
    (inv.guestJob || '') === next.guestJob
  ) {
    return inv;
  }
  return { ...inv, guestId: guest.id, ...next };
}

/**
 * A FINAL invoice is an issued document: the guest identity printed on it is frozen and must not
 * change when the guest profile is edited later. Only PROFORMA invoices follow the profile.
 */
export function isProformaInvoice(inv: Partial<SalesInvoice>): boolean {
  return (inv.status || inv.invoiceKind) === 'PROFORMA';
}

/** True when two invoices/snapshots carry the same guest identity (ignoring surrounding spaces). */
export function sameInvoiceIdentity(a: Partial<SalesInvoice>, b: Partial<SalesInvoice>): boolean {
  const t = (v?: string) => (v || '').trim();
  return (
    t(a.guestName) === t(b.guestName) &&
    t(a.guestPhone) === t(b.guestPhone) &&
    t(a.guestNationalCode) === t(b.guestNationalCode) &&
    t(a.guestJob) === t(b.guestJob)
  );
}

/**
 * Overlay current guest profiles onto PROFORMA invoices linked by guestId (display-time resolution).
 * FINAL invoices are returned untouched.
 */
export function resolveInvoicesWithGuests(invoices: SalesInvoice[], guests: Guest[]): SalesInvoice[] {
  if (guests.length === 0) return invoices;
  const byId = new Map(guests.map((g) => [g.id, g] as const));
  return invoices.map((inv) => {
    if (!isProformaInvoice(inv)) return inv;
    const guest = inv.guestId ? byId.get(inv.guestId) : undefined;
    return guest ? applyGuestToInvoice(inv, guest) : inv;
  });
}
