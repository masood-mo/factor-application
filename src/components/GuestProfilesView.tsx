import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  BedDouble,
  CalendarDays,
  CircleUser,
  Edit3,
  FileText,
  Loader2,
  Phone,
  PlusCircle,
  Printer,
  Briefcase,
  Search,
  UtensilsCrossed,
  Wallet,
  X
} from 'lucide-react';
import { Category, Guest, Item, SalesInvoice } from '../types';
import { buildGuestSummary, GuestSummary } from '../utils/guestSummary';
import {
  formatPersianDate,
  formatPersianPrice,
  normalizePersianText,
  toEnglishDigits,
  toPersianDigits
} from '../utils/persianDate';
import { PersianDatePicker } from './PersianDatePicker';

interface GuestProfilesViewProps {
  guests: Guest[];
  salesInvoices: SalesInvoice[];
  categories: Category[];
  items: Item[];
  customerTitle: string;
  onSaveGuest: (guest: Partial<Guest>) => Promise<Guest>;
  onOpenInvoice: (inv: SalesInvoice) => void;
  onPrintInvoice: (inv: SalesInvoice) => void;
  onIssueInvoiceForGuest: (guest: Guest) => void;
}

type SortKey = 'recent' | 'total' | 'debt' | 'name';

const toman = (n: number) => `${formatPersianPrice(n)} تومان`;

const FIRST_ARRIVAL_HINT: Record<GuestSummary['firstArrivalSource'], string> = {
  profile: '',
  invoice: 'از روی اولین فاکتور',
  registered: 'از روی تاریخ ثبت در سیستم',
  '': ''
};

function StatCard({
  label,
  value,
  sub,
  tone = 'default',
  icon
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: 'default' | 'danger' | 'good';
  icon?: React.ReactNode;
}) {
  const toneClass =
    tone === 'danger'
      ? 'bg-rose-50 border-rose-200'
      : tone === 'good'
        ? 'bg-emerald-50 border-emerald-200'
        : 'bg-white border-amber-900/15';
  return (
    <div className={`rounded-2xl border p-3.5 shadow-xs flex flex-col gap-1 ${toneClass}`}>
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-base sm:text-lg font-black font-mono text-slate-900 break-words">{value}</div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

export function GuestProfilesView({
  guests,
  salesInvoices,
  categories,
  items,
  customerTitle,
  onSaveGuest,
  onOpenInvoice,
  onPrintInvoice,
  onIssueInvoiceForGuest
}: GuestProfilesViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('recent');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [draft, setDraft] = useState<Partial<Guest>>({});

  // One summary per guest (recomputed only when guests / invoices change)
  const summaries = useMemo(() => {
    const map = new Map<string, GuestSummary>();
    guests.forEach((g) => map.set(g.id, buildGuestSummary(g, salesInvoices, categories, items)));
    return map;
  }, [guests, salesInvoices, categories, items]);

  const filteredGuests = useMemo(() => {
    const qNorm = normalizePersianText(query);
    const qDigits = toEnglishDigits(query).replace(/\D/g, '');
    const list = guests.filter((g) => {
      if (!qNorm && !qDigits) return true;
      const byName = !!qNorm && normalizePersianText(g.name || '').includes(qNorm);
      const byJob = !!qNorm && normalizePersianText(g.job || '').includes(qNorm);
      const byPhone = qDigits.length > 0 && toEnglishDigits(g.phone || '').replace(/\D/g, '').includes(qDigits);
      return byName || byJob || byPhone;
    });
    const sum = (g: Guest) => summaries.get(g.id);
    return [...list].sort((a, b) => {
      if (sortKey === 'name') return (a.name || '').localeCompare(b.name || '', 'fa');
      if (sortKey === 'total') return (sum(b)?.totalAmount || 0) - (sum(a)?.totalAmount || 0);
      if (sortKey === 'debt') return (sum(b)?.totalDebt || 0) - (sum(a)?.totalDebt || 0);
      return (sum(b)?.lastVisitDate || '').localeCompare(sum(a)?.lastVisitDate || '');
    });
  }, [guests, summaries, query, sortKey]);

  const selectedGuest = selectedId ? guests.find((g) => g.id === selectedId) || null : null;
  const selectedSummary = selectedGuest ? summaries.get(selectedGuest.id) || null : null;

  const overall = useMemo(() => {
    let total = 0;
    let debt = 0;
    summaries.forEach((s) => {
      total += s.totalAmount;
      debt += s.totalDebt;
    });
    return { total, debt };
  }, [summaries]);

  const openGuest = (g: Guest) => {
    setSelectedId(g.id);
    setIsEditing(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startEdit = (g: Guest, s: GuestSummary) => {
    setDraft({
      name: g.name,
      job: g.job || '',
      phone: g.phone || '',
      firstArrivalDate: g.firstArrivalDate || s.firstArrivalDate || ''
    });
    setIsEditing(true);
  };

  const saveEdit = async (g: Guest) => {
    if (!draft.name?.trim()) {
      alert(`نام ${customerTitle} را وارد کنید.`);
      return;
    }
    try {
      setIsSaving(true);
      await onSaveGuest({
        ...g,
        name: draft.name.trim(),
        job: (draft.job || '').trim(),
        phone: (draft.phone || '').trim(),
        firstArrivalDate: draft.firstArrivalDate || ''
      });
      setIsEditing(false);
    } catch (err) {
      console.error('Error saving guest profile:', err);
      alert('خطا در ذخیره اطلاعات.');
    } finally {
      setIsSaving(false);
    }
  };

  // ------------------------------------------------------------------ detail page
  if (selectedGuest && selectedSummary) {
    const g = selectedGuest;
    const s = selectedSummary;
    const invoiceById = new Map(salesInvoices.map((i) => [i.id, i] as const));

    return (
      <div className="max-w-5xl mx-auto py-6 px-4 sm:px-6 flex flex-col gap-5">
        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            setIsEditing(false);
          }}
          className="self-start flex items-center gap-1.5 text-xs font-bold text-amber-900 hover:text-amber-700 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت به فهرست {customerTitle}‌ها
        </button>

        {/* Fixed section */}
        <div className="bg-white rounded-3xl border border-amber-900/15 shadow-xs p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-amber-100 text-amber-900 flex items-center justify-center text-lg font-black">
                {(g.name || '؟').trim().charAt(0)}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-amber-950 truncate">{g.name}</h2>
                <p className="text-xs text-slate-500">پروفایل {customerTitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => startEdit(g, s)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  ویرایش
                </button>
              )}
              <button
                type="button"
                onClick={() => onIssueInvoiceForGuest(g)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
                فاکتور جدید
              </button>
            </div>
          </div>

          {isEditing ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">نام *</label>
                <input
                  type="text"
                  value={draft.name || ''}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">شماره همراه</label>
                <input
                  type="text"
                  value={draft.phone || ''}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-amber-700 outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">شغل</label>
                <input
                  type="text"
                  value={draft.job || ''}
                  onChange={(e) => setDraft({ ...draft, job: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تاریخ اولین ورود</label>
                <PersianDatePicker
                  value={draft.firstArrivalDate || ''}
                  onChange={(d) => setDraft({ ...draft, firstArrivalDate: d })}
                  placeholder="انتخاب تاریخ..."
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 inline ml-1" />
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => saveEdit(g)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-800 hover:bg-amber-900 text-white cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : 'ذخیره'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <CalendarDays className="w-4 h-4 text-amber-800 shrink-0" />
                <div>
                  <span className="text-[11px] text-slate-400 block">تاریخ اولین ورود</span>
                  <span className="font-bold">
                    {s.firstArrivalDate ? formatPersianDate(s.firstArrivalDate) : '—'}
                  </span>
                  {FIRST_ARRIVAL_HINT[s.firstArrivalSource] && (
                    <span className="text-[10px] text-slate-400 block">{FIRST_ARRIVAL_HINT[s.firstArrivalSource]}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Briefcase className="w-4 h-4 text-amber-800 shrink-0" />
                <div>
                  <span className="text-[11px] text-slate-400 block">شغل</span>
                  <span className="font-bold">{g.job || '—'}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="w-4 h-4 text-amber-800 shrink-0" />
                <div>
                  <span className="text-[11px] text-slate-400 block">شماره همراه</span>
                  <span className="font-bold font-mono" dir="ltr">
                    {g.phone || '—'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Key numbers */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="تعداد فاکتورها"
            value={s.finalCount}
            sub={s.proformaCount > 0 ? `+ ${s.proformaCount} پیش‌فاکتور` : undefined}
            icon={<FileText className="w-4 h-4 text-amber-800" />}
          />
          <StatCard
            label="مجموع فاکتورها"
            value={toman(s.totalAmount)}
            sub={`پرداخت‌شده: ${toman(s.totalPaid)}`}
            icon={<Banknote className="w-4 h-4 text-amber-800" />}
          />
          <StatCard
            label="مانده بدهی"
            value={s.totalDebt > 0 ? toman(s.totalDebt) : 'بدون بدهی'}
            tone={s.totalDebt > 0 ? 'danger' : 'good'}
          />
          <StatCard
            label="موجودی کیف پول"
            value={toman(g.walletBalance || 0)}
            icon={<Wallet className="w-4 h-4 text-amber-800" />}
          />
        </div>

        {/* Stays & food */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="تعداد اقامت"
            value={s.stays.visits}
            sub="فاکتورهایی که اقامت داشته‌اند"
            icon={<BedDouble className="w-4 h-4 text-amber-800" />}
          />
          <StatCard label="مجموع شب‌ها" value={s.stays.nights} sub="بر اساس واحد «شب» در اقلام" />
          <StatCard
            label="خوراک و پذیرایی"
            value={toman(s.food.amount)}
            icon={<UtensilsCrossed className="w-4 h-4 text-amber-800" />}
          />
          <StatCard label="تعداد وعده / پرس" value={s.food.servings} sub={`در ${s.food.visits} فاکتور`} />
        </div>

        {/* Category breakdown */}
        {s.categories.length > 0 && (
          <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-sm font-black text-amber-950">
              خلاصه به تفکیک دسته‌بندی خدمات و کالا
            </div>
            <div className="divide-y divide-slate-100">
              {s.categories.map((c) => (
                <div key={c.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-xs">
                  <span className="font-bold text-slate-900">{c.name}</span>
                  <span className="text-slate-500">
                    {c.invoiceCount} فاکتور • {formatPersianPrice(c.quantity)} {c.unitLabel}
                  </span>
                  <span className="font-mono font-black text-slate-900">{toman(c.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* By year */}
        {s.byYear.length > 1 && (
          <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-sm font-black text-amber-950">خلاصه به تفکیک سال</div>
            <div className="divide-y divide-slate-100">
              {s.byYear.map((y) => (
                <div key={y.year} className="flex items-center justify-between px-4 py-3 text-xs">
                  <span className="font-bold text-slate-900">{toPersianDigits(y.year)}</span>
                  <span className="text-slate-500">{y.count} فاکتور</span>
                  <span className="font-mono font-black text-slate-900">{toman(y.total)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Invoices */}
        <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-black text-amber-950">فاکتورهای {g.name}</span>
            <span className="text-[11px] text-slate-400">برای ورود به فاکتور، روی آن بزنید</span>
          </div>
          {s.invoices.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">هنوز فاکتوری برای این {customerTitle} ثبت نشده است.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {s.invoices.map((row) => {
                const inv = invoiceById.get(row.id);
                return (
                  <div
                    key={row.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => inv && onOpenInvoice(inv)}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && inv) onOpenInvoice(inv);
                    }}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 text-xs hover:bg-amber-50/60 cursor-pointer transition-colors"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-bold text-slate-900">
                        {row.date ? formatPersianDate(row.date) : '—'}
                        <span className="text-slate-400 font-mono mr-2">#{row.serialNumber}</span>
                      </span>
                      {row.itemsLabel && <span className="text-[11px] text-slate-500 truncate max-w-[18rem]">{row.itemsLabel}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.isProforma
                            ? 'bg-slate-200 text-slate-700'
                            : row.settled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {row.isProforma ? 'پیش‌فاکتور' : row.settled ? 'تسویه شده' : `مانده ${formatPersianPrice(row.remaining)}`}
                      </span>
                      <span className="font-mono font-black text-slate-900">{toman(row.total)}</span>
                      {inv && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPrintInvoice(inv);
                          }}
                          className="p-1.5 text-slate-400 hover:text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer"
                          title="چاپ / ارسال"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------ directory
  return (
    <div className="max-w-5xl mx-auto py-6 px-4 sm:px-6 flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-black text-amber-950 flex items-center gap-2">
          <CircleUser className="w-6 h-6 text-amber-800" />
          پروفایل {customerTitle}‌ها
        </h2>
        <p className="text-xs text-amber-900/70 mt-1">
          خلاصه‌ی وضعیت هر {customerTitle}: فاکتورها، مبلغ‌ها، اقامت و خوراک
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <StatCard label={`تعداد ${customerTitle}‌ها`} value={guests.length} />
        <StatCard label="مجموع فاکتورها" value={toman(overall.total)} />
        <StatCard
          label="مجموع بدهی‌ها"
          value={overall.debt > 0 ? toman(overall.debt) : 'بدون بدهی'}
          tone={overall.debt > 0 ? 'danger' : 'good'}
        />
      </div>

      <div className="bg-white rounded-2xl p-3 border border-amber-900/15 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="جستجوی نام، شغل یا شماره همراه..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden bg-slate-50/50"
          />
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
        </div>
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          className="p-2 border border-slate-300 rounded-xl text-xs bg-white font-semibold focus:ring-2 focus:ring-amber-700 outline-hidden"
        >
          <option value="recent">جدیدترین مراجعه</option>
          <option value="total">بیشترین مبلغ فاکتور</option>
          <option value="debt">بیشترین بدهی</option>
          <option value="name">بر اساس نام</option>
        </select>
      </div>

      {filteredGuests.length === 0 ? (
        <p className="py-12 text-center text-xs text-slate-400">{customerTitle}ای پیدا نشد.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredGuests.map((g) => {
            const s = summaries.get(g.id);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => openGuest(g)}
                className="text-right bg-white rounded-2xl border border-amber-900/15 shadow-xs p-4 flex flex-col gap-2 hover:border-amber-400 hover:bg-amber-50/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 shrink-0 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-black">
                      {(g.name || '؟').trim().charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900 truncate">{g.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{g.job || '—'}</p>
                    </div>
                  </div>
                  {s && s.totalDebt > 0 && (
                    <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                      بدهکار
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  <span>{s?.finalCount || 0} فاکتور</span>
                  <span className="font-mono font-bold text-slate-800">{toman(s?.totalAmount || 0)}</span>
                  <span className="text-slate-400">
                    {s?.lastVisitDate ? `آخرین مراجعه: ${formatPersianDate(s.lastVisitDate)}` : 'بدون فاکتور'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
