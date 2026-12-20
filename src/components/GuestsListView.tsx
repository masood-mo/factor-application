import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Banknote,
  BedDouble,
  Briefcase,
  CalendarDays,
  Check,
  Edit2,
  ExternalLink,
  FileText,
  HeartHandshake,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  PlusCircle,
  Printer,
  RotateCcw,
  Search,
  Smartphone,
  Tag,
  Trash2,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wallet,
  X
} from 'lucide-react';
import { Category, Guest, Item, LodgeSettings, SalesInvoice, WalletTransaction } from '../types';
import { buildGuestSummary, GuestSummary } from '../utils/guestSummary';
import { collectKnownReferralSources } from '../utils/crmHelpers';
import { getInvoiceUrl, openInvoiceInNewTab } from '../utils/invoiceUrl';
import {
  formatPersianDate,
  formatPersianPrice,
  getCurrentJalaliDate,
  normalizePersianText,
  toEnglishDigits,
  toPersianDigits
} from '../utils/persianDate';
import { PersianDatePicker } from './PersianDatePicker';
import { HelpButton } from './HelpButton';
import { HelpSectionId } from '../constants/helpContent';

interface GuestsListViewProps {
  guests: Guest[];
  salesInvoices: SalesInvoice[];
  walletTransactions: WalletTransaction[];
  categories: Category[];
  items: Item[];
  settings?: LodgeSettings;
  customerTitle: string;
  initialSelectedGuestId?: string | null;
  onSaveGuest: (guest: Partial<Guest>) => Promise<Guest>;
  onDeleteGuest: (id: string) => Promise<void>;
  onRecordWalletTransaction: (tx: Partial<WalletTransaction>) => Promise<WalletTransaction>;
  onIssueInvoiceForGuest: (guest: Guest) => void;
  onOpenInvoice?: (invoice: SalesInvoice) => void;
  onPrintInvoice?: (invoice: SalesInvoice) => void;
  onAddReferralSource?: (source: string) => void;
  onOpenCustomerClub?: () => void;
  onOpenHelp?: (section: HelpSectionId) => void;
}

type SortKey = 'date' | 'name' | 'total' | 'debt';
type SortDir = 'desc' | 'asc';

const toman = (n: number) => `${formatPersianPrice(n)} تومان`;

const FIRST_ARRIVAL_HINT: Record<GuestSummary['firstArrivalSource'], string> = {
  profile: '',
  invoice: 'از روی اولین فاکتور',
  registered: 'از روی تاریخ ثبت در سیستم',
  '': ''
};

const WALLET_TYPE_LABEL: Record<WalletTransaction['type'], string> = {
  DEPOSIT: 'واریز / شارژ',
  WITHDRAWAL: 'برداشت',
  REFUND: 'عودت وجه'
};

const WALLET_METHOD_LABEL: Record<WalletTransaction['method'], string> = {
  CASH: 'نقدی',
  POS: 'کارتخوان',
  CHEQUE: 'چک صیادی',
  CARD_TO_CARD: 'کارت‌به‌کارت'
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
    <div className={`rounded-2xl border p-3 shadow-xs flex flex-col gap-0.5 ${toneClass}`}>
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-sm sm:text-base font-black font-mono text-slate-900 break-words tabular-nums">
        {value}
      </div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}

export function GuestsListView({
  guests,
  salesInvoices,
  walletTransactions,
  categories,
  items,
  settings,
  customerTitle,
  initialSelectedGuestId,
  onSaveGuest,
  onDeleteGuest,
  onRecordWalletTransaction,
  onIssueInvoiceForGuest,
  onOpenInvoice,
  onPrintInvoice,
  onAddReferralSource,
  onOpenCustomerClub,
  onOpenHelp
}: GuestsListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [referrerFilter, setReferrerFilter] = useState('');
  const [showJobDropdown, setShowJobDropdown] = useState(false);
  const [showCityDropdown, setShowCityDropdown] = useState(false);

  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(initialSelectedGuestId || null);
  const [selectedGuestForWallet, setSelectedGuestForWallet] = useState<Guest | null>(null);
  const [isEditingGuestModalOpen, setIsEditingGuestModalOpen] = useState(false);
  const [editingGuestData, setEditingGuestData] = useState<Partial<Guest>>({});
  const [newSourceInput, setNewSourceInput] = useState('');
  const [isSavingGuest, setIsSavingGuest] = useState(false);

  useEffect(() => {
    if (initialSelectedGuestId) {
      setSelectedGuestId(initialSelectedGuestId);
    }
  }, [initialSelectedGuestId]);

  const knownReferralSources = useMemo(
    () => collectKnownReferralSources(settings || ({} as LodgeSettings), guests),
    [settings, guests]
  );

  // Map invoice behavior tags & rooms per guest so they show in directory & profile
  const guestInvoicesMeta = useMemo(() => {
    const map = new Map<string, { tags: string[]; rooms: string[] }>();
    for (const inv of salesInvoices) {
      if (!inv.guestId) continue;
      let entry = map.get(inv.guestId);
      if (!entry) {
        entry = { tags: [], rooms: [] };
        map.set(inv.guestId, entry);
      }
      if (Array.isArray(inv.guestBehaviorTags)) {
        for (const t of inv.guestBehaviorTags) {
          if (t && !entry.tags.includes(t)) entry.tags.push(t);
        }
      }
      if (Array.isArray(inv.stayRooms)) {
        for (const r of inv.stayRooms) {
          if (r && !entry.rooms.includes(r)) entry.rooms.push(r);
        }
      }
    }
    return map;
  }, [salesInvoices]);

  // Wallet form state
  const [walletAmount, setWalletAmount] = useState<string>('');
  const [walletType, setWalletType] = useState<'DEPOSIT' | 'WITHDRAWAL' | 'REFUND'>('DEPOSIT');
  const [walletMethod, setWalletMethod] = useState<'CASH' | 'POS' | 'CHEQUE' | 'CARD_TO_CARD'>('POS');
  const [walletRef, setWalletRef] = useState<string>('');
  const [walletChequeNum, setWalletChequeNum] = useState<string>('');
  const [walletDesc, setWalletDesc] = useState<string>('');

  // Keep selected profile synced with latest guests data
  const selectedGuest = useMemo(
    () => (selectedGuestId ? guests.find((g) => g.id === selectedGuestId) || null : null),
    [guests, selectedGuestId]
  );

  // One summary per guest (recomputed only when guests / invoices / catalog change)
  const summaries = useMemo(() => {
    const map = new Map<string, GuestSummary>();
    guests.forEach((g) => map.set(g.id, buildGuestSummary(g, salesInvoices, categories, items)));
    return map;
  }, [guests, salesInvoices, categories, items]);

  const selectedSummary = selectedGuest ? summaries.get(selectedGuest.id) || null : null;

  // Overall stats
  const overall = useMemo(() => {
    let total = 0;
    let debt = 0;
    summaries.forEach((s) => {
      total += s.totalAmount;
      debt += s.totalDebt;
    });
    const wallet = guests.reduce((sum, g) => sum + (Number(g.walletBalance) || 0), 0);
    return { total, debt, wallet };
  }, [summaries, guests]);

  // Collect unique jobs and cities with counts for quick searchable filtering
  const uniqueJobs = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    guests.forEach((g) => {
      const raw = (g.job || '').trim();
      if (!raw) return;
      const key = normalizePersianText(raw);
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { label: raw, count: 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fa'));
  }, [guests]);

  const uniqueCities = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    guests.forEach((g) => {
      const raw = (g.city || '').trim();
      if (!raw) return;
      const key = normalizePersianText(raw);
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { label: raw, count: 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fa'));
  }, [guests]);

  const filteredJobOptions = useMemo(() => {
    const q = normalizePersianText(jobFilter);
    if (!q) return uniqueJobs;
    return uniqueJobs.filter((item) => normalizePersianText(item.label).includes(q));
  }, [uniqueJobs, jobFilter]);

  const filteredCityOptions = useMemo(() => {
    const q = normalizePersianText(cityFilter);
    if (!q) return uniqueCities;
    return uniqueCities.filter((item) => normalizePersianText(item.label).includes(q));
  }, [uniqueCities, cityFilter]);

  const hasActiveFilters = Boolean(searchQuery.trim() || jobFilter.trim() || cityFilter.trim() || referrerFilter.trim());

  const handleSortClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3 h-3 text-amber-300 shrink-0" />
    ) : (
      <ArrowUp className="w-3 h-3 text-amber-300 shrink-0" />
    );
  };

  const filteredGuests = useMemo(() => {
    const qNorm = normalizePersianText(searchQuery);
    const qDigits = toEnglishDigits(searchQuery).replace(/\D/g, '');
    const jobNorm = normalizePersianText(jobFilter);
    const cityNorm = normalizePersianText(cityFilter);

    const list = guests.filter((g) => {
      if (jobNorm && !normalizePersianText(g.job || '').includes(jobNorm)) return false;
      if (cityNorm && !normalizePersianText(g.city || '').includes(cityNorm)) return false;
      if (referrerFilter && normalizePersianText(g.referrer || '') !== normalizePersianText(referrerFilter)) return false;
      if (!qNorm && !qDigits) return true;

      const meta = guestInvoicesMeta.get(g.id);
      const matchName = qNorm ? normalizePersianText(g.name || '').includes(qNorm) : false;
      const matchPhone =
        qDigits.length > 0 && g.phone
          ? toEnglishDigits(g.phone).replace(/\D/g, '').includes(qDigits)
          : false;
      const matchJob = qNorm && g.job ? normalizePersianText(g.job).includes(qNorm) : false;
      const matchCity = qNorm && g.city ? normalizePersianText(g.city).includes(qNorm) : false;
      const matchDesc = qNorm && g.description ? normalizePersianText(g.description).includes(qNorm) : false;
      const matchReferrer = qNorm && g.referrer ? normalizePersianText(g.referrer).includes(qNorm) : false;
      const matchTags =
        qNorm && Array.isArray(g.tags)
          ? g.tags.some((t) => normalizePersianText(t).includes(qNorm))
          : false;
      const matchInvTags =
        qNorm && meta
          ? meta.tags.some((t) => normalizePersianText(t).includes(qNorm)) ||
            meta.rooms.some((r) => normalizePersianText(r).includes(qNorm))
          : false;

      return matchName || matchPhone || matchJob || matchCity || matchDesc || matchReferrer || matchTags || matchInvTags;
    });

    const factor = sortDir === 'asc' ? 1 : -1;

    return [...list].sort((a, b) => {
      const sa = summaries.get(a.id);
      const sb = summaries.get(b.id);
      if (sortKey === 'name') {
        return (a.name || '').localeCompare(b.name || '', 'fa') * factor;
      }
      if (sortKey === 'total') {
        return ((sa?.totalAmount || 0) - (sb?.totalAmount || 0)) * factor;
      }
      if (sortKey === 'debt') {
        return ((sa?.totalDebt || 0) - (sb?.totalDebt || 0)) * factor;
      }
      // date: latest invoice date (including proforma if no final invoice exists)
      const da = sa?.lastVisitDate || sa?.invoices[0]?.date || '';
      const db = sb?.lastVisitDate || sb?.invoices[0]?.date || '';
      if (!da && !db) return (a.name || '').localeCompare(b.name || '', 'fa');
      if (!da) return 1; // guests without invoices always stay at bottom
      if (!db) return -1;
      const cmp = da.localeCompare(db) * factor;
      return cmp !== 0 ? cmp : (a.name || '').localeCompare(b.name || '', 'fa');
    });
  }, [guests, summaries, guestInvoicesMeta, searchQuery, jobFilter, cityFilter, referrerFilter, sortKey, sortDir]);

  const handleClearFilters = () => {
    setSearchQuery('');
    setJobFilter('');
    setCityFilter('');
    setReferrerFilter('');
  };

  const openGuestProfile = (guest: Guest) => {
    setSelectedGuestId(guest.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenNewGuestModal = () => {
    setNewSourceInput('');
    setEditingGuestData({
      name: '',
      phone: '',
      job: '',
      firstArrivalDate: '',
      city: '',
      description: '',
      referrer: '',
      referrerType: 'SOURCE',
      referrerGuestId: '',
      walletBalance: 0,
      tags: [],
      createdAt: getCurrentJalaliDate()
    });
    setIsEditingGuestModalOpen(true);
  };

  const handleOpenEditGuestModal = (guest: Guest) => {
    setNewSourceInput('');
    setEditingGuestData({
      ...guest,
      referrerType: guest.referrerType || (guest.referrerGuestId ? 'GUEST' : 'SOURCE')
    });
    setIsEditingGuestModalOpen(true);
  };

  const handleDeleteGuestClick = async (guest: Guest) => {
    if (confirm(`آیا از حذف ${customerTitle} «${guest.name}» اطمینان دارید؟`)) {
      await onDeleteGuest(guest.id);
      if (selectedGuestId === guest.id) {
        setSelectedGuestId(null);
      }
    }
  };

  const handleSaveGuestForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGuestData.name?.trim()) return;
    try {
      setIsSavingGuest(true);
      const finalReferrer = (editingGuestData.referrer || '').trim();
      const finalReferrerType = finalReferrer ? (editingGuestData.referrerType || 'SOURCE') : undefined;
      if (finalReferrer && finalReferrerType === 'SOURCE' && onAddReferralSource) {
        const exists = knownReferralSources.some(
          (src) => normalizePersianText(src) === normalizePersianText(finalReferrer)
        );
        if (!exists) onAddReferralSource(finalReferrer);
      }
      await onSaveGuest({
        ...editingGuestData,
        name: editingGuestData.name.trim(),
        phone: (editingGuestData.phone || '').trim(),
        job: (editingGuestData.job || '').trim(),
        city: (editingGuestData.city || '').trim(),
        description: (editingGuestData.description || '').trim(),
        referrer: finalReferrer,
        referrerType: finalReferrerType,
        referrerGuestId: finalReferrerType === 'GUEST' ? (editingGuestData.referrerGuestId || '') : ''
      });
      setIsEditingGuestModalOpen(false);
    } finally {
      setIsSavingGuest(false);
    }
  };

  const handleSaveWalletTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuestForWallet || !walletAmount) return;
    const amt = parseFloat(walletAmount.replace(/,/g, ''));
    if (isNaN(amt) || amt <= 0) return;

    await onRecordWalletTransaction({
      guestId: selectedGuestForWallet.id,
      guestName: selectedGuestForWallet.name,
      type: walletType,
      amount: amt,
      date: getCurrentJalaliDate(),
      method: walletMethod,
      referenceNumber: walletRef,
      chequeNumber: walletChequeNum,
      description: walletDesc || (walletType === 'DEPOSIT' ? 'شارژ / پیش‌پرداخت کیف پول' : 'برداشت از کیف پول')
    });

    setWalletAmount('');
    setWalletRef('');
    setWalletChequeNum('');
    setWalletDesc('');
    setSelectedGuestForWallet(null);
  };

  const getGuestWalletTxs = (guestId: string) =>
    walletTransactions
      .filter((tx) => tx.guestId === guestId)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const renderModals = () => (
    <>
      {/* Guest Wallet Management Modal */}
      {selectedGuestForWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl border border-amber-900/20 flex flex-col gap-4 text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">کیف پول {customerTitle}</h3>
                  <p className="text-xs text-slate-500">{selectedGuestForWallet.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGuestForWallet(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-center justify-between">
              <span className="text-xs text-emerald-800 font-semibold">موجودی فعلی:</span>
              <span className="text-lg font-black text-emerald-950 font-mono tabular-nums">
                {toman(selectedGuestForWallet.walletBalance || 0)}
              </span>
            </div>

            <form onSubmit={handleSaveWalletTx} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نوع عملیات:</label>
                  <select
                    value={walletType}
                    onChange={(e) => setWalletType(e.target.value as any)}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden font-bold"
                  >
                    <option value="DEPOSIT">واریز / شارژ</option>
                    <option value="WITHDRAWAL">برداشت / کسر</option>
                    <option value="REFUND">عودت وجه</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">مبلغ (تومان):</label>
                  <input
                    type="text"
                    required
                    placeholder="500,000"
                    value={walletAmount}
                    onChange={(e) => setWalletAmount(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500 outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شیوه پرداخت:</label>
                  <select
                    value={walletMethod}
                    onChange={(e) => setWalletMethod(e.target.value as any)}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
                  >
                    <option value="POS">کارتخوان / کارت‌به‌کارت</option>
                    <option value="CASH">نقدی</option>
                    <option value="CHEQUE">چک صیادی</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {walletMethod === 'CHEQUE' ? 'شماره چک صیادی:' : 'شماره پیگیری:'}
                  </label>
                  <input
                    type="text"
                    placeholder="اختیاری"
                    value={walletMethod === 'CHEQUE' ? walletChequeNum : walletRef}
                    onChange={(e) =>
                      walletMethod === 'CHEQUE' ? setWalletChequeNum(e.target.value) : setWalletRef(e.target.value)
                    }
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">توضیحات:</label>
                <input
                  type="text"
                  placeholder="مثال: پیش‌پرداخت رزرو"
                  value={walletDesc}
                  onChange={(e) => setWalletDesc(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelectedGuestForWallet(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>ثبت تراکنش</span>
                </button>
              </div>
            </form>

            {(() => {
              const txs = getGuestWalletTxs(selectedGuestForWallet.id);
              if (txs.length === 0) return null;
              return (
                <div className="border-t border-slate-100 pt-3 space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-700">تراکنش‌های قبلی</h4>
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                    {txs.map((tx) => (
                      <div key={tx.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800">{WALLET_TYPE_LABEL[tx.type]}</span>
                          <span className="text-slate-400 mr-2">{formatPersianDate(tx.date)}</span>
                          {tx.description && <p className="text-slate-500 truncate">{tx.description}</p>}
                        </div>
                        <span
                          className={`font-mono font-bold shrink-0 ${
                            tx.type === 'DEPOSIT' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {tx.type === 'DEPOSIT' ? '+' : '-'}
                          {formatPersianPrice(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Edit / New Guest Modal */}
      {isEditingGuestModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl border border-amber-900/20 flex flex-col gap-4 text-right max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">
                {editingGuestData.id ? `ویرایش ${customerTitle}` : `${customerTitle} جدید`}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditingGuestModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGuestForm} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نام و نام خانوادگی *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: آقای مسعود ملایی"
                    value={editingGuestData.name || ''}
                    onChange={(e) => setEditingGuestData({ ...editingGuestData, name: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شماره همراه</label>
                  <input
                    type="text"
                    placeholder="0913..."
                    value={editingGuestData.phone || ''}
                    onChange={(e) => setEditingGuestData({ ...editingGuestData, phone: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شغل / حرفه</label>
                  <input
                    type="text"
                    placeholder="مثال: پزشک، مهندس"
                    value={editingGuestData.job || ''}
                    onChange={(e) => setEditingGuestData({ ...editingGuestData, job: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شهر / محل سکونت</label>
                  <input
                    type="text"
                    placeholder="مثال: اصفهان، تهران"
                    value={editingGuestData.city || ''}
                    onChange={(e) => setEditingGuestData({ ...editingGuestData, city: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تاریخ اولین ورود</label>
                <PersianDatePicker
                  value={editingGuestData.firstArrivalDate || ''}
                  onChange={(d) => setEditingGuestData({ ...editingGuestData, firstArrivalDate: d })}
                  placeholder="اختیاری"
                />
              </div>

              {/* Referrer (معرف) Section */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-amber-800" />
                    معرف {customerTitle}
                  </label>
                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingGuestData({
                          ...editingGuestData,
                          referrerType: 'SOURCE',
                          referrerGuestId: '',
                          referrer: ''
                        })
                      }
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        (editingGuestData.referrerType || 'SOURCE') === 'SOURCE'
                          ? 'bg-amber-800 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      منبع معرفی
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingGuestData({
                          ...editingGuestData,
                          referrerType: 'GUEST',
                          referrerGuestId: '',
                          referrer: ''
                        })
                      }
                      className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                        editingGuestData.referrerType === 'GUEST'
                          ? 'bg-amber-800 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {customerTitle} قبلی
                    </button>
                  </div>
                </div>

                {(editingGuestData.referrerType || 'SOURCE') === 'GUEST' ? (
                  <select
                    value={editingGuestData.referrerGuestId || ''}
                    onChange={(e) => {
                      const gid = e.target.value;
                      const match = guests.find((g) => g.id === gid);
                      setEditingGuestData({
                        ...editingGuestData,
                        referrerType: 'GUEST',
                        referrerGuestId: gid,
                        referrer: match ? match.name : ''
                      });
                    }}
                    className="w-full p-2 border border-slate-300 rounded-xl text-xs bg-white font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
                  >
                    <option value="">انتخاب {customerTitle} معرف...</option>
                    {guests
                      .filter((g) => g.id !== editingGuestData.id)
                      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fa'))
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                          {g.phone ? ` (${g.phone})` : ''}
                        </option>
                      ))}
                  </select>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {knownReferralSources.map((src) => {
                        const selected =
                          normalizePersianText(editingGuestData.referrer || '') ===
                          normalizePersianText(src);
                        return (
                          <button
                            key={src}
                            type="button"
                            onClick={() =>
                              setEditingGuestData({
                                ...editingGuestData,
                                referrerType: 'SOURCE',
                                referrerGuestId: '',
                                referrer: selected ? '' : src
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-amber-800 text-white border-amber-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                            }`}
                          >
                            {src}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="منبع جدید (مثلاً: تبلیغ محیطی، تورلیدر)..."
                        value={newSourceInput}
                        onChange={(e) => setNewSourceInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newSourceInput.trim()) {
                            e.preventDefault();
                            const val = newSourceInput.trim();
                            if (onAddReferralSource) onAddReferralSource(val);
                            setEditingGuestData({
                              ...editingGuestData,
                              referrerType: 'SOURCE',
                              referrerGuestId: '',
                              referrer: val
                            });
                            setNewSourceInput('');
                          }
                        }}
                        className="flex-1 p-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-amber-700 outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = newSourceInput.trim();
                          if (!val) return;
                          if (onAddReferralSource) onAddReferralSource(val);
                          setEditingGuestData({
                            ...editingGuestData,
                            referrerType: 'SOURCE',
                            referrerGuestId: '',
                            referrer: val
                          });
                          setNewSourceInput('');
                        }}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
                      >
                        + افزودن
                      </button>
                    </div>
                  </div>
                )}

                {editingGuestData.referrer && (
                  <div className="flex items-center justify-between text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                    <span className="font-bold">معرف انتخاب‌شده: {editingGuestData.referrer}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingGuestData({
                          ...editingGuestData,
                          referrer: '',
                          referrerGuestId: ''
                        })
                      }
                      className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">توضیحات، سلیقه و نیازمندی‌ها</label>
                <textarea
                  rows={3}
                  placeholder="علایق، ترجیحات اتاق و یادداشت‌ها..."
                  value={editingGuestData.description || ''}
                  onChange={(e) => setEditingGuestData({ ...editingGuestData, description: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditingGuestModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={isSavingGuest}
                  className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4 text-amber-300" />
                  <span>ذخیره</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );

  // ------------------------------------------------------------------ Full Unified Profile Detail Page
  if (selectedGuest && selectedSummary) {
    const g = selectedGuest;
    const s = selectedSummary;
    const invoiceById = new Map(salesInvoices.map((i) => [i.id, i] as const));
    const guestWalletTxs = getGuestWalletTxs(g.id);

    return (
      <div className="max-w-6xl mx-auto py-5 px-4 sm:px-6 flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setSelectedGuestId(null)}
          className="self-start flex items-center gap-1.5 text-xs font-bold text-amber-900 hover:text-amber-700 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          بازگشت به فهرست {customerTitle}‌ها
        </button>

        {/* Identity & Actions Card */}
        <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center text-base font-black">
                {(g.name || '؟').trim().charAt(0)}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-amber-950 truncate">{g.name}</h2>
                {(g.job || g.city) && (
                  <p className="text-xs text-slate-500 truncate">
                    {[g.job, g.city].filter(Boolean).join(' • ')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <HelpButton section="guests" onOpenHelp={onOpenHelp} />
              <button
                type="button"
                onClick={() => setSelectedGuestForWallet(g)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                کیف پول
              </button>
              <button
                type="button"
                onClick={() => handleOpenEditGuestModal(g)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
                ویرایش
              </button>
              <button
                type="button"
                onClick={() => handleDeleteGuestClick(g)}
                className="p-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                title={`حذف ${customerTitle}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onIssueInvoiceForGuest(g)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
                فاکتور جدید
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-t border-slate-100 pt-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700">
              <CalendarDays className="w-4 h-4 text-amber-800 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block">اولین ورود</span>
                <span className="font-bold">
                  {s.firstArrivalDate ? formatPersianDate(s.firstArrivalDate) : '—'}
                </span>
                {FIRST_ARRIVAL_HINT[s.firstArrivalSource] && (
                  <span className="text-[10px] text-slate-400 block">{FIRST_ARRIVAL_HINT[s.firstArrivalSource]}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Phone className="w-4 h-4 text-amber-800 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block">شماره همراه</span>
                <span className="font-bold font-mono" dir="ltr">
                  {g.phone || '—'}
                </span>
                {g.phone && (() => {
                  const digits = toEnglishDigits(g.phone).replace(/\D/g, '');
                  const waDigits = digits.startsWith('98') ? digits : digits.startsWith('0') ? `98${digits.slice(1)}` : `98${digits}`;
                  return (
                    <div className="flex items-center gap-1 mt-1">
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 rounded"
                      >
                        <MessageSquare className="w-2.5 h-2.5" />
                        واتساپ
                      </a>
                      <a
                        href={`sms:${digits}`}
                        className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 px-1.5 py-0.5 rounded"
                      >
                        <Smartphone className="w-2.5 h-2.5" />
                        پیامک
                      </a>
                    </div>
                  );
                })()}
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <Briefcase className="w-4 h-4 text-amber-800 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block">شغل</span>
                <span className="font-bold truncate block">{g.job || '—'}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <MapPin className="w-4 h-4 text-amber-800 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block">شهر</span>
                <span className="font-bold truncate block">{g.city || '—'}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <UserPlus className="w-4 h-4 text-amber-800 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 block">معرف</span>
                <span className="font-bold truncate block">
                  {g.referrer ? g.referrer : '—'}
                </span>
                {g.referrer && (
                  <span className="text-[10px] text-slate-400 block">
                    {g.referrerType === 'GUEST' ? `${customerTitle} قبلی` : 'منبع معرفی'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(() => {
            const meta = guestInvoicesMeta.get(g.id);
            const allTags = Array.from(new Set([...(g.tags || []), ...(meta?.tags || [])]));
            const allRooms = meta?.rooms || [];
            if (allTags.length === 0 && allRooms.length === 0) return null;
            return (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                {allRooms.map((r) => (
                  <span
                    key={`room-${r}`}
                    className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-lg"
                  >
                    <BedDouble className="w-3 h-3" />
                    {r}
                  </span>
                ))}
                {allTags.map((t) => (
                  <span
                    key={`tag-${t}`}
                    className="inline-flex items-center gap-1 text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-lg"
                  >
                    <Tag className="w-3 h-3" />
                    {t}
                  </span>
                ))}
              </div>
            );
          })()}

          {g.description && (
            <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
              {g.description}
            </div>
          )}
        </div>

        {/* Key Numbers */}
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
            icon={<Wallet className="w-4 h-4 text-emerald-700" />}
          />
        </div>

        {/* Stays & Food */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="تعداد اقامت"
            value={s.stays.visits}
            icon={<BedDouble className="w-4 h-4 text-amber-800" />}
          />
          <StatCard label="مجموع شب‌ها" value={s.stays.nights} />
          <StatCard
            label="خوراک و پذیرایی"
            value={toman(s.food.amount)}
            icon={<UtensilsCrossed className="w-4 h-4 text-amber-800" />}
          />
          <StatCard label="وعده / پرس" value={s.food.servings} sub={`در ${s.food.visits} فاکتور`} />
        </div>

        {/* Category & Year Breakdown */}
        {(s.categories.length > 0 || s.byYear.length > 1) && (
          <div className={`grid grid-cols-1 ${s.byYear.length > 1 ? 'lg:grid-cols-3' : ''} gap-3`}>
            {s.categories.length > 0 && (
              <div
                className={`bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden ${
                  s.byYear.length > 1 ? 'lg:col-span-2' : ''
                }`}
              >
                <div className="px-4 py-2.5 border-b border-slate-100 text-xs font-black text-amber-950">
                  تفکیک دسته‌بندی خدمات و کالا
                </div>
                <div className="divide-y divide-slate-100">
                  {s.categories.map((c) => (
                    <div
                      key={c.key}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-xs"
                    >
                      <span className="font-bold text-slate-900">{c.name}</span>
                      <span className="text-slate-500">
                        {c.invoiceCount} فاکتور • {formatPersianPrice(c.quantity)} {c.unitLabel}
                      </span>
                      <span className="font-mono font-black text-slate-900 tabular-nums">{toman(c.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {s.byYear.length > 1 && (
              <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-100 text-xs font-black text-amber-950">
                  تفکیک سال
                </div>
                <div className="divide-y divide-slate-100">
                  {s.byYear.map((y) => (
                    <div key={y.year} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <span className="font-bold text-slate-900">{toPersianDigits(y.year)}</span>
                      <span className="text-slate-500">{y.count} فاکتور</span>
                      <span className="font-mono font-black text-slate-900 tabular-nums">{toman(y.total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Invoices List */}
        <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-black text-amber-950">فاکتورهای {g.name}</span>
            <span className="text-[11px] text-slate-400">{s.invoices.length} سند</span>
          </div>
          {s.invoices.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              هنوز فاکتوری برای این {customerTitle} ثبت نشده است.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {s.invoices.map((row) => {
                const inv = invoiceById.get(row.id);
                const url = getInvoiceUrl(row.id, 'sales');
                return (
                  <div
                    key={row.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!inv) return;
                      if (onOpenInvoice) onOpenInvoice(inv);
                      else {
                        const win = openInvoiceInNewTab(inv.id, 'sales');
                        if (!win && onPrintInvoice) onPrintInvoice(inv);
                      }
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && inv && onOpenInvoice) onOpenInvoice(inv);
                    }}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 text-xs hover:bg-amber-50/60 cursor-pointer transition-colors"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-bold text-slate-900">
                        {row.date ? formatPersianDate(row.date) : '—'}
                        <span className="text-slate-400 font-mono mr-2">#{row.serialNumber}</span>
                      </span>
                      {row.itemsLabel && (
                        <span className="text-[11px] text-slate-500 truncate max-w-[20rem]">{row.itemsLabel}</span>
                      )}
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
                        {row.isProforma
                          ? 'پیش‌فاکتور'
                          : row.settled
                            ? 'تسویه شده'
                            : `مانده ${formatPersianPrice(row.remaining)}`}
                      </span>
                      <span className="font-mono font-black text-slate-900 tabular-nums">{toman(row.total)}</span>
                      {inv && onPrintInvoice && (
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
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 text-slate-400 hover:text-amber-800 hover:bg-amber-100 rounded-lg"
                        title="باز کردن در تب جدید"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Wallet Transactions History */}
        {guestWalletTxs.length > 0 && (
          <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-xs overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-black text-emerald-950">تراکنش‌های کیف پول</span>
              <span className="text-[11px] text-slate-400">{guestWalletTxs.length} تراکنش</span>
            </div>
            <div className="divide-y divide-slate-100">
              {guestWalletTxs.map((tx) => (
                <div key={tx.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800">{WALLET_TYPE_LABEL[tx.type]}</span>
                    <span className="text-slate-400 mr-2">{formatPersianDate(tx.date)}</span>
                    <span className="text-slate-500 mr-2 text-[11px]">{WALLET_METHOD_LABEL[tx.method]}</span>
                    {tx.description && <p className="text-[11px] text-slate-500 truncate">{tx.description}</p>}
                  </div>
                  <span
                    className={`font-mono font-black tabular-nums ${
                      tx.type === 'DEPOSIT' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {tx.type === 'DEPOSIT' ? '+' : '-'}
                    {toman(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {renderModals()}
      </div>
    );
  }

  // ------------------------------------------------------------------ Unified Compact Directory
  return (
    <div className="max-w-7xl mx-auto py-5 px-3 sm:px-6 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg sm:text-xl font-black text-amber-950 flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-800" />
            {customerTitle}‌ها
          </h2>
          <HelpButton section="guests" onOpenHelp={onOpenHelp} />
        </div>

        <div className="flex items-center gap-2">
          {onOpenCustomerClub && (
            <button
              type="button"
              onClick={onOpenCustomerClub}
              className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <HeartHandshake className="w-4 h-4 text-emerald-700" />
              <span className="hidden sm:inline">باشگاه مشتریان</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenNewGuestModal}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            <span>{customerTitle} جدید</span>
          </button>
        </div>
      </div>

      {/* Compact Overall Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard label={`تعداد ${customerTitle}‌ها`} value={guests.length} />
        <StatCard label="مجموع فاکتورها" value={toman(overall.total)} />
        <StatCard
          label="مجموع بدهی‌ها"
          value={overall.debt > 0 ? toman(overall.debt) : 'بدون بدهی'}
          tone={overall.debt > 0 ? 'danger' : 'good'}
        />
        <StatCard label="جمع کیف پول‌ها" value={toman(overall.wallet)} />
      </div>

      {/* Search, Job/City Filters & Sort Toolbar */}
      <div className="bg-white rounded-2xl p-3 border border-amber-900/15 shadow-xs space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          {/* General Search */}
          <div className="relative md:col-span-3">
            <input
              type="text"
              placeholder="نام، تلفن، معرف، تگ، اتاق..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-9 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700/20 focus:border-amber-700 outline-hidden bg-slate-50/50"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="پاک کردن"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Job Filter */}
          <div className="relative md:col-span-3">
            <input
              type="text"
              placeholder="شغل..."
              value={jobFilter}
              onChange={(e) => {
                setJobFilter(e.target.value);
                setShowJobDropdown(true);
              }}
              onFocus={() => setShowJobDropdown(true)}
              onBlur={() => setTimeout(() => setShowJobDropdown(false), 180)}
              className="w-full pl-8 pr-9 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700/20 focus:border-amber-700 outline-hidden bg-slate-50/50"
            />
            <Briefcase className="w-3.5 h-3.5 text-amber-700/70 absolute right-3 top-2.5" />
            {jobFilter && (
              <button
                type="button"
                onClick={() => setJobFilter('')}
                className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {showJobDropdown && filteredJobOptions.length > 0 && (
              <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-amber-200 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                {filteredJobOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onMouseDown={() => {
                      setJobFilter(opt.label);
                      setShowJobDropdown(false);
                    }}
                    className="w-full text-right px-3 py-1.5 hover:bg-amber-50 cursor-pointer flex items-center justify-between text-xs border-b border-slate-50 last:border-0"
                  >
                    <span className="font-semibold text-slate-800">{opt.label}</span>
                    <span className="text-[10px] font-mono bg-amber-100/70 text-amber-900 px-1.5 py-0.5 rounded">
                      {opt.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* City Filter */}
          <div className="relative md:col-span-3">
            <input
              type="text"
              placeholder="شهر..."
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setShowCityDropdown(true);
              }}
              onFocus={() => setShowCityDropdown(true)}
              onBlur={() => setTimeout(() => setShowCityDropdown(false), 180)}
              className="w-full pl-8 pr-9 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700/20 focus:border-amber-700 outline-hidden bg-slate-50/50"
            />
            <MapPin className="w-3.5 h-3.5 text-amber-700/70 absolute right-3 top-2.5" />
            {cityFilter && (
              <button
                type="button"
                onClick={() => setCityFilter('')}
                className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {showCityDropdown && filteredCityOptions.length > 0 && (
              <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-amber-200 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                {filteredCityOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onMouseDown={() => {
                      setCityFilter(opt.label);
                      setShowCityDropdown(false);
                    }}
                    className="w-full text-right px-3 py-1.5 hover:bg-amber-50 cursor-pointer flex items-center justify-between text-xs border-b border-slate-50 last:border-0"
                  >
                    <span className="font-semibold text-slate-800">{opt.label}</span>
                    <span className="text-[10px] font-mono bg-amber-100/70 text-amber-900 px-1.5 py-0.5 rounded">
                      {opt.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Referrer Filter */}
          <div className="md:col-span-2">
            <select
              value={referrerFilter}
              onChange={(e) => setReferrerFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs font-bold bg-slate-50/50 focus:ring-2 focus:ring-amber-700/20 focus:border-amber-700 outline-hidden"
            >
              <option value="">همه معرف‌ها</option>
              {Array.from(
                new Set(guests.map((g) => (g.referrer || '').trim()).filter(Boolean))
              )
                .sort((a, b) => a.localeCompare(b, 'fa'))
                .map((ref) => (
                  <option key={ref} value={ref}>
                    {ref}
                  </option>
                ))}
            </select>
          </div>

          {/* Count / Reset */}
          <div className="md:col-span-1 flex items-center justify-end gap-1.5">
            <span className="text-[11px] text-slate-500 font-bold whitespace-nowrap">
              {filteredGuests.length}/{guests.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-1 rounded-lg cursor-pointer"
                title="پاک کردن فیلترها"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Sort Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 pl-1">مرتب‌سازی:</span>
          {(
            [
              { key: 'date', label: 'تاریخ فاکتور' },
              { key: 'name', label: 'نام' },
              { key: 'total', label: 'مبلغ فاکتور' },
              { key: 'debt', label: 'بدهی' }
            ] as { key: SortKey; label: string }[]
          ).map((opt) => {
            const active = sortKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleSortClick(opt.key)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-950'
                }`}
                title={
                  active
                    ? sortDir === 'desc'
                      ? 'مرتب نزولی (برای صعودی کلیک کنید)'
                      : 'مرتب صعودی (برای نزولی کلیک کنید)'
                    : 'کلیک برای مرتب‌سازی نزولی'
                }
              >
                <span>{opt.label}</span>
                {renderSortIcon(opt.key)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Guest Directory (Dense 2-col/3-col grid like GuestProfilesView, clickable for full profile) */}
      {filteredGuests.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-dashed border-amber-900/20 flex flex-col items-center">
          <Users className="w-10 h-10 text-amber-800/30 mb-2" />
          <p className="text-sm font-bold text-amber-950">{customerTitle}ی یافت نشد</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {filteredGuests.map((guest) => {
            const s = summaries.get(guest.id);
            const lastDate = s?.lastVisitDate || s?.invoices[0]?.date || '';
            const debt = s?.totalDebt || 0;
            const wallet = Number(guest.walletBalance) || 0;

            return (
              <div
                key={guest.id}
                role="button"
                tabIndex={0}
                onClick={() => openGuestProfile(guest)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') openGuestProfile(guest);
                }}
                className="text-right bg-white rounded-xl border border-amber-900/15 px-3.5 py-2.5 flex flex-col gap-2 hover:border-amber-400 hover:bg-amber-50/35 transition-colors cursor-pointer group"
              >
                {/* Row 1: Avatar, Name/Meta, Status & Quick Actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 shrink-0 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center text-xs font-black">
                      {(guest.name || '؟').trim().charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900 truncate">{guest.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {[guest.job, guest.city, guest.phone].filter(Boolean).join(' • ') || '—'}
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedGuestForWallet(guest)}
                      className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                      title="کیف پول"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onIssueInvoiceForGuest(guest)}
                      className="p-1 text-amber-800 hover:bg-amber-100 rounded-md cursor-pointer"
                      title="فاکتور جدید"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditGuestModal(guest)}
                      className="p-1 text-slate-400 hover:text-amber-800 hover:bg-amber-50 rounded-md cursor-pointer"
                      title="ویرایش"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGuestClick(guest)}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Row 2: Optional Referrer & Behavior tags */}
                {(() => {
                  const meta = guestInvoicesMeta.get(guest.id);
                  const tags = Array.from(new Set([...(guest.tags || []), ...(meta?.tags || [])])).slice(0, 3);
                  if (!guest.referrer && tags.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      {guest.referrer && (
                        <span className="inline-flex items-center gap-0.5 bg-sky-50 text-sky-800 border border-sky-200 px-1.5 py-0.2 rounded font-bold truncate max-w-[140px]">
                          <UserPlus className="w-2.5 h-2.5 shrink-0" />
                          {guest.referrer}
                        </span>
                      )}
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-semibold"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  );
                })()}

                {/* Row 3: Compact metrics strip */}
                <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[11px] pt-1.5 border-t border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-600 font-semibold whitespace-nowrap">
                      {s?.finalCount || 0} فاکتور
                    </span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
                      {formatPersianPrice(s?.totalAmount || 0)} ت
                    </span>
                    {wallet > 0 && (
                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 rounded text-[10px] whitespace-nowrap">
                        کیف: {formatPersianPrice(wallet)}
                      </span>
                    )}
                    {debt > 0 && (
                      <span className="font-bold text-rose-700 bg-rose-50 px-1.5 rounded text-[10px] whitespace-nowrap">
                        بدهکار
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap">
                    {lastDate ? formatPersianDate(lastDate) : 'بدون فاکتور'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderModals()}
    </div>
  );
}
