import { isInvoiceSettled, remainingOf } from '../utils/payments';
import React, { useMemo, useState } from 'react';
import { SalesInvoice } from '../types';
import { formatPersianPrice } from '../utils/numberToWords';
import { isDateInRange, formatPersianDate } from '../utils/persianDate';
import { normalizeDate } from '../utils/guestSummary';
import { PersianDatePicker } from './PersianDatePicker';
import {
  FileText,
  Search,
  Calendar,
  Edit3,
  Trash2,
  Printer,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  MessageSquare,
  Send,
  ExternalLink,
  ArrowDown,
  ArrowUp,
  ArrowUpDown
} from 'lucide-react';
import { getInvoiceUrl } from '../utils/invoiceUrl';
import { HelpButton } from './HelpButton';
import { HelpSectionId } from '../constants/helpContent';

type SalesSortKey = 'serialNumber' | 'date' | 'guestName' | 'invoiceKind' | 'totalDiscountAmount' | 'totalPayable' | 'status';

interface SalesInvoicesListViewProps {
  invoices: SalesInvoice[];
  customerTitle?: string;
  onSelectEdit: (invoice: SalesInvoice) => void;
  onPrintInvoice: (invoice: SalesInvoice) => void;
  onTogglePaid: (id: string, paid: boolean) => Promise<void>;
  onDeleteInvoice: (id: string) => Promise<void>;
  onAddNewInvoice: () => void;
  onOpenHelp?: (section: HelpSectionId) => void;
}

export const SalesInvoicesListView: React.FC<SalesInvoicesListViewProps> = ({
  invoices,
  customerTitle = 'مهمان',
  onSelectEdit,
  onPrintInvoice,
  onTogglePaid,
  onDeleteInvoice,
  onAddNewInvoice,
  onOpenHelp,
}) => {
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'FINAL' | 'PROFORMA' | 'PAID' | 'UNPAID'>('ALL');
  const [sortKey, setSortKey] = useState<SalesSortKey>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const handleSort = (key: SalesSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (key: SalesSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3 h-3 text-amber-300 shrink-0" />
    ) : (
      <ArrowUp className="w-3 h-3 text-amber-300 shrink-0" />
    );
  };

  // Direct share helper
  const handleDirectShare = (inv: SalesInvoice, type: 'whatsapp' | 'telegram') => {
    const text = encodeURIComponent(
      `🌿 صورتحساب ${inv.serialNumber}\n` +
      `👤 ${customerTitle}: ${inv.guestName}\n` +
      `📅 تاریخ: ${inv.date}\n` +
      `💰 مبلغ نهایی: ${formatPersianPrice(inv.totalPayable)} تومان\n` +
      `با تشکر از همراهی شما ✨`
    );

    const cleanedPhone = inv.guestPhone ? inv.guestPhone.replace(/\D/g, '').replace(/^0/, '98') : '';

    if (type === 'whatsapp') {
      const url = cleanedPhone
        ? `https://wa.me/${cleanedPhone}?text=${text}`
        : `https://api.whatsapp.com/send?text=${text}`;
      window.open(url, '_blank');
    } else {
      const url = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${text}`;
      window.open(url, '_blank');
    }
  };

  // Filter & sort logic
  const filteredInvoices = useMemo(() => {
    const filtered = invoices.filter((inv) => {
      const matchesDate = isDateInRange(inv.date, startDate, endDate);
      const qLower = searchQuery.toLowerCase();
      const matchesSearch =
        !searchQuery.trim() ||
        inv.guestName.toLowerCase().includes(qLower) ||
        inv.serialNumber.toLowerCase().includes(qLower) ||
        (inv.guestPhone && inv.guestPhone.includes(searchQuery)) ||
        (inv.checkInDate && inv.checkInDate.includes(searchQuery)) ||
        (inv.internalGuestNotes && inv.internalGuestNotes.toLowerCase().includes(qLower)) ||
        (Array.isArray(inv.stayRooms) && inv.stayRooms.some((r) => r.toLowerCase().includes(qLower))) ||
        (Array.isArray(inv.guestBehaviorTags) && inv.guestBehaviorTags.some((t) => t.toLowerCase().includes(qLower)));

      let matchesStatus = true;
      if (statusFilter === 'PAID') matchesStatus = isInvoiceSettled(inv);
      else if (statusFilter === 'UNPAID') matchesStatus = !isInvoiceSettled(inv);
      else if (statusFilter === 'PROFORMA') matchesStatus = inv.status === 'PROFORMA' || inv.invoiceKind === 'PROFORMA';
      else if (statusFilter === 'FINAL') matchesStatus = inv.status !== 'PROFORMA' && inv.invoiceKind !== 'PROFORMA';

      return matchesDate && matchesSearch && matchesStatus;
    });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'serialNumber') {
        cmp = (a.serialNumber || '').localeCompare(b.serialNumber || '', 'en', { numeric: true, sensitivity: 'base' });
      } else if (sortKey === 'date') {
        const da = normalizeDate(a.date) || a.date || '';
        const db = normalizeDate(b.date) || b.date || '';
        cmp = da.localeCompare(db);
      } else if (sortKey === 'guestName') {
        cmp = (a.guestName || '').localeCompare(b.guestName || '', 'fa');
      } else if (sortKey === 'invoiceKind') {
        const ka = a.status === 'PROFORMA' || a.invoiceKind === 'PROFORMA' ? 0 : 1;
        const kb = b.status === 'PROFORMA' || b.invoiceKind === 'PROFORMA' ? 0 : 1;
        cmp = ka - kb;
      } else if (sortKey === 'totalDiscountAmount') {
        cmp = (Number(a.totalDiscountAmount) || 0) - (Number(b.totalDiscountAmount) || 0);
      } else if (sortKey === 'totalPayable') {
        cmp = (Number(a.totalPayable) || 0) - (Number(b.totalPayable) || 0);
      } else if (sortKey === 'status') {
        const sa = isInvoiceSettled(a) ? 1 : 0;
        const sb = isInvoiceSettled(b) ? 1 : 0;
        cmp = sa - sb;
        if (cmp === 0 && sa === 0) {
          cmp = remainingOf(a) - remainingOf(b);
        }
      }
      if (cmp !== 0) return cmp * factor;
      return (b.serialNumber || '').localeCompare(a.serialNumber || '', 'en', { numeric: true, sensitivity: 'base' });
    });
  }, [invoices, startDate, endDate, searchQuery, statusFilter, sortKey, sortDir]);

  const totalFilteredSales = filteredInvoices.reduce((sum, inv) => sum + (inv.totalPayable || 0), 0);

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-800" />
            فاکتورهای فروش
          </h2>
          <HelpButton section="sales_invoices_list" onOpenHelp={onOpenHelp} />
        </div>

        <button
          onClick={onAddNewInvoice}
          className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 text-amber-300" />
          <span>فاکتور جدید</span>
        </button>
      </div>

      {/* Date Range & Search Filter Toolbar */}
      <div className="bg-white rounded-3xl p-4 border border-amber-900/15 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        
        {/* Start Date */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            از تاریخ:
          </label>
          <PersianDatePicker
            placeholder="مثال: ۱۴۰۳/۰۱/۰۱"
            value={startDate}
            onChange={(newD) => setStartDate(newD)}
            allowClear
            iconColor="text-amber-800"
          />
        </div>

        {/* End Date */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            تا تاریخ:
          </label>
          <PersianDatePicker
            placeholder="مثال: ۱۴۰۳/۱۲/۲۹"
            value={endDate}
            onChange={(newD) => setEndDate(newD)}
            allowClear
            iconColor="text-amber-800"
          />
        </div>

        {/* Search */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            جستجو (نام، شماره، سریال):
          </label>
          <input
            type="text"
            placeholder={`نام ${customerTitle}، سریال، اتاق، تگ رفتاری یا یادداشت داخلی...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
          />
        </div>

        {/* Status Filter */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            فیلتر وضعیت سند:
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
          >
            <option value="ALL">همه فاکتورها و پیش‌فاکتورها</option>
            <option value="FINAL">فقط فاکتورهای نهایی</option>
            <option value="PROFORMA">فقط پیش‌فاکتورها</option>
            <option value="PAID">فقط تسویه شده‌ها</option>
            <option value="UNPAID">دارای مانده حساب (تسویه نشده)</option>
          </select>
        </div>

      </div>

      {/* Summary Stat */}
      <div className="bg-amber-50 rounded-2xl p-3 border border-amber-200/80 flex items-center justify-between text-xs font-bold text-amber-950">
        <span>تعداد فاکتورهای یافت‌شده: {filteredInvoices.length} سند</span>
        <span>مجموع مبالغ قابل پرداخت: {formatPersianPrice(totalFilteredSales)} تومان</span>
      </div>

      {/* Mobile Sort Strip */}
      <div className="flex md:hidden flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-400 pl-1">مرتب‌سازی:</span>
        {(
          [
            { key: 'serialNumber', label: 'شماره سند' },
            { key: 'date', label: 'تاریخ' },
            { key: 'guestName', label: `نام ${customerTitle}` },
            { key: 'invoiceKind', label: 'نوع فاکتور' },
            { key: 'totalDiscountAmount', label: 'تخفیف' },
            { key: 'totalPayable', label: 'مبلغ نهایی' },
            { key: 'status', label: 'وضعیت تسویه' }
          ] as const
        ).map((col) => {
          const active = sortKey === col.key;
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => handleSort(col.key)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <span>{col.label}</span>
              {active && (sortDir === 'desc' ? <ArrowDown className="w-3 h-3 text-amber-300" /> : <ArrowUp className="w-3 h-3 text-amber-300" />)}
            </button>
          );
        })}
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-3xl border border-amber-900/15 shadow-sm overflow-hidden">
        <div className="md:overflow-x-auto">
          <table className="block md:table w-full text-right text-xs">
            <thead className="hidden md:table-header-group bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleSort('serialNumber')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>شماره سند</span>
                    {renderSortIcon('serialNumber')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>تاریخ</span>
                    {renderSortIcon('date')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('guestName')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>نام {customerTitle}</span>
                    {renderSortIcon('guestName')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('invoiceKind')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>نوع فاکتور</span>
                    {renderSortIcon('invoiceKind')}
                  </button>
                </th>
                <th className="px-3 py-3">جمع اقلام</th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('totalDiscountAmount')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>تخفیف</span>
                    {renderSortIcon('totalDiscountAmount')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('totalPayable')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>مبلغ نهایی</span>
                    {renderSortIcon('totalPayable')}
                  </button>
                </th>
                <th className="px-3 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-amber-300 transition-colors cursor-pointer font-bold"
                  >
                    <span>وضعیت تسویه</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th className="px-3 py-3 text-center min-w-[160px]">ارسال و عملیات</th>
              </tr>
            </thead>

            <tbody className="block md:table-row-group divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    هیچ فاکتور فروشی با مشخصات فیلتر شده یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isProforma = inv.status === 'PROFORMA' || inv.invoiceKind === 'PROFORMA';
                  const isFullyPaid = isInvoiceSettled(inv);
                  const debtLeft = remainingOf(inv);

                  return (
                    <tr
                      key={inv.id}
                      className="grid grid-cols-2 gap-x-2 gap-y-1 p-3 md:table-row md:p-0 hover:bg-amber-50/40 transition-colors group cursor-pointer"
                      onClick={() => onSelectEdit(inv)}
                    >
                      <td className="order-1 block md:table-cell px-3 py-1 md:py-3 font-mono font-bold text-amber-900 text-right md:text-center">
                        <span className="md:hidden block text-[10px] font-bold text-slate-400 mb-0.5">شماره سند</span>
                        {inv.serialNumber}
                      </td>
                      <td className="order-4 block md:table-cell px-3 py-1 md:py-3 font-bold text-slate-700">
                        <span className="md:hidden block text-[10px] font-bold text-slate-400 mb-0.5">تاریخ</span>
                        {formatPersianDate(inv.date)}
                      </td>
                      <td className="order-3 col-span-2 block md:table-cell px-3 md:px-4 py-1 md:py-3 font-bold text-slate-900">
                        {inv.guestName}
                        {inv.guestPhone && (
                          <span className="block text-[10px] text-slate-400 font-normal font-mono">
                            {inv.guestPhone}
                          </span>
                        )}
                        {((inv.stayRooms && inv.stayRooms.length > 0) || (inv.guestBehaviorTags && inv.guestBehaviorTags.length > 0) || (inv.stayNights && inv.stayNights > 0)) && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {inv.stayRooms?.map((room) => (
                              <span key={room} className="text-[9px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 px-1.5 py-0.2 rounded">
                                {room}
                              </span>
                            ))}
                            {inv.stayNights && inv.stayNights > 0 ? (
                              <span className="text-[9px] font-bold bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded">
                                {inv.stayNights} شب
                              </span>
                            ) : null}
                            {inv.guestBehaviorTags?.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-[9px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-1.5 py-0.2 rounded-full">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="order-2 block md:table-cell px-3 py-1 md:py-3 text-left md:text-right">
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          isProforma ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {isProforma ? 'پیش‌فاکتور' : 'فاکتور قطعی'}
                        </span>
                      </td>
                      <td className="order-6 block md:table-cell px-3 py-1 md:py-3 text-slate-600 font-mono font-semibold">
                        <span className="md:hidden block text-[10px] font-bold text-slate-400 mb-0.5">جمع اقلام</span>
                        {formatPersianPrice(inv.totalItemsAmount)}
                      </td>
                      <td className="order-7 block md:table-cell px-3 py-1 md:py-3 text-rose-600 font-mono font-semibold">
                        <span className="md:hidden block text-[10px] font-bold text-slate-400 mb-0.5">تخفیف</span>
                        {formatPersianPrice(inv.totalDiscountAmount || 0)}
                      </td>
                      <td className="order-5 block md:table-cell px-3 py-1 md:py-3 font-black font-mono text-amber-950 text-sm">
                        <span className="md:hidden block text-[10px] font-bold text-slate-400 mb-0.5">مبلغ نهایی</span>
                        {formatPersianPrice(inv.totalPayable)}
                      </td>

                      {/* Paid Toggle Button */}
                      <td className="order-8 col-span-2 block md:table-cell px-3 py-1 md:py-3 text-right md:text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => onTogglePaid(inv.id, !isFullyPaid)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                            isFullyPaid
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                          }`}
                          title="تغییر وضعیت تسویه"
                        >
                          {isFullyPaid ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Clock className="w-3.5 h-3.5 text-rose-600" />}
                          <span>{isFullyPaid ? 'تسویه کامل' : debtLeft > 0 ? `مانده ${formatPersianPrice(debtLeft)}` : 'دارای مانده'}</span>
                        </button>
                      </td>

                      {/* Row Actions */}
                      <td className="order-9 col-span-2 block md:table-cell px-3 py-1 md:py-3 text-center border-t border-slate-100 md:border-0 mt-1 md:mt-0" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          {/* WhatsApp Direct */}
                          <button
                            onClick={() => handleDirectShare(inv, 'whatsapp')}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer transition-all"
                            title="ارسال در واتساپ"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>

                          {/* Telegram Direct */}
                          <button
                            onClick={() => handleDirectShare(inv, 'telegram')}
                            className="p-1.5 text-sky-700 hover:bg-sky-100 rounded-lg cursor-pointer transition-all"
                            title="ارسال در تلگرام"
                          >
                            <Send className="w-4 h-4" />
                          </button>

                          {/* Edit */}
                          <button
                            onClick={() => onSelectEdit(inv)}
                            className="p-1.5 text-slate-600 hover:text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer transition-all"
                            title="ویرایش فاکتور"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {/* Open in New Tab */}
                          <a
                            href={getInvoiceUrl(inv.id, 'sales')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-slate-600 hover:text-amber-800 hover:bg-amber-100 rounded-lg transition-all"
                            title="مشاهده در تب جدید"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>

                          {/* Print & PDF */}
                          <button
                            onClick={() => onPrintInvoice(inv)}
                            className="p-1.5 text-slate-600 hover:text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer transition-all"
                            title="چاپ / خروجی عکس و PDF"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => {
                              if (confirm(`آیا از حذف فاکتور ${inv.serialNumber} اطمینان دارید؟`)) {
                                onDeleteInvoice(inv.id);
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer transition-all"
                            title="حذف فاکتور"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
