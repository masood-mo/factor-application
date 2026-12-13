import { Category, Guest, Item, SalesInvoice } from '../types';
import { normalizePersianText, toEnglishDigits } from './persianDate';
import { isProformaInvoice } from './guestSync';
import { isInvoiceSettled, paidAmountOf, remainingOf } from './payments';
import { resolveCatalogCategoryForSalesItem } from './categorySync';

/**
 * Everything the guest profile page shows, computed from the guest's invoices.
 * Only issued (FINAL) invoices count in totals; proformas are listed but never summed.
 */

export interface GuestInvoiceRow {
  id: string;
  serialNumber: string;
  date: string;
  isProforma: boolean;
  total: number;
  paid: number;
  remaining: number;
  settled: boolean;
  itemsLabel: string; // short description of what was on the invoice
}

export interface GuestCategoryRow {
  key: string;
  name: string;
  invoiceCount: number;
  quantity: number;
  unitLabel: string;
  amount: number;
}

export interface GuestYearRow {
  year: string;
  count: number;
  total: number;
}

export interface GuestSummary {
  invoices: GuestInvoiceRow[]; // newest first
  finalCount: number;
  proformaCount: number;
  totalAmount: number;
  totalPaid: number;
  totalDebt: number;
  firstArrivalDate: string; // YYYY/MM/DD or ''
  firstArrivalSource: 'profile' | 'invoice' | 'registered' | '';
  lastVisitDate: string;
  categories: GuestCategoryRow[];
  stays: { visits: number; nights: number };
  food: { visits: number; servings: number; amount: number };
  byYear: GuestYearRow[];
}

const digits = (v?: string | null) => toEnglishDigits(v || '').replace(/\D/g, '');

/** Normalises a Jalali date string to YYYY/MM/DD with ASCII digits (so plain string comparison sorts correctly). */
export function normalizeDate(d?: string | null): string {
  const raw = toEnglishDigits(d || '').trim().replace(/-/g, '/');
  const m = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (!m) return '';
  return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
}

/** Invoices that belong to a guest: strictly by guestId when linked, heuristically (phone / exact name) for legacy invoices. */
export function invoicesOfGuest(guest: Guest, invoices: SalesInvoice[]): SalesInvoice[] {
  const phone = digits(guest.phone);
  const name = normalizePersianText(guest.name || '');
  return invoices.filter((inv) => {
    if (inv.guestId) return inv.guestId === guest.id;
    return (
      (phone.length >= 10 && digits(inv.guestPhone) === phone) ||
      (!!name && normalizePersianText(inv.guestName || '') === name)
    );
  });
}

const STAY_RE = /اقامت/;
const FOOD_RE = /رستوران|غذا|خوراک|نوشیدنی|پذیرایی|قهوه|کافه/;

function categoryOf(
  item: NonNullable<SalesInvoice['items']>[number],
  categories: Category[],
  catalog: Item[]
): { key: string; name: string } {
  const resolved = resolveCatalogCategoryForSalesItem(item, categories, catalog);
  if (resolved) return { key: resolved.id, name: resolved.name };
  if (item.categoryName) return { key: item.categoryId || item.categoryName, name: item.categoryName };
  if (item.categoryId) {
    const c = categories.find((x) => x.id === item.categoryId);
    if (c) return { key: c.id, name: c.name };
  }
  return { key: 'other', name: 'سایر / بدون دسته‌بندی' };
}

export function buildGuestSummary(
  guest: Guest,
  allInvoices: SalesInvoice[],
  categories: Category[] = [],
  catalog: Item[] = []
): GuestSummary {
  const mine = invoicesOfGuest(guest, allInvoices);

  const rows: GuestInvoiceRow[] = mine
    .map((inv) => {
      const names = (inv.items || []).map((i) => i.itemName).filter(Boolean);
      const itemsLabel = names.length <= 2 ? names.join('، ') : `${names.slice(0, 2).join('، ')} و ${names.length - 2} مورد دیگر`;
      return {
        id: inv.id,
        serialNumber: inv.serialNumber,
        date: normalizeDate(inv.date) || inv.date || '',
        isProforma: isProformaInvoice(inv),
        total: Number(inv.totalPayable) || 0,
        paid: paidAmountOf(inv),
        remaining: remainingOf(inv),
        settled: isInvoiceSettled(inv),
        itemsLabel
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.serialNumber.localeCompare(a.serialNumber));

  const finals = mine.filter((inv) => !isProformaInvoice(inv));
  const finalRows = rows.filter((r) => !r.isProforma);

  // ----- per-category breakdown (issued invoices only) -----
  const catMap = new Map<string, GuestCategoryRow & { invoiceIds: Set<string>; units: Map<string, number> }>();
  const stayInvoices = new Set<string>();
  const foodInvoices = new Set<string>();
  let nights = 0;
  let servings = 0;
  let foodAmount = 0;

  for (const inv of finals) {
    for (const item of inv.items || []) {
      const { key, name } = categoryOf(item, categories, catalog);
      const qty = Number(item.quantity) || 0;
      const amount = Number(item.payableAmount ?? item.totalPrice) || 0;
      let row = catMap.get(key);
      if (!row) {
        row = { key, name, invoiceCount: 0, quantity: 0, unitLabel: '', amount: 0, invoiceIds: new Set(), units: new Map() };
        catMap.set(key, row);
      }
      row.invoiceIds.add(inv.id);
      row.quantity += qty;
      row.amount += amount;
      const unit = (item.unit || '').trim();
      if (unit) row.units.set(unit, (row.units.get(unit) || 0) + qty);

      const normName = normalizePersianText(name);
      if (STAY_RE.test(normName)) {
        stayInvoices.add(inv.id);
        if ((item.unit || '').includes('شب')) nights += qty;
      } else if (FOOD_RE.test(normName)) {
        foodInvoices.add(inv.id);
        servings += qty;
        foodAmount += amount;
      }
    }
  }

  const categoriesOut: GuestCategoryRow[] = Array.from(catMap.values())
    .map((r) => {
      // show the unit that carries most of the quantity (mixed units are summed under the dominant one)
      let unitLabel = '';
      let best = -1;
      r.units.forEach((q, u) => {
        if (q > best) {
          best = q;
          unitLabel = u;
        }
      });
      return { key: r.key, name: r.name, invoiceCount: r.invoiceIds.size, quantity: r.quantity, unitLabel, amount: r.amount };
    })
    .sort((a, b) => b.amount - a.amount);

  // ----- per-year table -----
  const yearMap = new Map<string, GuestYearRow>();
  for (const r of finalRows) {
    const year = (r.date || '').slice(0, 4) || '—';
    const y = yearMap.get(year) || { year, count: 0, total: 0 };
    y.count += 1;
    y.total += r.total;
    yearMap.set(year, y);
  }
  const byYear = Array.from(yearMap.values()).sort((a, b) => b.year.localeCompare(a.year));

  // ----- first arrival -----
  const profileDate = normalizeDate(guest.firstArrivalDate);
  const invoiceDates = finalRows.map((r) => r.date).filter(Boolean).sort();
  let firstArrivalDate = '';
  let firstArrivalSource: GuestSummary['firstArrivalSource'] = '';
  if (profileDate) {
    firstArrivalDate = profileDate;
    firstArrivalSource = 'profile';
  } else if (invoiceDates.length > 0) {
    firstArrivalDate = invoiceDates[0];
    firstArrivalSource = 'invoice';
  } else if (normalizeDate(guest.createdAt)) {
    firstArrivalDate = normalizeDate(guest.createdAt);
    firstArrivalSource = 'registered';
  }

  return {
    invoices: rows,
    finalCount: finalRows.length,
    proformaCount: rows.length - finalRows.length,
    totalAmount: finalRows.reduce((s, r) => s + r.total, 0),
    totalPaid: finalRows.reduce((s, r) => s + Math.min(r.paid, r.total), 0),
    totalDebt: finalRows.reduce((s, r) => s + r.remaining, 0),
    firstArrivalDate,
    firstArrivalSource,
    lastVisitDate: invoiceDates.length > 0 ? invoiceDates[invoiceDates.length - 1] : '',
    categories: categoriesOut,
    stays: { visits: stayInvoices.size, nights },
    food: { visits: foodInvoices.size, servings, amount: foodAmount },
    byYear
  };
}
