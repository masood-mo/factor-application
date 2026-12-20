import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  orderBy
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  LodgeSettings,
  Category,
  Item,
  SalesInvoice,
  PurchaseInvoice,
  Guest,
  WalletTransaction,
  Cheque,
  WagePayment,
  WageCategory,
  BudgetRowConfig,
  Investor,
  InvestorPayout,
  Vendor
} from '../types';
import { getCurrentJalaliDate, normalizePersianText, toEnglishDigits } from '../utils/persianDate';
import { computePaymentState, makeSettlementPayment, SETTLEMENT_STAGE_TITLE } from '../utils/payments';
import {
  applyGuestToInvoice,
  guestIdentityChanged,
  guestIdentityFields,
  isProformaInvoice,
  sameInvoiceIdentity
} from '../utils/guestSync';
import { resolveSalesInvoicesWithCatalog } from '../utils/categorySync';
import { DEFAULT_BEHAVIOR_TAGS, DEFAULT_REFERRAL_SOURCES } from '../utils/crmHelpers';

const SETTINGS_DOC = 'general';

export const DEFAULT_BUDGET_ROWS: BudgetRowConfig[] = [
  {
    id: 'b-wages',
    name: 'حقوق و دستمزد و انعام پرسنل',
    percentage: 20,
    description: 'حقوق و دستمزد پرسنل اقامتگاه، آشپزخانه و خدمات',
    isWageRow: true,
    isLocked: true,
  },
  {
    id: 'b-pcat-1',
    name: 'مواد غذایی و بهداشتی',
    percentage: 25,
    description: 'هزینه خرید مواد خوراکی، دیزی، گوشت، برنج، شوینده‌ها و ملزومات بهداشتی',
    purchaseCategoryId: 'pcat-1',
    isLocked: true,
  },
  {
    id: 'b-pcat-2',
    name: 'قبض و اینترنت',
    percentage: 5,
    description: 'قبوض آب، برق، گاز، اشتراک اینترنت و تلفن اقامتگاه',
    purchaseCategoryId: 'pcat-2',
    isLocked: true,
  },
  {
    id: 'b-pcat-3',
    name: 'تعمیرات و نگهداری',
    percentage: 10,
    description: 'کاهگل‌کاری، تاسیسات، رنگ‌آمیزی و مرمت سنتی بنا',
    purchaseCategoryId: 'pcat-3',
    isLocked: true,
  },
  {
    id: 'b-pcat-4',
    name: 'تبلیغات و محیط زیست',
    percentage: 5,
    description: 'تبلیغات مجازی، عکاسی، تفکیک زباله و حفاظت از محیط زیست',
    purchaseCategoryId: 'pcat-4',
    isLocked: true,
  },
  {
    id: 'b-investor',
    name: 'سود سرمایه‌گذار',
    percentage: 35,
    description: 'سهم سود مصوب سرمایه‌گذار از سود عملیاتی اقامتگاه',
    isInvestorShare: true,
    isLocked: true,
  },
];

export const DEFAULT_PURCHASE_CATEGORIES: Category[] = [
  { id: 'pcat-1', name: 'مواد غذایی و بهداشتی', description: 'مواد خوراکی، گوشت، برنج، لبنیات، شوینده‌ها و اقلام بهداشتی', type: 'PURCHASE' },
  { id: 'pcat-2', name: 'قبض و اینترنت', description: 'قبوض آب، برق، گاز، اشتراک اینترنت و تلفن اقامتگاه', type: 'PURCHASE' },
  { id: 'pcat-3', name: 'تعمیرات و نگهداری', description: 'تعمیرات تاسیسات، رنگ‌آمیزی، بهسازی اتاق‌ها و مرمت بنا', type: 'PURCHASE' },
  { id: 'pcat-4', name: 'تبلیغات و محیط زیست', description: 'تبلیغات، تولید محتوا، تفکیک پسماند و محیط زیست بوم‌گردی', type: 'PURCHASE' },
  { id: 'pcat-5', name: 'تجهیزات و ملزومات مصرفی', description: 'ظروف، ملحفه، منسوجات و تجهیزات مصرفی اقامتگاه', type: 'PURCHASE' },
];

export const DEFAULT_PURCHASE_ITEMS: Item[] = [];

export const DEFAULT_SETTINGS: LodgeSettings = {
  lodgeName: 'اقامتگاه بوم‌گردی خانه برزک',
  lodgeLogo: '/lodge-logo.svg',
  signatureImage: '',
  stampImage: '',
  economicCode: '411548796541',
  phone: '09132608400 - 03155663322',
  address: 'استان اصفهان، کاشان، شهر تاریخی و توریستی برزک، محله مصلی، کوچه باغ گل سرخ',
  taxRate: 0,
  accountNumber: '110-854721-1',
  cardNumber: '6037-9975-4321-8890',
  shaba: 'IR450170000000110854721001',
  accountOwner: 'مسعود ملائی (اقامتگاه بوم‌گردی خانه برزک)',
  units: ['نفر/شب', 'اتاق/شب', 'عدد', 'پرس', 'وعده', 'دست', 'کیلوگرم', 'تور', 'بسته', 'ساعت', 'بطری'],
  customerTitle: 'مهمان',
  whatsappShareTemplate: 'دوست گرامی با احترام، صورتحساب اقامتگاه بوم‌گردی خانه برزک به پیوست تقدیم می‌گردد:',
  chequeAlarmDays: 2,
  budgetRows: DEFAULT_BUDGET_ROWS,
  investorSharePercent: 35,
  investorExemptCategoryIds: ['cat-3'],
  invoiceTemplate: 'detailed',
  rooms: [],
  behaviorTags: DEFAULT_BEHAVIOR_TAGS,
  referralSources: DEFAULT_REFERRAL_SOURCES,
};

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-1', name: 'اقامت و صبحانه محلی', description: 'رزرو اتاق‌های سنتی خانه برزک همراه با صبحانه ویژه' },
  { id: 'cat-2', name: 'رستوران و نوشیدنی‌های سنتی', description: 'غذاهای سنتی کاشان، دیزی، شربت گل محمدی و دمنوش' },
  { id: 'cat-3', name: 'دست‌آفرید و صنایع دستی برزک', description: 'گلاب ناب، عرق نعنا، گلیم سنتی و سوغات برزک' },
  { id: 'cat-4', name: 'تور، بوم‌گردی و تجارب محلی', description: 'تور باغ‌گردی گل محمدی، رصد ستارگان و کویرنوردی' },
  { id: 'cat-5', name: 'سایر خدمات و پذیرایی اختصاصی', description: 'خدمات ویژه، عکاسی سنتی، حمل و نقل توریستی' }
];

export const DEFAULT_ITEMS: Item[] = [
  { id: 'item-1', categoryId: 'cat-1', categoryName: 'اقامت و صبحانه محلی', name: 'اقامت در سوئیت شاه‌نشین مهتاب (با صبحانه بوفه)', unit: 'نفر/شب', basePrice: 950000 },
  { id: 'item-2', categoryId: 'cat-1', categoryName: 'اقامت و صبحانه محلی', name: 'اقامت در اتاق سنتی ترنج (همراه صبحانه)', unit: 'نفر/شب', basePrice: 750000 },
  { id: 'item-3', categoryId: 'cat-1', categoryName: 'اقامت و صبحانه محلی', name: 'رزرو دربست حیاط و خانه برزک', unit: 'اتاق/شب', basePrice: 6500000 },
  { id: 'item-4', categoryId: 'cat-2', categoryName: 'رستوران و نوشیدنی‌های سنتی', name: 'دیزی سنگی ویژه با نان محلی، ترشی و دوغ کوزه', unit: 'پرس', basePrice: 320000 },
  { id: 'item-5', categoryId: 'cat-2', categoryName: 'رستوران و نوشیدنی‌های سنتی', name: 'شامی کباب قرمساق سنتی برزک', unit: 'پرس', basePrice: 280000 },
  { id: 'item-6', categoryId: 'cat-2', categoryName: 'رستوران و نوشیدنی‌های سنتی', name: 'سرویس چای آتشی، شربت زعفران و گلاب ناب برزک', unit: 'وعده', basePrice: 95000 },
  { id: 'item-7', categoryId: 'cat-3', categoryName: 'دست‌آفرید و صنایع دستی برزک', name: 'گلاب ناب سنتی دوآتشه برزک (۱ لیتر)', unit: 'بطری', basePrice: 220000 },
  { id: 'item-8', categoryId: 'cat-3', categoryName: 'دست‌آفرید و صنایع دستی برزک', name: 'عرق بیدمشک و نعناع اصل برزک', unit: 'بطری', basePrice: 150000 },
  { id: 'item-9', categoryId: 'cat-3', categoryName: 'دست‌آفرید و صنایع دستی برزک', name: 'گلیم دست‌بافت پشمی نقشه بومی', unit: 'عدد', basePrice: 2400000 },
  { id: 'item-10', categoryId: 'cat-4', categoryName: 'تور، بوم‌گردی و تجارب محلی', name: 'تور تجربه گلچینی و گلاب‌گیری سنتی برزک', unit: 'نفر', basePrice: 380000 },
  { id: 'item-11', categoryId: 'cat-4', categoryName: 'تور، بوم‌گردی و تجارب محلی', name: 'گشت بافت تاریخی، آسیاب آبی و تپه قلعه', unit: 'تور', basePrice: 850000 }
];

export const DEFAULT_GUESTS: Guest[] = [
  {
    id: 'guest-1',
    name: 'دکتر علیرضا افشار',
    phone: '09121112233',
    job: 'استاد دانشگاه و پژوهشگر معماری',
    city: 'تهران',
    description: 'علاقه‌مند به اتاق‌های آرام و نورگیر، ترجیح غذای ارگانیک و بدون شکر، مشتری وفادار فصل پاییز',
    walletBalance: 1500000,
    tags: ['VIP', 'معماری سنتی', 'سفر خانوادگی'],
    createdAt: '1403/02/10'
  },
  {
    id: 'guest-2',
    name: 'خانم مهندس سارا صبوری',
    phone: '09358889900',
    job: 'طراح گرافیک و عکاس مستند',
    city: 'اصفهان',
    description: 'عکاس تورهای گلاب‌گیری و علاقه‌مند به کارگاه‌های بوم‌گردی',
    walletBalance: 0,
    tags: ['عکاسی', 'تور گلاب‌گیری'],
    createdAt: '1403/03/15'
  }
];

export const DEFAULT_VENDORS: Vendor[] = [
  { id: 'vendor-1', name: 'هایپرمارکت و خواربار باران برزک', phone: '09132619001', category: 'مواد غذایی و پذیرایی' },
  { id: 'vendor-2', name: 'قصابی و پروتئینی برادران برزکی', phone: '09132619002', category: 'گوشت و مرغ' },
  { id: 'vendor-3', name: 'ابزارآلات و تأسیسات سنتی کاشان', phone: '09133611122', category: 'تعمیر و نگهداری' },
  { id: 'vendor-4', name: 'اداره آب، برق و گاز برزک', phone: '', category: 'قبوض و انرژی' }
];

export const DEFAULT_INVESTORS: Investor[] = [
  {
    id: 'inv-1',
    name: 'حاج محمدتقی برزکی',
    sharePercent: 60,
    phone: '09131612345',
    cardNumber: '6037-9911-2233-4455',
    shaba: 'IR120170000000112233445501',
    notes: 'سرمایه‌گذار اصلی مرمت بنا و تجهیز سوئیت‌های سنتی اقامتگاه',
    createdAt: '1402/01/01'
  },
  {
    id: 'inv-2',
    name: 'مهندس حمیدرضا ملائی',
    sharePercent: 40,
    phone: '09123456789',
    cardNumber: '5022-2910-8877-6655',
    shaba: 'IR880170000000887766550001',
    notes: 'سرمایه‌گذار توسعه بوم‌گردی و تجارب محلی',
    createdAt: '1402/01/01'
  }
];

export const DEFAULT_INVESTOR_PAYOUTS: InvestorPayout[] = [
  {
    id: 'payout-1',
    investorId: 'inv-1',
    investorName: 'حاج محمدتقی برزکی',
    amount: 18000000,
    date: '1403/04/15',
    paymentMethod: 'BANK_TRANSFER',
    referenceNumber: 'TRX-894210',
    period: 'سود سه ماهه بهار ۱۴۰۳',
    notes: 'واریز سود مصوب به حساب شبا پس از کسر هزینه‌ها و اقلام معاف',
    paid: true,
    calculatedProfitShare: 18000000,
    createdAt: '1403/04/15T10:00:00.000Z'
  },
  {
    id: 'payout-2',
    investorId: 'inv-2',
    investorName: 'مهندس حمیدرضا ملائی',
    amount: 12000000,
    date: '1403/04/15',
    paymentMethod: 'CARD_TO_CARD',
    referenceNumber: 'TRX-894211',
    period: 'سود سه ماهه بهار ۱۴۰۳',
    notes: 'واریز علی‌الحساب سود سهم ۴۰ درصدی فصل بهار',
    paid: true,
    calculatedProfitShare: 12000000,
    createdAt: '1403/04/15T10:15:00.000Z'
  }
];

// --- Local Storage & Firestore Helpers ---
function sanitizeForFirestore<T>(data: T): T {
  return JSON.parse(JSON.stringify(data, (_, value) => {
    return value === undefined ? null : value;
  }));
}

/** Unique id: two records created within the same millisecond must never share an id. */
function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

// Result of the most recent Firestore call, shown in the UI so it is obvious when a device is only
// displaying its own local copy of the data (offline / blocked) instead of the shared database.
export interface SyncStatus {
  ok: boolean | null; // null = nothing has been tried yet
  at: number; // epoch ms of the last attempt
  error?: string;
}
let lastSyncStatus: SyncStatus = { ok: null, at: 0 };
export function getSyncStatus(): SyncStatus {
  return lastSyncStatus;
}

async function safeFirestoreOp<T>(op: () => Promise<T>, timeoutMs = 15000): Promise<T | null> {
  try {
    let timedOut = false;
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => {
        timedOut = true;
        resolve(null);
      }, timeoutMs)
    );
    const result = await Promise.race([op(), timeoutPromise]);
    lastSyncStatus = timedOut && result === null
      ? { ok: false, at: Date.now(), error: 'timeout' }
      : { ok: true, at: Date.now() };
    return result;
  } catch (err) {
    console.warn('Firestore operation error (fallback to local):', err);
    lastSyncStatus = { ok: false, at: Date.now(), error: err instanceof Error ? err.message : String(err) };
    return null;
  }
}

function getLocalCache<T>(key: string, defaultVal: T): T {
  try {
    const raw = localStorage.getItem(`ecolodge_${key}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn(`Local cache read error for ${key}:`, e);
  }
  return defaultVal;
}

function setLocalCache<T>(key: string, val: T): void {
  try {
    localStorage.setItem(`ecolodge_${key}`, JSON.stringify(val));
  } catch (e) {
    console.warn(`Local cache write error for ${key}:`, e);
  }
}

// Track IDs that the user explicitly deleted so background fetches never resurrect them
function getDeletedIds(collectionKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(`ecolodge_deleted_${collectionKey}`);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
}

function markAsDeleted(collectionKey: string, id: string): void {
  try {
    const set = getDeletedIds(collectionKey);
    set.add(id);
    localStorage.setItem(`ecolodge_deleted_${collectionKey}`, JSON.stringify(Array.from(set)));
  } catch {}
}

function unmarkDeleted(collectionKey: string, id: string): void {
  try {
    const set = getDeletedIds(collectionKey);
    if (set.has(id)) {
      set.delete(id);
      localStorage.setItem(`ecolodge_deleted_${collectionKey}`, JSON.stringify(Array.from(set)));
    }
  } catch {}
}

/**
 * Universal merger:
 * When isRemoteAuthoritative is true (Firestore responded online), the remote list is the source of truth!
 * Remote items are NOT merged with deleted/stale local items.
 * If offline (isRemoteAuthoritative is false), it safely falls back to local cached items.
 */
function mergeCollections<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  collectionKey: string,
  localList: T[],
  remoteList: T[],
  isRemoteAuthoritative: boolean = false
): T[] {
  const deletedSet = getDeletedIds(collectionKey);

  if (isRemoteAuthoritative) {
    // Online mode: Cloud database is authoritative. Stale local items never resurrect deleted remote docs!
    return remoteList.filter((item) => item && item.id && !deletedSet.has(item.id));
  }

  // Offline / fallback mode
  const map = new Map<string, T>();
  for (const item of localList) {
    if (item && item.id && !deletedSet.has(item.id)) {
      map.set(item.id, item);
    }
  }
  for (const item of remoteList) {
    if (item && item.id && !deletedSet.has(item.id)) {
      const local = map.get(item.id);
      // Offline: keep this device's copy when it is at least as new as the remote copy
      if (local && local.updatedAt && item.updatedAt && local.updatedAt >= item.updatedAt) continue;
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

// --- Cloudflare D1 Sync Bridge ---
async function syncToD1(table: string, item: any, action: 'upsert' | 'delete' = 'upsert') {
  try {
    await fetch('/api/d1-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table, item, action }),
    });
  } catch {
    // Ignore if offline or not running in Cloudflare Pages
  }
}

async function fetchFromD1<T>(table: string): Promise<T[] | null> {
  try {
    const res = await fetch(`/api/d1-sync?table=${table}`);
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        return json.data as T[];
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

// --- National code removal (guest information no longer stores it) ---
function purgeLegacyField(collectionName: string, ids: string[], field: string): void {
  if (ids.length === 0) return;
  void safeFirestoreOp(async () => {
    await Promise.all(ids.map((id) => updateDoc(doc(db, collectionName, id), { [field]: deleteField() })));
  });
}

// --- Sales invoice payment normalisation ---
/**
 * Re-derives the payment state of a stored sales invoice from its payment rows.
 * Legacy invoices that were settled with the "paid" flag only (no payment rows) get an explicit
 * settlement payment of the amount that was settled, so a later price change leaves a visible debt.
 */
function normalizeSalesInvoice(raw: SalesInvoice): SalesInvoice {
  const totalPayable = Number(raw.totalPayable) || 0;
  let payments = Array.isArray(raw.payments) ? raw.payments : [];
  if (payments.length === 0) {
    const legacyPaid = Number(raw.totalPaidAmount) > 0 ? Number(raw.totalPaidAmount) : raw.paid ? totalPayable : 0;
    if (legacyPaid > 0) {
      payments = [
        {
          ...makeSettlementPayment(raw.id, legacyPaid, raw.paymentDate || raw.date || getCurrentJalaliDate()),
          id: `pay-legacy-${raw.id}`,
          createdAt: raw.updatedAt || raw.createdAt || new Date().toISOString()
        }
      ];
    }
  }
  const state = computePaymentState(totalPayable, payments);
  const { guestNationalCode: _legacyNationalCode, ...rest } = raw as SalesInvoice & { guestNationalCode?: string };
  return {
    ...rest,
    invoiceKind: raw.invoiceKind || 'FINAL',
    payments,
    totalPaidAmount: state.totalPaidAmount,
    remainingBalance: state.remainingBalance,
    paid: state.paid,
    paymentDate: state.paid ? raw.paymentDate || '' : ''
  };
}

/** Firestore payload for a sales invoice (also deletes the removed national code field if still stored). */
function salesInvoiceForFirestore(inv: SalesInvoice) {
  return { ...sanitizeForFirestore(inv), guestNationalCode: deleteField() };
}

// --- Settings Operations ---
export async function fetchSettings(): Promise<LodgeSettings> {
  const cached = getLocalCache<LodgeSettings>('settings', DEFAULT_SETTINGS);
  try {
    const docRef = doc(db, 'settings', SETTINGS_DOC);
    const snap = await safeFirestoreOp(() => getDoc(docRef));
    if (snap && snap.exists()) {
      const remote = { ...DEFAULT_SETTINGS, ...snap.data() } as LodgeSettings;
      setLocalCache('settings', remote);
      syncToD1('lodge_settings', { id: 'default', ...remote });
      return remote;
    } else if (snap) {
      safeFirestoreOp(() => setDoc(docRef, sanitizeForFirestore(cached)));
      return cached;
    }
    const d1Data = await fetchFromD1<LodgeSettings>('lodge_settings');
    if (d1Data && d1Data.length > 0) {
      const remote = { ...DEFAULT_SETTINGS, ...d1Data[0] };
      setLocalCache('settings', remote);
      return remote;
    }
    return cached;
  } catch {
    const d1Data = await fetchFromD1<LodgeSettings>('lodge_settings');
    if (d1Data && d1Data.length > 0) {
      const remote = { ...DEFAULT_SETTINGS, ...d1Data[0] };
      setLocalCache('settings', remote);
      return remote;
    }
    return cached;
  }
}

export async function saveSettings(settings: LodgeSettings): Promise<void> {
  setLocalCache('settings', settings);
  safeFirestoreOp(async () => {
    const docRef = doc(db, 'settings', SETTINGS_DOC);
    await setDoc(docRef, sanitizeForFirestore(settings), { merge: true });
  });
  syncToD1('lodge_settings', { id: 'default', ...settings });
}

// --- Category Operations ---
export async function fetchCategories(): Promise<Category[]> {
  const cached = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES);
  try {
    const q = query(collection(db, 'categories'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Category[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Category));
    } else if (snap && snap.empty) {
      // First-time seed of default categories if database collection is completely empty
      const isSeeded = localStorage.getItem('ecolodge_seeded_categories') === 'true';
      if (!isSeeded) {
        for (const c of DEFAULT_CATEGORIES) {
          await safeFirestoreOp(async () => {
            await setDoc(doc(db, 'categories', c.id), sanitizeForFirestore(c), { merge: true });
          });
          remoteList.push(c);
        }
        localStorage.setItem('ecolodge_seeded_categories', 'true');
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('categories', cached, remoteList, isAuth);
    merged.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    setLocalCache('categories', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveCategory(category: Partial<Category>): Promise<Category> {
  const id = category.id || `cat-${Date.now()}`;
  unmarkDeleted('categories', id);
  const catObj: Category = {
    id,
    name: category.name || 'دسته جدید',
    description: category.description || '',
    createdAt: category.createdAt || new Date().toISOString()
  };
  const list = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES);
  const idx = list.findIndex(c => c.id === id);
  if (idx >= 0) list[idx] = catObj;
  else list.push(catObj);
  setLocalCache('categories', list);

  // Propagate renamed category name to items referencing this category
  const items = getLocalCache<Item[]>('items', DEFAULT_ITEMS);
  let hasItemChanges = false;
  items.forEach((it) => {
    if (it.categoryId === id && it.categoryName !== catObj.name) {
      it.categoryName = catObj.name;
      hasItemChanges = true;
      safeFirestoreOp(async () => {
        await setDoc(doc(db, 'items', it.id), { categoryName: catObj.name }, { merge: true });
      });
    }
  });
  if (hasItemChanges) setLocalCache('items', items);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'categories', id), sanitizeForFirestore(catObj), { merge: true });
  });
  return catObj;
}

export async function deleteCategory(id: string): Promise<void> {
  markAsDeleted('categories', id);
  const list = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES).filter(c => c.id !== id);
  setLocalCache('categories', list);
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'categories', id));
  });
}

// --- Item Operations ---
export async function fetchItems(): Promise<Item[]> {
  const cached = getLocalCache<Item[]>('items', DEFAULT_ITEMS);
  try {
    const q = query(collection(db, 'items'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Item[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Item));
    } else if (snap && snap.empty) {
      const isSeeded = localStorage.getItem('ecolodge_seeded_items') === 'true';
      if (!isSeeded) {
        for (const item of DEFAULT_ITEMS) {
          await safeFirestoreOp(async () => {
            await setDoc(doc(db, 'items', item.id), sanitizeForFirestore(item), { merge: true });
          });
          remoteList.push(item);
        }
        localStorage.setItem('ecolodge_seeded_items', 'true');
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('items', cached, remoteList, isAuth);

    // Dynamic category name sync: ensure items reflect the current category name
    const cats = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES);
    merged.forEach((it) => {
      if (it.categoryId) {
        const c = cats.find((cat) => cat.id === it.categoryId);
        if (c && c.name) it.categoryName = c.name;
      }
    });

    merged.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    setLocalCache('items', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveItem(item: Partial<Item>): Promise<Item> {
  const id = item.id || `item-${Date.now()}`;
  unmarkDeleted('items', id);
  const cats = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES);
  const matchedCat = item.categoryId ? cats.find(c => c.id === item.categoryId) : undefined;
  const itemObj: Item = {
    id,
    categoryId: item.categoryId || '',
    categoryName: matchedCat?.name || item.categoryName || 'سایر',
    name: item.name || '',
    unit: item.unit || 'عدد',
    basePrice: Number(item.basePrice) || 0,
    createdAt: item.createdAt || new Date().toISOString()
  };
  const list = getLocalCache<Item[]>('items', DEFAULT_ITEMS);
  const idx = list.findIndex(i => i.id === id);
  const prevItem = idx >= 0 ? list[idx] : undefined;
  if (idx >= 0) list[idx] = itemObj;
  else list.push(itemObj);
  setLocalCache('items', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'items', id), sanitizeForFirestore(itemObj), { merge: true });
  });
  syncToD1('items', itemObj);

  // Propagate catalog item's category (and itemId link) to existing sales invoices
  const normNewName = normalizePersianText(itemObj.name || '');
  const normPrevName = normalizePersianText(prevItem?.name || '');
  const cachedSales = getLocalCache<SalesInvoice[]>('sales_invoices', []);
  let salesChanged = false;
  const updatedSales = cachedSales.map((inv) => {
    if (!Array.isArray(inv.items) || inv.items.length === 0) return inv;
    let invChanged = false;
    const nextItems = inv.items.map((row) => {
      const normRowName = normalizePersianText(row.itemName || '');
      const matchesById = row.itemId === id;
      const matchesByName =
        !row.itemId &&
        normRowName !== '' &&
        (normRowName === normNewName || (normPrevName !== '' && normRowName === normPrevName));
      if (!matchesById && !matchesByName) return row;

      if (
        row.itemId !== id ||
        row.categoryId !== itemObj.categoryId ||
        row.categoryName !== itemObj.categoryName
      ) {
        invChanged = true;
        return {
          ...row,
          itemId: id,
          categoryId: itemObj.categoryId,
          categoryName: itemObj.categoryName,
        };
      }
      return row;
    });
    if (!invChanged) return inv;
    salesChanged = true;
    const nextInv: SalesInvoice = { ...inv, items: nextItems };
    safeFirestoreOp(async () => {
      await setDoc(doc(db, 'sales_invoices', nextInv.id), salesInvoiceForFirestore(nextInv), { merge: true });
    });
    syncToD1('sales_invoices', nextInv);
    return nextInv;
  });
  if (salesChanged) {
    setLocalCache('sales_invoices', updatedSales);
  }

  return itemObj;
}

export async function deleteItem(id: string): Promise<void> {
  markAsDeleted('items', id);
  const list = getLocalCache<Item[]>('items', DEFAULT_ITEMS).filter(i => i.id !== id);
  setLocalCache('items', list);
  syncToD1('items', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'items', id));
  });
}

// --- Purchase Category Operations ---
export async function fetchPurchaseCategories(): Promise<Category[]> {
  const cached = getLocalCache<Category[]>('purchase_categories', DEFAULT_PURCHASE_CATEGORIES);
  try {
    const q = query(collection(db, 'purchase_categories'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Category[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Category));
    } else if (snap && snap.empty) {
      const isSeeded = localStorage.getItem('ecolodge_seeded_purchase_categories') === 'true';
      if (!isSeeded) {
        for (const c of DEFAULT_PURCHASE_CATEGORIES) {
          await safeFirestoreOp(async () => {
            await setDoc(doc(db, 'purchase_categories', c.id), sanitizeForFirestore(c), { merge: true });
          });
          remoteList.push(c);
        }
        localStorage.setItem('ecolodge_seeded_purchase_categories', 'true');
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('purchase_categories', cached, remoteList, isAuth);
    merged.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    setLocalCache('purchase_categories', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function savePurchaseCategory(category: Partial<Category>): Promise<Category> {
  const id = category.id || `pcat-${Date.now()}`;
  unmarkDeleted('purchase_categories', id);
  const catObj: Category = {
    id,
    name: category.name || 'دسته جدید خرید',
    description: category.description || '',
    type: 'PURCHASE',
    createdAt: category.createdAt || new Date().toISOString(),
  };
  const list = getLocalCache<Category[]>('purchase_categories', DEFAULT_PURCHASE_CATEGORIES);
  const idx = list.findIndex((c) => c.id === id);
  if (idx >= 0) list[idx] = catObj;
  else list.push(catObj);
  setLocalCache('purchase_categories', list);

  // Propagate renamed purchase category name to purchase items
  const pitems = getLocalCache<Item[]>('purchase_items', DEFAULT_PURCHASE_ITEMS);
  let hasItemChanges = false;
  pitems.forEach((it) => {
    if (it.categoryId === id && it.categoryName !== catObj.name) {
      it.categoryName = catObj.name;
      hasItemChanges = true;
      safeFirestoreOp(async () => {
        await setDoc(doc(db, 'purchase_items', it.id), { categoryName: catObj.name }, { merge: true });
      });
    }
  });
  if (hasItemChanges) setLocalCache('purchase_items', pitems);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'purchase_categories', id), sanitizeForFirestore(catObj), { merge: true });
  });
  syncToD1('purchase_categories', catObj);
  return catObj;
}

export async function deletePurchaseCategory(id: string): Promise<void> {
  markAsDeleted('purchase_categories', id);
  const list = getLocalCache<Category[]>('purchase_categories', DEFAULT_PURCHASE_CATEGORIES).filter((c) => c.id !== id);
  setLocalCache('purchase_categories', list);
  syncToD1('purchase_categories', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'purchase_categories', id));
  });
}

// --- Purchase Item Operations ---
export async function fetchPurchaseItems(): Promise<Item[]> {
  const cached = getLocalCache<Item[]>('purchase_items', DEFAULT_PURCHASE_ITEMS);
  try {
    const q = query(collection(db, 'purchase_items'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Item[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => listPushItem(remoteList, d));
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('purchase_items', cached, remoteList, isAuth);

    // Dynamic category name sync: ensure purchase items reflect the current category name
    const pcats = getLocalCache<Category[]>('purchase_categories', DEFAULT_PURCHASE_CATEGORIES);
    merged.forEach((it) => {
      if (it.categoryId) {
        const c = pcats.find((cat) => cat.id === it.categoryId);
        if (c && c.name) it.categoryName = c.name;
      }
    });

    merged.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    setLocalCache('purchase_items', merged);
    return merged;
  } catch {
    return cached;
  }
}

function listPushItem(list: Item[], docSnap: any) {
  list.push({ id: docSnap.id, ...docSnap.data() } as Item);
}

export async function savePurchaseItem(item: Partial<Item>): Promise<Item> {
  const id = item.id || `pitem-${Date.now()}`;
  unmarkDeleted('purchase_items', id);
  const pcats = getLocalCache<Category[]>('purchase_categories', DEFAULT_PURCHASE_CATEGORIES);
  const matchedCat = item.categoryId ? pcats.find(c => c.id === item.categoryId) : undefined;
  const itemObj: Item = {
    id,
    categoryId: item.categoryId || '',
    categoryName: matchedCat?.name || item.categoryName || 'سایر هزینه‌ها',
    name: item.name || '',
    unit: item.unit || 'عدد',
    basePrice: Number(item.basePrice) || 0,
    type: 'PURCHASE',
    createdAt: item.createdAt || new Date().toISOString(),
  };
  const list = getLocalCache<Item[]>('purchase_items', DEFAULT_PURCHASE_ITEMS);
  const idx = list.findIndex((i) => i.id === id);
  const prevItem = idx >= 0 ? list[idx] : undefined;
  if (idx >= 0) list[idx] = itemObj;
  else list.push(itemObj);
  setLocalCache('purchase_items', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'purchase_items', id), sanitizeForFirestore(itemObj), { merge: true });
  });
  syncToD1('purchase_items', itemObj);

  // Propagate purchase item category reassignment to matching purchase invoices
  // (only rows still using the old category or empty, preserving explicit manual row overrides)
  if (prevItem && (prevItem.categoryId !== itemObj.categoryId || prevItem.categoryName !== itemObj.categoryName)) {
    const normNewName = normalizePersianText(itemObj.name || '');
    const normPrevName = normalizePersianText(prevItem.name || '');
    const cachedPurchases = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []);
    let purchasesChanged = false;
    const updatedPurchases = cachedPurchases.map((inv) => {
      if (!Array.isArray(inv.items) || inv.items.length === 0) return inv;
      let invChanged = false;
      const nextItems = inv.items.map((row) => {
        const normRowName = normalizePersianText(row.itemName || '');
        const matchesItem =
          row.itemId === id ||
          (!row.itemId && normRowName !== '' && (normRowName === normNewName || (normPrevName !== '' && normRowName === normPrevName)));
        if (!matchesItem) return row;

        const hasOldOrEmptyCat = !row.categoryId || row.categoryId === prevItem.categoryId;
        if (!hasOldOrEmptyCat) return row;

        if (row.categoryId !== itemObj.categoryId || row.categoryName !== itemObj.categoryName) {
          invChanged = true;
          return {
            ...row,
            itemId: row.itemId || id,
            categoryId: itemObj.categoryId,
            categoryName: itemObj.categoryName,
          };
        }
        return row;
      });
      if (!invChanged) return inv;
      purchasesChanged = true;
      const nextInv: PurchaseInvoice = { ...inv, items: nextItems };
      safeFirestoreOp(async () => {
        await setDoc(doc(db, 'purchase_invoices', nextInv.id), sanitizeForFirestore(nextInv), { merge: true });
      });
      syncToD1('purchase_invoices', nextInv);
      return nextInv;
    });
    if (purchasesChanged) {
      setLocalCache('purchase_invoices', updatedPurchases);
    }
  }

  return itemObj;
}

export async function deletePurchaseItem(id: string): Promise<void> {
  markAsDeleted('purchase_items', id);
  const list = getLocalCache<Item[]>('purchase_items', DEFAULT_PURCHASE_ITEMS).filter((i) => i.id !== id);
  setLocalCache('purchase_items', list);
  syncToD1('purchase_items', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'purchase_items', id));
  });
}

// --- Guest Operations ---
export async function fetchGuests(): Promise<Guest[]> {
  const cached = getLocalCache<Guest[]>('guests', DEFAULT_GUESTS);
  try {
    const q = query(collection(db, 'guests'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Guest[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Guest));
    }
    const d1Data = await fetchFromD1<Guest>('guests');
    const combinedRemote = [...remoteList];
    if (d1Data && d1Data.length > 0) {
      for (const item of d1Data) {
        if (!combinedRemote.some((r) => r.id === item.id)) {
          combinedRemote.push(item);
        }
      }
    }
    const isAuth = snap !== null;
    const mergedRaw = mergeCollections('guests', cached, combinedRemote, isAuth);
    // The national code is no longer part of guest information: strip it everywhere it still lingers
    const legacyIds = mergedRaw.filter((g) => 'nationalCode' in (g as object)).map((g) => g.id);
    const merged = mergedRaw.map((g) => {
      if (!('nationalCode' in (g as object))) return g;
      const { nationalCode: _removed, ...clean } = g as Guest & { nationalCode?: string };
      return clean as Guest;
    });
    if (legacyIds.length > 0) {
      purgeLegacyField('guests', legacyIds, 'nationalCode');
      merged.filter((g) => legacyIds.includes(g.id)).forEach((g) => syncToD1('guests', g));
    }
    setLocalCache('guests', merged);
    return merged;
  } catch {
    return cached;
  }
}

export interface SaveGuestOptions {
  /** Invoice currently being saved by the caller; it is written by the caller itself, so skip it here. */
  excludeInvoiceId?: string;
  /** Set false (e.g. during backup restore) to skip updating linked proforma invoices. */
  propagate?: boolean;
}

const digitsOnly = (v?: string | null) => toEnglishDigits(v || '').replace(/\D/g, '');

/**
 * When a guest's identity changes, PROFORMA invoices that snapshot it follow the profile
 * (linked by guestId; legacy proformas without guestId are linked when the match is unambiguous).
 * FINAL invoices are issued documents and are intentionally left untouched.
 */
async function propagateGuestToLinkedRecords(
  prev: Guest | undefined,
  next: Guest,
  options: SaveGuestOptions = {}
): Promise<void> {
  if (!prev || !guestIdentityChanged(prev, next)) return;

  const invoices = await fetchSalesInvoices();
  const prevPhone = digitsOnly(prev.phone);
  const prevName = normalizePersianText(prev.name || '');
  const otherGuests = getLocalCache<Guest[]>('guests', DEFAULT_GUESTS).filter((g) => g.id !== next.id);
  const phoneAmbiguous = prevPhone.length < 10 || otherGuests.some((g) => digitsOnly(g.phone) === prevPhone);
  const nameAmbiguous = !prevName || otherGuests.some((g) => normalizePersianText(g.name || '') === prevName);

  const isLegacyMatch = (inv: SalesInvoice) =>
    !inv.guestId &&
    ((!phoneAmbiguous && digitsOnly(inv.guestPhone) === prevPhone) ||
      (!nameAmbiguous && normalizePersianText(inv.guestName || '') === prevName));

  const changedInvoices: SalesInvoice[] = [];
  for (const inv of invoices) {
    if (!isProformaInvoice(inv)) continue; // issued (FINAL) invoices stay frozen
    if (inv.id === options.excludeInvoiceId) continue;
    if (inv.guestId !== next.id && !isLegacyMatch(inv)) continue;
    const updated = applyGuestToInvoice(inv, next);
    if (updated !== inv) changedInvoices.push({ ...updated, updatedAt: new Date().toISOString() });
  }

  if (changedInvoices.length === 0) return;

  const byId = new Map(changedInvoices.map((i) => [i.id, i] as const));
  const cached = getLocalCache<SalesInvoice[]>('sales_invoices', []);
  setLocalCache('sales_invoices', cached.map((i) => byId.get(i.id) ?? i));
  await Promise.all(
    changedInvoices.map((inv) =>
      safeFirestoreOp(async () => {
        await setDoc(doc(db, 'sales_invoices', inv.id), salesInvoiceForFirestore(inv), { merge: true });
      })
    )
  );
  changedInvoices.forEach((inv) => syncToD1('sales_invoices', inv));
}

export async function saveGuest(guest: Partial<Guest>, options: SaveGuestOptions = {}): Promise<Guest> {
  const id = guest.id || `guest-${Date.now()}`;
  unmarkDeleted('guests', id);
  const guestObj: Guest = {
    id,
    name: guest.name || 'مهمان جدید',
    phone: guest.phone || '',
    job: guest.job || '',
    firstArrivalDate: guest.firstArrivalDate || '',
    city: guest.city || '',
    description: guest.description || '',
    walletBalance: Number(guest.walletBalance) || 0,
    tags: guest.tags || [],
    referrer: guest.referrer || '',
    referrerType: guest.referrerType || (guest.referrerGuestId ? 'GUEST' : guest.referrer ? 'SOURCE' : undefined),
    referrerGuestId: guest.referrerGuestId || '',
    createdAt: guest.createdAt || getCurrentJalaliDate()
  };
  const list = getLocalCache<Guest[]>('guests', DEFAULT_GUESTS);
  const idx = list.findIndex(g => g.id === id);
  const previous: Guest | undefined = idx >= 0 ? { ...list[idx] } : undefined;
  if (idx >= 0) list[idx] = guestObj;
  else list.push(guestObj);
  setLocalCache('guests', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'guests', id), { ...sanitizeForFirestore(guestObj), nationalCode: deleteField() }, { merge: true });
  });
  syncToD1('guests', guestObj);

  // Keep proforma invoices that snapshot this guest's identity in sync
  if (options.propagate !== false) {
    try {
      await propagateGuestToLinkedRecords(previous, guestObj, options);
    } catch (e) {
      console.warn('Guest propagation notice:', e);
    }
  }
  return guestObj;
}

export async function deleteGuest(id: string): Promise<void> {
  markAsDeleted('guests', id);
  const list = getLocalCache<Guest[]>('guests', DEFAULT_GUESTS).filter(g => g.id !== id);
  setLocalCache('guests', list);
  syncToD1('guests', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'guests', id));
  });
}

// --- Wallet Operations ---
export async function fetchWalletTransactions(): Promise<WalletTransaction[]> {
  const cached = getLocalCache<WalletTransaction[]>('wallet_transactions', []);
  try {
    const q = query(collection(db, 'wallet_transactions'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: WalletTransaction[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as WalletTransaction));
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('wallet_transactions', cached, remoteList, isAuth);
    merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    setLocalCache('wallet_transactions', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function recordWalletTransaction(tx: Partial<WalletTransaction>): Promise<WalletTransaction> {
  const id = tx.id || `wtx-${Date.now()}`;
  unmarkDeleted('wallet_transactions', id);
  const txObj: WalletTransaction = {
    id,
    guestId: tx.guestId || '',
    guestName: tx.guestName || '',
    type: tx.type || 'DEPOSIT',
    amount: Number(tx.amount) || 0,
    date: tx.date || getCurrentJalaliDate(),
    method: tx.method || 'CASH',
    referenceNumber: tx.referenceNumber || '',
    chequeNumber: tx.chequeNumber || '',
    invoiceId: tx.invoiceId || '',
    description: tx.description || '',
    createdAt: tx.createdAt || new Date().toISOString()
  };

  const list = getLocalCache<WalletTransaction[]>('wallet_transactions', []);
  list.unshift(txObj);
  setLocalCache('wallet_transactions', list);

  // Update cached guest
  if (tx.guestId) {
    const guests = getLocalCache<Guest[]>('guests', DEFAULT_GUESTS);
    const guestIdx = guests.findIndex(g => g.id === tx.guestId);
    if (guestIdx >= 0) {
      const curBal = Number(guests[guestIdx].walletBalance) || 0;
      const delta = tx.type === 'DEPOSIT' || tx.type === 'REFUND' ? txObj.amount : -txObj.amount;
      guests[guestIdx].walletBalance = Math.max(0, curBal + delta);
      setLocalCache('guests', guests);
    }
  }

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'wallet_transactions', id), sanitizeForFirestore(txObj), { merge: true });
    if (tx.guestId) {
      const gRef = doc(db, 'guests', tx.guestId);
      const gSnap = await getDoc(gRef);
      if (gSnap.exists()) {
        const curBal = Number(gSnap.data().walletBalance) || 0;
        const delta = tx.type === 'DEPOSIT' || tx.type === 'REFUND' ? txObj.amount : -txObj.amount;
        await updateDoc(gRef, { walletBalance: Math.max(0, curBal + delta) });
      }
    }
  });
  return txObj;
}

// --- Cheque Operations ---
export async function fetchCheques(): Promise<Cheque[]> {
  const cached = getLocalCache<Cheque[]>('cheques', []);
  try {
    const q = query(collection(db, 'cheques'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Cheque[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Cheque));
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('cheques', cached, remoteList, isAuth);
    merged.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    setLocalCache('cheques', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveCheque(cheque: Partial<Cheque>): Promise<Cheque> {
  const id = cheque.id || `chq-${Date.now()}`;
  unmarkDeleted('cheques', id);
  const chequeObj: Cheque = {
    id,
    invoiceId: cheque.invoiceId || '',
    invoiceType: cheque.invoiceType || 'SALES',
    type: cheque.type || 'RECEIVABLE',
    chequeNumber: cheque.chequeNumber || '',
    bankName: cheque.bankName || '',
    branchName: cheque.branchName || '',
    accountOwner: cheque.accountOwner || '',
    recipientName: cheque.recipientName || '',
    amount: Number(cheque.amount) || 0,
    dueDate: cheque.dueDate || getCurrentJalaliDate(),
    status: cheque.status || 'PENDING',
    clearanceDate: cheque.clearanceDate || '',
    guestId: cheque.guestId || '',
    guestName: cheque.guestName || '',
    vendorName: cheque.vendorName || '',
    notes: cheque.notes || '',
    createdAt: cheque.createdAt || new Date().toISOString()
  };

  const list = getLocalCache<Cheque[]>('cheques', []);
  const idx = list.findIndex(c => c.id === id);
  if (idx >= 0) list[idx] = chequeObj;
  else list.push(chequeObj);
  setLocalCache('cheques', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'cheques', id), sanitizeForFirestore(chequeObj), { merge: true });
  });
  syncToD1('cheques', chequeObj);
  return chequeObj;
}

export async function deleteCheque(id: string): Promise<void> {
  markAsDeleted('cheques', id);
  const list = getLocalCache<Cheque[]>('cheques', []).filter(c => c.id !== id);
  setLocalCache('cheques', list);
  syncToD1('cheques', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'cheques', id));
  });
}

export async function updateChequeStatus(id: string, status: 'PENDING' | 'CLEARED' | 'BOUNCED', clearanceDate?: string): Promise<void> {
  const list = getLocalCache<Cheque[]>('cheques', []);
  const idx = list.findIndex(c => c.id === id);
  if (idx >= 0) {
    list[idx].status = status;
    list[idx].clearanceDate = status === 'CLEARED' ? (clearanceDate || getCurrentJalaliDate()) : '';
    setLocalCache('cheques', list);
  }

  await safeFirestoreOp(async () => {
    const docRef = doc(db, 'cheques', id);
    await updateDoc(docRef, {
      status,
      clearanceDate: status === 'CLEARED' ? (clearanceDate || getCurrentJalaliDate()) : ''
    });
  });
}

// --- Wage / Payroll Operations ---
export async function fetchWagePayments(): Promise<WagePayment[]> {
  const cached = getLocalCache<WagePayment[]>('wage_payments', []);
  try {
    const q = query(collection(db, 'wage_payments'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: WagePayment[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as WagePayment));
    }
    const d1Data = await fetchFromD1<WagePayment>('wages');
    const combinedRemote = [...remoteList];
    if (d1Data && d1Data.length > 0) {
      for (const item of d1Data) {
        if (!combinedRemote.some((r) => r.id === item.id)) {
          combinedRemote.push(item);
        }
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('wage_payments', cached, combinedRemote, isAuth);
    merged.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    setLocalCache('wage_payments', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveWagePayment(wage: Partial<WagePayment>): Promise<WagePayment> {
  const id = wage.id || newId('wage');
  unmarkDeleted('wage_payments', id);
  // keep the category name snapshot in sync with the chosen category
  const wageCat = wage.categoryId
    ? getLocalCache<WageCategory[]>('wage_categories', DEFAULT_WAGE_CATEGORIES).find((c) => c.id === wage.categoryId)
    : undefined;
  const wageObj: WagePayment = {
    id,
    categoryId: wage.categoryId || '',
    categoryName: wageCat ? wageCat.name : wage.categoryName || '',
    employeeName: wage.employeeName || '',
    role: wage.role || 'پرسنل اقامتگاه',
    phone: wage.phone || '',
    date: wage.date || getCurrentJalaliDate(),
    amount: Number(wage.amount) || 0,
    type: wage.type || 'SALARY',
    paymentMethod: wage.paymentMethod || 'CARD_TO_CARD',
    referenceNumber: wage.referenceNumber || '',
    period: wage.period || '',
    notes: wage.notes || '',
    paid: wage.paid ?? true,
    createdAt: wage.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const list = getLocalCache<WagePayment[]>('wage_payments', []);
  const idx = list.findIndex(w => w.id === id);
  if (idx >= 0) list[idx] = wageObj;
  else list.unshift(wageObj);
  setLocalCache('wage_payments', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'wage_payments', id), sanitizeForFirestore(wageObj), { merge: true });
  });
  syncToD1('wages', wageObj);
  return wageObj;
}

export async function deleteWagePayment(id: string): Promise<void> {
  markAsDeleted('wage_payments', id);
  const list = getLocalCache<WagePayment[]>('wage_payments', []).filter(w => w.id !== id);
  setLocalCache('wage_payments', list);
  syncToD1('wages', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'wage_payments', id));
  });
}

// --- Wage categories (every category sits under the "حقوق و دستمزد" budget row) ---
export const DEFAULT_WAGE_CATEGORIES: WageCategory[] = [];

export async function fetchWageCategories(): Promise<WageCategory[]> {
  const cached = getLocalCache<WageCategory[]>('wage_categories', DEFAULT_WAGE_CATEGORIES);
  try {
    const q = query(collection(db, 'wage_categories'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: WageCategory[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as WageCategory));
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('wage_categories', cached, remoteList, isAuth);
    merged.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    setLocalCache('wage_categories', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveWageCategory(category: Partial<WageCategory>): Promise<WageCategory> {
  const id = category.id || newId('wcat');
  unmarkDeleted('wage_categories', id);
  const pct = Number(category.percentage);
  const catObj: WageCategory = {
    id,
    name: (category.name || '').trim() || 'دسته‌بندی جدید',
    percentage: Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0,
    description: category.description || '',
    createdAt: category.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  const list = getLocalCache<WageCategory[]>('wage_categories', DEFAULT_WAGE_CATEGORIES);
  const idx = list.findIndex((c) => c.id === id);
  if (idx >= 0) list[idx] = catObj;
  else list.push(catObj);
  setLocalCache('wage_categories', list);
  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'wage_categories', id), sanitizeForFirestore(catObj), { merge: true });
  });
  return catObj;
}

export async function deleteWageCategory(id: string): Promise<void> {
  markAsDeleted('wage_categories', id);
  const list = getLocalCache<WageCategory[]>('wage_categories', DEFAULT_WAGE_CATEGORIES).filter((c) => c.id !== id);
  setLocalCache('wage_categories', list);
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'wage_categories', id));
  });
}

// --- Investor Operations ---
export async function fetchInvestors(): Promise<Investor[]> {
  const cached = getLocalCache<Investor[]>('investors', DEFAULT_INVESTORS);
  try {
    const q = query(collection(db, 'investors'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Investor[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Investor));
    }
    const d1Data = await fetchFromD1<Investor>('investors');
    const combinedRemote = [...remoteList];
    if (d1Data && d1Data.length > 0) {
      for (const item of d1Data) {
        if (!combinedRemote.some((r) => r.id === item.id)) {
          combinedRemote.push(item);
        }
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('investors', cached, combinedRemote, isAuth);
    merged.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    setLocalCache('investors', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveInvestor(investor: Partial<Investor>): Promise<Investor> {
  const id = investor.id || `inv-${Date.now()}`;
  unmarkDeleted('investors', id);
  const invObj: Investor = {
    id,
    name: investor.name || '',
    sharePercent: Number(investor.sharePercent) || 0,
    phone: investor.phone || '',
    nationalCode: investor.nationalCode || '',
    cardNumber: investor.cardNumber || '',
    shaba: investor.shaba || '',
    notes: investor.notes || '',
    createdAt: investor.createdAt || new Date().toISOString()
  };

  const list = getLocalCache<Investor[]>('investors', DEFAULT_INVESTORS);
  const idx = list.findIndex(i => i.id === id);
  if (idx >= 0) list[idx] = invObj;
  else list.push(invObj);
  setLocalCache('investors', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'investors', id), sanitizeForFirestore(invObj), { merge: true });
  });
  syncToD1('investors', invObj);
  return invObj;
}

export async function deleteInvestor(id: string): Promise<void> {
  markAsDeleted('investors', id);
  const list = getLocalCache<Investor[]>('investors', DEFAULT_INVESTORS).filter(i => i.id !== id);
  setLocalCache('investors', list);
  syncToD1('investors', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'investors', id));
  });
}

// --- Investor Payouts Operations ---
export async function fetchInvestorPayouts(): Promise<InvestorPayout[]> {
  const cached = getLocalCache<InvestorPayout[]>('investor_payouts', DEFAULT_INVESTOR_PAYOUTS);
  try {
    const q = query(collection(db, 'investor_payouts'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: InvestorPayout[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as InvestorPayout));
    }
    const d1Data = await fetchFromD1<InvestorPayout>('investor_payouts');
    const combinedRemote = [...remoteList];
    if (d1Data && d1Data.length > 0) {
      for (const item of d1Data) {
        if (!combinedRemote.some((r) => r.id === item.id)) {
          combinedRemote.push(item);
        }
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('investor_payouts', cached, combinedRemote, isAuth);
    merged.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    setLocalCache('investor_payouts', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveInvestorPayout(payout: Partial<InvestorPayout>): Promise<InvestorPayout> {
  const id = payout.id || `payout-${Date.now()}`;
  unmarkDeleted('investor_payouts', id);
  const payoutObj: InvestorPayout = {
    id,
    investorId: payout.investorId || '',
    investorName: payout.investorName || '',
    amount: Number(payout.amount) || 0,
    date: payout.date || getCurrentJalaliDate(),
    paymentMethod: payout.paymentMethod || 'BANK_TRANSFER',
    referenceNumber: payout.referenceNumber || '',
    period: payout.period || '',
    notes: payout.notes || '',
    paid: payout.paid ?? true,
    calculatedProfitShare: payout.calculatedProfitShare ? Number(payout.calculatedProfitShare) : undefined,
    createdAt: payout.createdAt || new Date().toISOString()
  };

  const list = getLocalCache<InvestorPayout[]>('investor_payouts', DEFAULT_INVESTOR_PAYOUTS);
  const idx = list.findIndex(p => p.id === id);
  if (idx >= 0) list[idx] = payoutObj;
  else list.unshift(payoutObj);
  setLocalCache('investor_payouts', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'investor_payouts', id), sanitizeForFirestore(payoutObj), { merge: true });
  });
  syncToD1('investor_payouts', payoutObj);
  return payoutObj;
}

export async function deleteInvestorPayout(id: string): Promise<void> {
  markAsDeleted('investor_payouts', id);
  const list = getLocalCache<InvestorPayout[]>('investor_payouts', DEFAULT_INVESTOR_PAYOUTS).filter(p => p.id !== id);
  setLocalCache('investor_payouts', list);
  syncToD1('investor_payouts', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'investor_payouts', id));
  });
}

// --- Sales Invoice Operations ---
export async function fetchSalesInvoices(): Promise<SalesInvoice[]> {
  const cached = getLocalCache<SalesInvoice[]>('sales_invoices', []);
  try {
    const q = query(collection(db, 'sales_invoices'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: SalesInvoice[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as SalesInvoice));
    }
    const d1Data = await fetchFromD1<SalesInvoice>('sales_invoices');
    const combinedRemote = [...remoteList];
    if (d1Data && d1Data.length > 0) {
      for (const item of d1Data) {
        if (!combinedRemote.some((r) => r.id === item.id)) {
          combinedRemote.push(item);
        }
      }
    }
    const isAuth = snap !== null;
    const mergedRaw = mergeCollections('sales_invoices', cached, combinedRemote, isAuth);

    // Re-derive payment state from payment rows (never trust a stale "paid" flag) and drop the national code
    const legacyInvoiceIds = mergedRaw.filter((i) => 'guestNationalCode' in (i as object)).map((i) => i.id);
    const merged = mergedRaw.map(normalizeSalesInvoice);
    if (legacyInvoiceIds.length > 0) {
      purgeLegacyField('sales_invoices', legacyInvoiceIds, 'guestNationalCode');
      merged.filter((i) => legacyInvoiceIds.includes(i.id)).forEach((i) => syncToD1('sales_invoices', i));
    }

    // Dynamic category sync for invoice items based on live sales catalog items and categories
    const currentCats = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES);
    const currentItems = getLocalCache<Item[]>('items', DEFAULT_ITEMS);
    const resolvedMerged = resolveSalesInvoicesWithCatalog(merged, currentCats, currentItems);

    resolvedMerged.sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
    setLocalCache('sales_invoices', resolvedMerged);
    return resolvedMerged;
  } catch {
    const currentCats = getLocalCache<Category[]>('categories', DEFAULT_CATEGORIES);
    const currentItems = getLocalCache<Item[]>('items', DEFAULT_ITEMS);
    return resolveSalesInvoicesWithCatalog(cached.map(normalizeSalesInvoice), currentCats, currentItems);
  }
}

export interface SaveSalesInvoiceOptions {
  /**
   * Set false when the invoice is saved as-is from stored data (convert proforma, backup restore, ...),
   * so a possibly stale snapshot can never overwrite the guest profile.
   */
  syncGuest?: boolean;
}

export async function saveSalesInvoice(
  invoice: Partial<SalesInvoice>,
  options: SaveSalesInvoiceOptions = {}
): Promise<SalesInvoice> {
  const currentList = getLocalCache<SalesInvoice[]>('sales_invoices', []);
  let targetId = invoice.id;
  if (!targetId && invoice.serialNumber) {
    const matched = currentList.find(
      (inv) => inv.serialNumber.trim() === invoice.serialNumber!.trim()
    );
    if (matched) {
      targetId = matched.id;
    }
  }
  const id = targetId || `inv-s-${Date.now()}`;
  unmarkDeleted('sales_invoices', id);
  const totalPayable = Number(invoice.totalPayable) || 0;
  let payments = invoice.payments || [];
  if (payments.length === 0 && invoice.paid) {
    // Caller says "settled" but has no payment rows (backup restore / legacy data): record the settled amount
    // explicitly instead of treating whatever the NEW total is as paid.
    const settledAmount = Number(invoice.totalPaidAmount) > 0 ? Number(invoice.totalPaidAmount) : totalPayable;
    payments = [makeSettlementPayment(id, settledAmount, invoice.paymentDate || getCurrentJalaliDate())];
  }
  // Payment state is always derived from the payment rows, never from a (possibly stale) "paid" flag
  const { totalPaidAmount, remainingBalance, paid: isFullyPaid } = computePaymentState(totalPayable, payments);

  const invoiceObj: SalesInvoice = {
    id,
    serialNumber: invoice.serialNumber || `INV-${Math.floor(1000 + Math.random() * 9000)}`,
    invoiceKind: invoice.status === 'PROFORMA' || invoice.invoiceKind === 'PROFORMA' ? 'PROFORMA' : 'FINAL',
    status: invoice.status || invoice.invoiceKind || 'FINAL',
    date: invoice.date || getCurrentJalaliDate(),
    guestId: invoice.guestId || '',
    guestName: invoice.guestName || '',
    guestPhone: invoice.guestPhone || '',
    guestJob: invoice.guestJob || '',
    notes: invoice.notes || '',
    items: invoice.items || [],
    totalItemsAmount: Number(invoice.totalItemsAmount) || 0,
    totalDiscountAmount: Number(invoice.totalDiscountAmount) || 0,
    totalTaxAmount: Number(invoice.totalTaxAmount) || 0,
    totalPayable,
    totalPayableInWords: invoice.totalPayableInWords || '',
    payments,
    totalPaidAmount,
    remainingBalance,
    paid: isFullyPaid,
    paymentDate: isFullyPaid ? invoice.paymentDate || getCurrentJalaliDate() : '',
    stayRooms: Array.isArray(invoice.stayRooms) ? invoice.stayRooms : [],
    internalGuestNotes: invoice.internalGuestNotes || '',
    checkInDate: invoice.checkInDate || '',
    stayNights: invoice.stayNights !== undefined && invoice.stayNights !== null && Number(invoice.stayNights) > 0
      ? Number(invoice.stayNights)
      : undefined,
    guestBehaviorTags: Array.isArray(invoice.guestBehaviorTags) ? invoice.guestBehaviorTags : [],
    createdAt: invoice.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  // 1. Auto register / sync guest if guestName is provided
  // An issued (FINAL) invoice that is re-saved with its guest fields unchanged keeps its frozen snapshot
  // and must not push that (possibly old) snapshot into the guest profile.
  const storedInvoice = currentList.find((i) => i.id === id);
  const frozenFinal =
    invoiceObj.invoiceKind === 'FINAL' && !!storedInvoice && sameInvoiceIdentity(storedInvoice, invoiceObj);

  if (options.syncGuest !== false && !frozenFinal && invoiceObj.guestName.trim()) {
    try {
      const guests = getLocalCache<Guest[]>('guests', DEFAULT_GUESTS);
      const cleanPhone = toEnglishDigits(invoiceObj.guestPhone || '').replace(/\D/g, '');
      const normName = normalizePersianText(invoiceObj.guestName);

      let existingGuest: Guest | undefined;
      let linkedExplicitly = false;

      if (invoiceObj.guestId) {
        existingGuest = guests.find((g) => g.id === invoiceObj.guestId);
        linkedExplicitly = Boolean(existingGuest);
      }
      if (!existingGuest && cleanPhone.length >= 10) {
        existingGuest = guests.find(
          (g) => g.phone && toEnglishDigits(g.phone).replace(/\D/g, '') === cleanPhone
        );
      }
      if (!existingGuest && normName) {
        existingGuest = guests.find(
          (g) => normalizePersianText(g.name) === normName
        );
      }

      let finalGuest: Guest | undefined;

      if (existingGuest) {
        invoiceObj.guestId = existingGuest.id;
        const updatedGuest: Guest = { ...existingGuest };
        let updated = false;

        const incoming = {
          name: invoiceObj.guestName.trim(),
          phone: (invoiceObj.guestPhone || '').trim(),
          job: (invoiceObj.guestJob || '').trim(),
        };
        // When the invoice is explicitly linked to this guest, the user's edit is authoritative
        // (including clearing a field). When it was only matched heuristically, never blank out profile data.
        (['name', 'phone', 'job'] as const).forEach((key) => {
          const nextVal = incoming[key];
          const curVal = (existingGuest![key] || '').trim();
          if (nextVal === curVal) return;
          if (!nextVal && !linkedExplicitly) return;
          updatedGuest[key] = nextVal;
          updated = true;
        });

        finalGuest = updated
          ? await saveGuest(updatedGuest, { excludeInvoiceId: id })
          : existingGuest;
      } else {
        const newGuestId = invoiceObj.guestId || `guest-${Date.now()}`;
        const newGuest: Guest = {
          id: newGuestId,
          name: invoiceObj.guestName.trim(),
          phone: invoiceObj.guestPhone ? invoiceObj.guestPhone.trim() : '',
          job: invoiceObj.guestJob ? invoiceObj.guestJob.trim() : '',
          city: '',
          description: `ثبت خودکار همزمان با صدور فاکتور ${invoiceObj.serialNumber}`,
          walletBalance: 0,
          tags: ['مهمان فاکتور'],
          createdAt: invoiceObj.date || getCurrentJalaliDate()
        };
        finalGuest = await saveGuest(newGuest);
        invoiceObj.guestId = finalGuest.id;
      }

      // The invoice snapshot always mirrors the guest profile after the sync
      if (finalGuest) Object.assign(invoiceObj, guestIdentityFields(finalGuest));
    } catch (e) {
      console.warn('Auto guest sync notice:', e);
    }
  }

  // 2. Immediately update local cache for invoice
  const list = getLocalCache<SalesInvoice[]>('sales_invoices', []);
  const idx = list.findIndex(i => i.id === id);
  if (idx >= 0) list[idx] = invoiceObj;
  else list.unshift(invoiceObj);
  setLocalCache('sales_invoices', list);

  // 3. Sync to Firestore (timeout-protected so UI never hangs)
  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'sales_invoices', id), salesInvoiceForFirestore(invoiceObj), { merge: true });
  });

  // 4. Cloudflare D1 Sync
  syncToD1('sales_invoices', invoiceObj);

  return invoiceObj;
}

export async function deleteSalesInvoice(id: string): Promise<void> {
  markAsDeleted('sales_invoices', id);
  const list = getLocalCache<SalesInvoice[]>('sales_invoices', []).filter(i => i.id !== id);
  setLocalCache('sales_invoices', list);
  syncToD1('sales_invoices', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'sales_invoices', id));
  });
}

/**
 * "Mark as settled" button. Settling adds ONE settlement payment for exactly the remaining amount
 * (so the payment rows keep adding up to the total); un-settling removes the system settlement
 * payment(s) only and never real payments entered by the user.
 */
export async function toggleSalesInvoicePaid(id: string, paid: boolean): Promise<void> {
  const list = getLocalCache<SalesInvoice[]>('sales_invoices', []);
  const found = list.find((i) => i.id === id);
  if (!found) return;
  const inv = normalizeSalesInvoice(found);

  let payments = [...(inv.payments || [])];
  if (paid) {
    const { remainingBalance } = computePaymentState(inv.totalPayable, payments);
    if (remainingBalance > 0) {
      payments.push(makeSettlementPayment(id, remainingBalance, getCurrentJalaliDate()));
    }
  } else {
    payments = payments.filter((p) => p.stageTitle !== SETTLEMENT_STAGE_TITLE);
  }

  await saveSalesInvoice(
    { ...inv, payments, paid: false, totalPaidAmount: 0, paymentDate: '' },
    { syncGuest: false }
  );
}

// --- Purchase Invoice Operations ---
export async function fetchPurchaseInvoices(): Promise<PurchaseInvoice[]> {
  const cached = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []);
  try {
    const q = query(collection(db, 'purchase_invoices'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: PurchaseInvoice[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => {
        const data = d.data();
        const totalAmount = Number(data.totalPaid || data.totalAmount) || 0;
        const payments = data.payments || [];
        const totalPaidAmount = payments.length > 0 
          ? payments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0)
          : (data.paid ? totalAmount : 0);
        const remainingBalance = Math.max(0, totalAmount - totalPaidAmount);
        
        remoteList.push({
          id: d.id,
          ...data,
          payments,
          totalPaidAmount,
          remainingBalance,
          paid: (totalAmount > 0 && remainingBalance === 0) ? true : (data.paid ?? true)
        } as PurchaseInvoice);
      });
    }
    const d1Data = await fetchFromD1<PurchaseInvoice>('purchase_invoices');
    const combinedRemote = [...remoteList];
    if (d1Data && d1Data.length > 0) {
      for (const item of d1Data) {
        if (!combinedRemote.some((r) => r.id === item.id)) {
          combinedRemote.push(item);
        }
      }
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('purchase_invoices', cached, combinedRemote, isAuth);

    // Dynamic category name sync for purchase items based on current purchase categories
    const currentPurchaseCats = getLocalCache<Category[]>('purchase_categories', DEFAULT_PURCHASE_CATEGORIES);
    const pCatMap = new Map<string, string>();
    currentPurchaseCats.forEach(c => {
      pCatMap.set(c.id, c.name);
    });
    merged.forEach(inv => {
      if (Array.isArray(inv.items)) {
        inv.items.forEach(it => {
          if (it.categoryId && pCatMap.has(it.categoryId)) {
            it.categoryName = pCatMap.get(it.categoryId)!;
          }
        });
      }
    });

    merged.sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
    setLocalCache('purchase_invoices', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function savePurchaseInvoice(invoice: Partial<PurchaseInvoice>): Promise<PurchaseInvoice> {
  const currentList = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []);
  let targetId = invoice.id;
  if (!targetId && invoice.serialNumber) {
    const matched = currentList.find(
      (inv) => inv.serialNumber.trim() === invoice.serialNumber!.trim()
    );
    if (matched) {
      targetId = matched.id;
    }
  }
  const id = targetId || `inv-p-${Date.now()}`;
  unmarkDeleted('purchase_invoices', id);
  const totalAmount = Number(invoice.totalPaid || invoice.totalAmount) || 0;
  const payments = invoice.payments || [];
  const totalPaidAmount = payments.length > 0
    ? payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    : (invoice.paid ? totalAmount : (Number(invoice.totalPaidAmount) || 0));
  const remainingBalance = Math.max(0, totalAmount - totalPaidAmount);
  const isFullyPaid = (totalAmount > 0 && remainingBalance === 0) || (invoice.paid ?? true);

  const cleanItems = (invoice.items || []).map((it, idx) => ({
    id: it.id || `prow-${Date.now()}-${idx + 1}`,
    rowNum: it.rowNum || idx + 1,
    itemId: it.itemId || '',
    itemName: it.itemName || '',
    categoryId: it.categoryId || '',
    categoryName: it.categoryName || '',
    unit: it.unit || 'عدد',
    quantity: Number(it.quantity) || 1,
    unitPrice: Number(it.unitPrice) || 0,
    totalPrice: Number(it.totalPrice) || 0,
    discount: Number(it.discount) || 0,
    paidAmount: Number(it.paidAmount) || 0,
    description: it.description || ''
  }));

  const invoiceObj: PurchaseInvoice = {
    id,
    serialNumber: invoice.serialNumber || `PUR-${Math.floor(1000 + Math.random() * 9000)}`,
    date: invoice.date || getCurrentJalaliDate(),
    vendorName: (invoice.vendorName || '').trim(),
    vendorPhone: (invoice.vendorPhone || '').trim(),
    notes: (invoice.notes || '').trim(),
    items: cleanItems,
    totalAmount: Number(invoice.totalAmount) || 0,
    totalDiscount: Number(invoice.totalDiscount) || 0,
    totalPaid: Number(invoice.totalPaid) || 0,
    payments,
    totalPaidAmount,
    remainingBalance,
    paid: isFullyPaid,
    paymentDate: invoice.paymentDate || (isFullyPaid ? getCurrentJalaliDate() : ''),
    createdAt: invoice.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  // Auto register vendor in vendors catalog if not already present (Requirement ب)
  if (invoiceObj.vendorName) {
    try {
      const vendors = getLocalCache<Vendor[]>('vendors', DEFAULT_VENDORS);
      const normName = normalizePersianText(invoiceObj.vendorName);
      const exists = vendors.some((v) => normalizePersianText(v.name) === normName);
      if (!exists) {
        await saveVendor({
          name: invoiceObj.vendorName,
          phone: invoiceObj.vendorPhone || '',
          notes: `ثبت خودکار همزمان با صدور فاکتور خرید ${invoiceObj.serialNumber}`
        });
      }
    } catch (e) {
      console.warn('Auto vendor sync notice:', e);
    }
  }

  const list = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []);
  const idx = list.findIndex(i => i.id === id);
  if (idx >= 0) list[idx] = invoiceObj;
  else list.unshift(invoiceObj);
  setLocalCache('purchase_invoices', list);

  safeFirestoreOp(async () => {
    await setDoc(doc(db, 'purchase_invoices', id), sanitizeForFirestore(invoiceObj), { merge: true });
  });
  syncToD1('purchase_invoices', invoiceObj);
  return invoiceObj;
}

// --- Vendor Operations (Requirement ب) ---
export async function fetchVendors(): Promise<Vendor[]> {
  const cached = getLocalCache<Vendor[]>('vendors', DEFAULT_VENDORS);
  try {
    const q = query(collection(db, 'vendors'));
    const snap = await safeFirestoreOp(() => getDocs(q));
    const remoteList: Vendor[] = [];
    if (snap && !snap.empty) {
      snap.forEach((d) => remoteList.push({ id: d.id, ...d.data() } as Vendor));
    }
    const isAuth = snap !== null;
    const merged = mergeCollections('vendors', cached, remoteList, isAuth);

    // Also collect vendors from all existing purchase invoices
    const purchaseInvoices = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []);
    purchaseInvoices.forEach((inv) => {
      const vName = (inv.vendorName || '').trim();
      if (vName && !merged.some((v) => normalizePersianText(v.name) === normalizePersianText(vName))) {
        merged.push({
          id: `vendor-auto-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: vName,
          phone: inv.vendorPhone || '',
          createdAt: inv.date || getCurrentJalaliDate()
        });
      }
    });

    merged.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    setLocalCache('vendors', merged);
    return merged;
  } catch {
    return cached;
  }
}

export async function saveVendor(vendor: Partial<Vendor>): Promise<Vendor> {
  const id = vendor.id || `vendor-${Date.now()}`;
  unmarkDeleted('vendors', id);
  const vendorObj: Vendor = {
    id,
    name: (vendor.name || 'فروشنده جدید').trim(),
    phone: (vendor.phone || '').trim(),
    category: (vendor.category || '').trim(),
    notes: (vendor.notes || '').trim(),
    createdAt: vendor.createdAt || getCurrentJalaliDate()
  };

  const list = getLocalCache<Vendor[]>('vendors', DEFAULT_VENDORS);
  const idx = list.findIndex(
    (v) => v.id === id || normalizePersianText(v.name) === normalizePersianText(vendorObj.name)
  );
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...vendorObj };
  } else {
    list.push(vendorObj);
  }
  setLocalCache('vendors', list);

  await safeFirestoreOp(async () => {
    await setDoc(doc(db, 'vendors', id), sanitizeForFirestore(vendorObj), { merge: true });
  });
  return vendorObj;
}

export async function deletePurchaseInvoice(id: string): Promise<void> {
  markAsDeleted('purchase_invoices', id);
  const list = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []).filter(i => i.id !== id);
  setLocalCache('purchase_invoices', list);
  syncToD1('purchase_invoices', { id }, 'delete');
  await safeFirestoreOp(async () => {
    await deleteDoc(doc(db, 'purchase_invoices', id));
  });
}

export async function togglePurchaseInvoicePaid(id: string, paid: boolean): Promise<void> {
  const list = getLocalCache<PurchaseInvoice[]>('purchase_invoices', []);
  const idx = list.findIndex(i => i.id === id);
  if (idx >= 0) {
    const inv = list[idx];
    const total = Number(inv.totalPaid || inv.totalAmount) || 0;
    inv.paid = paid;
    inv.totalPaidAmount = paid ? total : 0;
    inv.remainingBalance = paid ? 0 : total;
    inv.paymentDate = paid ? getCurrentJalaliDate() : '';
    setLocalCache('purchase_invoices', list);
  }

  safeFirestoreOp(async () => {
    const docRef = doc(db, 'purchase_invoices', id);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      const total = Number(data.totalPaid || data.totalAmount) || 0;
      await updateDoc(docRef, {
        paid,
        totalPaidAmount: paid ? total : 0,
        remainingBalance: paid ? 0 : total,
        paymentDate: paid ? getCurrentJalaliDate() : ''
      });
    }
  });
}
