import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Filter,
  HeartHandshake,
  MessageSquare,
  Phone,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Square,
  Tag,
  UserPlus,
  Users
} from 'lucide-react';
import { Guest, LodgeSettings, SalesInvoice } from '../types';
import {
  buildGuestStayReport,
  collectKnownBehaviorTags,
  collectKnownReferralSources,
  collectKnownRooms,
  daysSinceJalaliDate
} from '../utils/crmHelpers';
import { buildGuestSummary } from '../utils/guestSummary';
import { formatPersianDate, formatPersianPrice, normalizePersianText, toEnglishDigits } from '../utils/persianDate';
import { HelpButton } from './HelpButton';
import { HelpSectionId } from '../constants/helpContent';

interface CustomerClubViewProps {
  guests: Guest[];
  salesInvoices: SalesInvoice[];
  settings: LodgeSettings;
  onOpenGuestProfile?: (guest: Guest) => void;
  onOpenHelp?: (section: HelpSectionId) => void;
}

const MESSAGE_PRESETS = [
  {
    id: 'thanks',
    label: 'تشکر پس از اقامت',
    text: '{نام} عزیز،\nاز میزبانی شما در {اقامتگاه} بسیار خرسندیم و امیدواریم خاطرات خوشی از اقامت خود داشته باشید.\nمنتظر دیدار دوباره شما هستیم.'
  },
  {
    id: 'greeting',
    label: 'تبریک مناسبت / عید',
    text: '{نام} گرامی،\nفرا رسیدن این ایام فرخنده را از طرف خانواده {اقامتگاه} صمیمانه تبریک می‌گوییم و برای شما روزهایی سرشار از آرامش آرزو می‌کنیم.'
  },
  {
    id: 'season',
    label: 'پیشنهاد فصل جدید',
    text: '{نام} عزیز،\nهوای دل‌پذیر و فصل جدید در {اقامتگاه} منتظر شماست. اگر قصد سفر دارید خوشحال می‌شویم دوباره میزبان شما باشیم.'
  },
  {
    id: 'referral',
    label: 'دعوت و معرفی دوستان',
    text: '{نام} گرامی،\nسپاس از همراهی شما با {اقامتگاه}. خوشحال می‌شویم تجربه اقامت خود را با دوستانتان به اشتراک بگذارید.'
  },
  {
    id: 'debt',
    label: 'یادآوری تسویه',
    text: '{نام} عزیز،\nبا احترام، یادآوری می‌شود مانده حساب شما در {اقامتگاه} مبلغ {بدهی} تومان است. در صورت نیاز با ما در تماس باشید.'
  }
];

function cleanPhoneForWhatsApp(phone: string): string {
  const digits = toEnglishDigits(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('98')) return digits;
  if (digits.startsWith('0')) return `98${digits.slice(1)}`;
  return `98${digits}`;
}

export const CustomerClubView: React.FC<CustomerClubViewProps> = ({
  guests,
  salesInvoices,
  settings,
  onOpenGuestProfile,
  onOpenHelp
}) => {
  const customerTitle = settings.customerTitle || 'مهمان';
  const lodgeName = settings.lodgeName || 'اقامتگاه بوم‌گردی خانه برزک';

  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('ALL');
  const [referrerFilter, setReferrerFilter] = useState('ALL');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [inactiveDaysFilter, setInactiveDaysFilter] = useState<string>('ALL');
  const [minStaysFilter, setMinStaysFilter] = useState<string>('ALL');
  const [onlyWithPhone, setOnlyWithPhone] = useState<boolean>(false);
  const [onlyWithDebt, setOnlyWithDebt] = useState<boolean>(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [messageTemplate, setMessageTemplate] = useState<string>(MESSAGE_PRESETS[0].text);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const knownTags = useMemo(
    () => collectKnownBehaviorTags(settings, salesInvoices, guests),
    [settings, salesInvoices, guests]
  );

  const knownRooms = useMemo(
    () => collectKnownRooms(settings, salesInvoices),
    [settings, salesInvoices]
  );

  const knownReferralSources = useMemo(
    () => collectKnownReferralSources(settings, guests),
    [settings, guests]
  );

  const cityOptions = useMemo(() => {
    const set = new Set<string>();
    guests.forEach((g) => {
      if (g.city?.trim()) set.add(g.city.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fa'));
  }, [guests]);

  const stayReportRows = useMemo(
    () => buildGuestStayReport(guests, salesInvoices, '', ''),
    [guests, salesInvoices]
  );

  const stayByGuestId = useMemo(() => {
    const m = new Map(stayReportRows.map((r) => [r.guestId, r] as const));
    return m;
  }, [stayReportRows]);

  const enrichedGuests = useMemo(() => {
    return guests.map((g) => {
      const summary = buildGuestSummary(g, salesInvoices);
      const stay = stayByGuestId.get(g.id);
      const lastDate = stay?.lastStayDate || summary.lastVisitDate || '';
      const daysSince = lastDate ? daysSinceJalaliDate(lastDate) : null;
      const mergedTags = Array.from(
        new Set([...(g.tags || []), ...(stay?.behaviorTags || [])].filter(Boolean))
      );
      return {
        guest: g,
        summary,
        staysCount: stay?.staysCount || summary.finalCount,
        totalNights: stay?.totalNights || 0,
        rooms: stay?.allRooms || [],
        lastDate,
        daysSince,
        behaviorTags: mergedTags,
        internalNotes: stay?.internalNotesCombined || ''
      };
    });
  }, [guests, salesInvoices, stayByGuestId]);

  const referrerOptions = useMemo(() => {
    const fromGuests = guests
      .map((g) => g.referrer?.trim())
      .filter((r): r is string => Boolean(r));
    return Array.from(new Set([...knownReferralSources, ...fromGuests])).sort((a, b) =>
      a.localeCompare(b, 'fa')
    );
  }, [guests, knownReferralSources]);

  const filteredRows = useMemo(() => {
    const q = normalizePersianText(searchQuery);
    const qDigits = toEnglishDigits(searchQuery).replace(/\D/g, '');

    return enrichedGuests
      .filter((row) => {
        const g = row.guest;
        if (onlyWithPhone && !(g.phone && g.phone.trim())) return false;
        if (onlyWithDebt && row.summary.totalDebt <= 0) return false;
        if (cityFilter !== 'ALL' && normalizePersianText(g.city || '') !== normalizePersianText(cityFilter)) {
          return false;
        }
        if (
          referrerFilter !== 'ALL' &&
          normalizePersianText(g.referrer || '') !== normalizePersianText(referrerFilter)
        ) {
          return false;
        }
        if (
          tagFilter !== 'ALL' &&
          !row.behaviorTags.some((t) => normalizePersianText(t) === normalizePersianText(tagFilter))
        ) {
          return false;
        }
        if (
          roomFilter !== 'ALL' &&
          !row.rooms.some((r) => normalizePersianText(r) === normalizePersianText(roomFilter))
        ) {
          return false;
        }
        if (inactiveDaysFilter !== 'ALL') {
          const minDays = Number(inactiveDaysFilter);
          if (row.daysSince === null || row.daysSince < minDays) return false;
        }
        if (minStaysFilter !== 'ALL') {
          const minS = Number(minStaysFilter);
          if (row.staysCount < minS) return false;
        }

        if (!q && !qDigits) return true;
        const phoneMatch =
          qDigits.length > 0 && toEnglishDigits(g.phone || '').replace(/\D/g, '').includes(qDigits);
        const textMatch =
          normalizePersianText(g.name || '').includes(q) ||
          normalizePersianText(g.city || '').includes(q) ||
          normalizePersianText(g.job || '').includes(q) ||
          normalizePersianText(g.referrer || '').includes(q) ||
          normalizePersianText(g.description || '').includes(q) ||
          normalizePersianText(row.internalNotes).includes(q) ||
          row.behaviorTags.some((t) => normalizePersianText(t).includes(q)) ||
          row.rooms.some((r) => normalizePersianText(r).includes(q));
        return phoneMatch || textMatch;
      })
      .sort((a, b) => (b.lastDate || '').localeCompare(a.lastDate || '') || a.guest.name.localeCompare(b.guest.name, 'fa'));
  }, [
    enrichedGuests,
    searchQuery,
    onlyWithPhone,
    onlyWithDebt,
    cityFilter,
    referrerFilter,
    tagFilter,
    roomFilter,
    inactiveDaysFilter,
    minStaysFilter
  ]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => selectedIds.includes(r.guest.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredRows.map((r) => r.guest.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      filteredRows.forEach((r) => next.add(r.guest.id));
      setSelectedIds(Array.from(next));
    }
  };

  const buildPersonalizedMessage = (row: (typeof enrichedGuests)[number]) => {
    const roomsText = row.rooms.length > 0 ? row.rooms.join('، ') : 'اتاق‌های اقامتگاه';
    return messageTemplate
      .replace(/{نام}/g, row.guest.name || customerTitle)
      .replace(/{اقامتگاه}/g, lodgeName)
      .replace(/{اتاق}/g, roomsText)
      .replace(/{معرف}/g, row.guest.referrer || 'همراهان گرامی')
      .replace(/{بدهی}/g, formatPersianPrice(row.summary.totalDebt));
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const selectedRowsForBulk = useMemo(() => {
    if (selectedIds.length > 0) {
      return filteredRows.filter((r) => selectedIds.includes(r.guest.id));
    }
    return filteredRows;
  }, [filteredRows, selectedIds]);

  const bulkPhonesText = selectedRowsForBulk
    .map((r) => toEnglishDigits(r.guest.phone || '').replace(/\s+/g, ''))
    .filter(Boolean)
    .join('\n');

  const clearFilters = () => {
    setSearchQuery('');
    setTagFilter('ALL');
    setReferrerFilter('ALL');
    setRoomFilter('ALL');
    setCityFilter('ALL');
    setInactiveDaysFilter('ALL');
    setMinStaysFilter('ALL');
    setOnlyWithPhone(false);
    setOnlyWithDebt(false);
  };

  const withPhoneCount = guests.filter((g) => g.phone && g.phone.trim()).length;

  return (
    <div className="max-w-7xl mx-auto py-5 px-3 sm:px-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg sm:text-xl font-black text-amber-950 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-amber-800" />
            باشگاه مشتریان و پیام‌رسانی
          </h2>
          <HelpButton section="customer_club" onOpenHelp={onOpenHelp} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy(bulkPhonesText, 'phones')}
            disabled={!bulkPhonesText}
            className="flex items-center gap-1.5 bg-white hover:bg-amber-50 text-slate-800 border border-slate-300 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {copiedKey === 'phones' ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-amber-800" />
            )}
            <span>{copiedKey === 'phones' ? 'شماره‌ها کپی شد' : `کپی شماره‌ها (${selectedRowsForBulk.filter((r) => r.guest.phone).length})`}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-amber-900/15 p-3.5">
          <span className="text-[11px] font-bold text-slate-500">کل {customerTitle}‌ها</span>
          <p className="text-lg font-black font-mono text-slate-900 mt-0.5">{guests.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-900/15 p-3.5">
          <span className="text-[11px] font-bold text-slate-500">دارای شماره تماس</span>
          <p className="text-lg font-black font-mono text-emerald-700 mt-0.5">{withPhoneCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-900/15 p-3.5">
          <span className="text-[11px] font-bold text-slate-500">مطابق فیلتر</span>
          <p className="text-lg font-black font-mono text-amber-900 mt-0.5">{filteredRows.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-amber-900/15 p-3.5">
          <span className="text-[11px] font-bold text-slate-500">انتخاب‌شده</span>
          <p className="text-lg font-black font-mono text-slate-900 mt-0.5">{selectedIds.length}</p>
        </div>
      </div>

      {/* Message Composer */}
      <div className="bg-white rounded-3xl border border-amber-900/15 p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-amber-950 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-amber-800" />
            متن پیام برای ارسال به {customerTitle}‌ها
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {MESSAGE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setMessageTemplate(preset.text)}
                className="text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={messageTemplate}
          onChange={(e) => setMessageTemplate(e.target.value)}
          rows={3}
          className="w-full p-3 border border-slate-300 rounded-2xl text-xs leading-relaxed focus:ring-2 focus:ring-amber-700 outline-hidden bg-slate-50/40"
          placeholder="متن پیام..."
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            متغیرها: <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-700">{'{نام}'}</code>{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-700">{'{اقامتگاه}'}</code>{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-700">{'{اتاق}'}</code>{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-700">{'{معرف}'}</code>{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-700">{'{بدهی}'}</code>
          </span>
          <button
            type="button"
            onClick={() => handleCopy(messageTemplate, 'template')}
            className="inline-flex items-center gap-1 text-amber-800 hover:text-amber-950 font-bold cursor-pointer"
          >
            {copiedKey === 'template' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedKey === 'template' ? 'متن کپی شد' : 'کپی متن پیام'}</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-3xl border border-amber-900/15 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-amber-800" />
            فیلتر مخاطبان
          </h3>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:text-rose-800 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>پاک کردن فیلترها</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="نام، شماره، یادداشت، تگ..."
              className="w-full pr-8 pl-3 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2" />
          </div>

          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white outline-hidden"
          >
            <option value="ALL">همه تگ‌های رفتاری</option>
            {knownTags.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white outline-hidden"
          >
            <option value="ALL">همه اتاق‌ها</option>
            {knownRooms.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          <select
            value={referrerFilter}
            onChange={(e) => setReferrerFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white outline-hidden"
          >
            <option value="ALL">همه معرف‌ها</option>
            {referrerOptions.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white outline-hidden"
          >
            <option value="ALL">همه شهرها</option>
            {cityOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={inactiveDaysFilter}
            onChange={(e) => setInactiveDaysFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white outline-hidden"
          >
            <option value="ALL">فاصله از آخرین اقامت (همه)</option>
            <option value="30">بیش از ۱ ماه (۳۰ روز)</option>
            <option value="90">بیش از ۳ ماه (۹۰ روز)</option>
            <option value="180">بیش از ۶ ماه (۱۸۰ روز)</option>
            <option value="365">بیش از ۱ سال (۳۶۵ روز)</option>
          </select>

          <select
            value={minStaysFilter}
            onChange={(e) => setMinStaysFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-semibold bg-white outline-hidden"
          >
            <option value="ALL">تعداد اقامت (همه)</option>
            <option value="1">حداقل ۱ اقامت</option>
            <option value="2">۲ بار یا بیشتر (مشتری وفادار)</option>
            <option value="3">۳ بار یا بیشتر</option>
            <option value="5">۵ بار یا بیشتر (VIP)</option>
          </select>

          <div className="flex items-center gap-3 px-1">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithPhone}
                onChange={(e) => setOnlyWithPhone(e.target.checked)}
                className="accent-amber-800"
              />
              <span>دارای شماره</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithDebt}
                onChange={(e) => setOnlyWithDebt(e.target.checked)}
                className="accent-rose-700"
              />
              <span>دارای بدهی</span>
            </label>
          </div>
        </div>
      </div>

      {/* Recipients Table */}
      <div className="bg-white rounded-3xl border border-amber-900/15 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={toggleSelectAllFiltered}
            className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-amber-900 cursor-pointer"
          >
            {allFilteredSelected ? (
              <CheckSquare className="w-4 h-4 text-amber-800" />
            ) : (
              <Square className="w-4 h-4 text-slate-400" />
            )}
            <span>انتخاب همه ({filteredRows.length})</span>
          </button>
          <span className="text-[11px] font-bold text-slate-500">
            برای ارسال مستقیم روی آیکون واتساپ، تلگرام یا پیامک کنار هر {customerTitle} بزنید
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2.5 w-10 text-center">#</th>
                <th className="px-3 py-2.5">نام {customerTitle}</th>
                <th className="px-3 py-2.5">شماره همراه</th>
                <th className="px-3 py-2.5">آخرین اقامت</th>
                <th className="px-3 py-2.5">اتاق‌ها و تگ‌ها</th>
                <th className="px-3 py-2.5">معرف</th>
                <th className="px-3 py-2.5 text-center">ارسال پیام</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    هیچ {customerTitle}‌ای با فیلترهای انتخابی یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const g = row.guest;
                  const checked = selectedIds.includes(g.id);
                  const msg = encodeURIComponent(buildPersonalizedMessage(row));
                  const waPhone = cleanPhoneForWhatsApp(g.phone || '');
                  const smsPhone = toEnglishDigits(g.phone || '').replace(/\s+/g, '');

                  return (
                    <tr
                      key={g.id}
                      className={`transition-colors ${checked ? 'bg-amber-50/70' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelect(g.id)}
                          className="cursor-pointer text-slate-500 hover:text-amber-800"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-amber-800" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenGuestProfile && onOpenGuestProfile(g)}
                          className="text-right font-bold text-slate-900 hover:text-amber-800 cursor-pointer block"
                        >
                          {g.name}
                        </button>
                        <div className="text-[10px] text-slate-500">
                          {[g.city, row.staysCount > 0 ? `${row.staysCount} اقامت` : null]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-700" dir="ltr">
                        {g.phone || '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        {row.lastDate ? (
                          <div>
                            <span className="font-bold text-slate-800">{formatPersianDate(row.lastDate)}</span>
                            {row.daysSince !== null && (
                              <span className="block text-[10px] text-slate-400">
                                {row.daysSince === 0 ? 'امروز' : `${row.daysSince} روز پیش`}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {row.rooms.map((r) => (
                            <span
                              key={r}
                              className="text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 px-1.5 py-0.5 rounded-md"
                            >
                              {r}
                            </span>
                          ))}
                          {row.behaviorTags.map((t) => (
                            <span
                              key={t}
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-1.5 py-0.5 rounded-full"
                            >
                              <Tag className="w-2.5 h-2.5" />
                              {t}
                            </span>
                          ))}
                          {row.rooms.length === 0 && row.behaviorTags.length === 0 && (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {g.referrer ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                            {g.referrerType === 'GUEST' ? (
                              <Users className="w-3 h-3 text-amber-700" />
                            ) : (
                              <UserPlus className="w-3 h-3 text-emerald-700" />
                            )}
                            {g.referrer}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <a
                            href={
                              waPhone
                                ? `https://wa.me/${waPhone}?text=${msg}`
                                : `https://api.whatsapp.com/send?text=${msg}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                            title="ارسال در واتساپ"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={`https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${msg}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-colors"
                            title="ارسال در تلگرام"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </a>
                          {smsPhone ? (
                            <a
                              href={`sms:${smsPhone}?body=${msg}`}
                              className="p-1.5 rounded-lg text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
                              title="ارسال پیامک (SMS)"
                            >
                              <Smartphone className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span
                              className="p-1.5 rounded-lg text-slate-300 bg-slate-50 border border-slate-100"
                              title="شماره همراه ثبت نشده"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
