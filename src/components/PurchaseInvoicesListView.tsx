import React, { useMemo, useState } from 'react';
import { PurchaseInvoice } from '../types';
import { formatPersianPrice } from '../utils/numberToWords';
import { isDateInRange, formatPersianDate } from '../utils/persianDate';
import { normalizeDate } from '../utils/guestSummary';
import { PersianDatePicker } from './PersianDatePicker';
import {
  ShoppingBag,
  Search,
  Calendar,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  ExternalLink,
  ArrowDown,
  ArrowUp,
  ArrowUpDown
} from 'lucide-react';
import { getInvoiceUrl } from '../utils/invoiceUrl';
import { HelpButton } from './HelpButton';
import { HelpSectionId } from '../constants/helpContent';

type PurchaseSortKey = 'serialNumber' | 'date' | 'vendorName' | 'totalAmount' | 'totalPaid' | 'paid';

interface PurchaseInvoicesListViewProps {
  invoices: PurchaseInvoice[];
  onSelectEdit: (invoice: PurchaseInvoice) => void;
  onTogglePaid: (id: string, paid: boolean) => Promise<void>;
  onDeleteInvoice: (id: string) => Promise<void>;
  onAddNewInvoice: () => void;
  onOpenHelp?: (section: HelpSectionId) => void;
}

export const PurchaseInvoicesListView: React.FC<PurchaseInvoicesListViewProps> = ({
  invoices,
  onSelectEdit,
  onTogglePaid,
  onDeleteInvoice,
  onAddNewInvoice,
  onOpenHelp,
}) => {
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [sortKey, setSortKey] = useState<PurchaseSortKey>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const handleSort = (key: PurchaseSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (key: PurchaseSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3 h-3 text-emerald-700 shrink-0" />
    ) : (
      <ArrowUp className="w-3 h-3 text-emerald-700 shrink-0" />
    );
  };

  const filteredInvoices = useMemo(() => {
    const filtered = invoices.filter((inv) => {
      const matchesDate = isDateInRange(inv.date, startDate, endDate);
      const matchesSearch =
        inv.vendorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.serialNumber.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'PAID' && inv.paid) ||
        (statusFilter === 'UNPAID' && !inv.paid);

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
      } else if (sortKey === 'vendorName') {
        cmp = (a.vendorName || '').localeCompare(b.vendorName || '', 'fa');
      } else if (sortKey === 'totalAmount') {
        cmp = (Number(a.totalAmount) || 0) - (Number(b.totalAmount) || 0);
      } else if (sortKey === 'totalPaid') {
        cmp = (Number(a.totalPaid) || 0) - (Number(b.totalPaid) || 0);
      } else if (sortKey === 'paid') {
        cmp = (a.paid ? 1 : 0) - (b.paid ? 1 : 0);
      }
      if (cmp !== 0) return cmp * factor;
      return (b.serialNumber || '').localeCompare(a.serialNumber || '', 'en', { numeric: true, sensitivity: 'base' });
    });
  }, [invoices, startDate, endDate, searchQuery, statusFilter, sortKey, sortDir]);

  const totalFilteredPurchases = filteredInvoices.reduce((sum, inv) => sum + inv.totalPaid, 0);

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-700" />
            فاکتورهای خرید
          </h2>
          <HelpButton section="purchase_invoices_list" onOpenHelp={onOpenHelp} />
        </div>

        <button
          onClick={onAddNewInvoice}
          className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>فاکتور خرید جدید</span>
        </button>
      </div>

      {/* Date Range & Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            از تاریخ:
          </label>
          <PersianDatePicker
            placeholder="مثال: ۱۴۰۳/۰۱/۰۱"
            value={startDate}
            onChange={(newD) => setStartDate(newD)}
            allowClear
            iconColor="text-emerald-700"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            تا تاریخ:
          </label>
          <PersianDatePicker
            placeholder="مثال: ۱۴۰۳/۱۲/۲۹"
            value={endDate}
            onChange={(newD) => setEndDate(newD)}
            allowClear
            iconColor="text-emerald-700"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            جستجو (نام فروشنده / شماره فاکتور)
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="جستجو..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-8 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            وضعیت پرداخت
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white"
          >
            <option value="ALL">همه وضعیت‌ها</option>
            <option value="PAID">تسویه شده</option>
            <option value="UNPAID">در انتظار پرداخت</option>
          </select>
        </div>
      </div>

      {/* Total Banner */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 px-5 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-emerald-900">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-emerald-700" />
          <span>تعداد فاکتورهای خرید یافت شده: {filteredInvoices.length} عدد</span>
        </div>
        <div>
          جمع کل هزینه‌ها و خریدهای این بازه: <span className="text-base text-emerald-800 font-extrabold mr-1">{formatPersianPrice(totalFilteredPurchases)}</span> تومان
        </div>
      </div>

      {/* Mobile Sort Strip */}
      <div className="flex md:hidden flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-400 pl-1">مرتب‌سازی:</span>
        {(
          [
            { key: 'serialNumber', label: 'شماره ردیف' },
            { key: 'date', label: 'تاریخ' },
            { key: 'vendorName', label: 'فروشنده' },
            { key: 'totalAmount', label: 'جمع کل' },
            { key: 'totalPaid', label: 'پرداخت شده' },
            { key: 'paid', label: 'وضعیت' }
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
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <span>{col.label}</span>
              {active && (sortDir === 'desc' ? <ArrowDown className="w-3 h-3 text-emerald-200" /> : <ArrowUp className="w-3 h-3 text-emerald-200" />)}
            </button>
          );
        })}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase">
              <tr>
                <th className="px-3 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleSort('serialNumber')}
                    className="inline-flex items-center gap-1 hover:text-emerald-800 transition-colors cursor-pointer font-bold"
                  >
                    <span>شماره ردیف</span>
                    {renderSortIcon('serialNumber')}
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-emerald-800 transition-colors cursor-pointer font-bold"
                  >
                    <span>تاریخ</span>
                    {renderSortIcon('date')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('vendorName')}
                    className="inline-flex items-center gap-1 hover:text-emerald-800 transition-colors cursor-pointer font-bold"
                  >
                    <span>نام فروشنده / تامین کننده</span>
                    {renderSortIcon('vendorName')}
                  </button>
                </th>
                <th className="px-3 py-3">تعداد اقلام</th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('totalAmount')}
                    className="inline-flex items-center gap-1 hover:text-emerald-800 transition-colors cursor-pointer font-bold"
                  >
                    <span>جمع کل خرید (تومان)</span>
                    {renderSortIcon('totalAmount')}
                  </button>
                </th>
                <th className="px-3 py-3">تخفیف</th>
                <th className="px-3 py-3 font-extrabold text-emerald-900">
                  <button
                    type="button"
                    onClick={() => handleSort('totalPaid')}
                    className="inline-flex items-center gap-1 hover:text-emerald-800 transition-colors cursor-pointer font-extrabold"
                  >
                    <span>مبلغ پرداخت شده</span>
                    {renderSortIcon('totalPaid')}
                  </button>
                </th>
                <th className="px-3 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleSort('paid')}
                    className="inline-flex items-center gap-1 hover:text-emerald-800 transition-colors cursor-pointer font-bold"
                  >
                    <span>وضعیت پرداخت</span>
                    {renderSortIcon('paid')}
                  </button>
                </th>
                <th className="px-3 py-3 text-center">عملیات</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    هیچ فاکتور خریدی در این بازه زمانی یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-emerald-50/40 transition-colors cursor-pointer"
                    onClick={() => onSelectEdit(inv)}
                  >
                    <td className="px-3 py-3 font-mono font-bold text-emerald-800 text-center">
                      {inv.serialNumber}
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-700">{formatPersianDate(inv.date)}</td>
                    <td className="px-4 py-3 font-bold text-slate-800">{inv.vendorName}</td>
                    <td className="px-3 py-3 text-slate-600 font-medium">
                      {inv.items?.length || 0} ردیف
                    </td>
                    <td className="px-3 py-3 text-slate-700 font-semibold">
                      {formatPersianPrice(inv.totalAmount)}
                    </td>
                    <td className="px-3 py-3 text-rose-600 font-semibold">
                      {formatPersianPrice(inv.totalDiscount)}
                    </td>
                    <td className="px-3 py-3 font-black text-emerald-900 text-sm">
                      {formatPersianPrice(inv.totalPaid)}
                    </td>

                    <td className="px-3 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onTogglePaid(inv.id, !inv.paid)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                          inv.paid
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        }`}
                        title="تغییر وضعیت پرداخت"
                      >
                        {inv.paid ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Clock className="w-3.5 h-3.5 text-amber-600" />}
                        <span>{inv.paid ? 'تسویه شده' : 'معوق'}</span>
                      </button>
                    </td>

                    <td className="px-3 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        <a
                          href={getInvoiceUrl(inv.id, 'purchase')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-100 rounded-lg transition-colors"
                          title="مشاهده فاکتور خرید در تب جدید"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>

                        <button
                          onClick={() => onSelectEdit(inv)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
                          title="ویرایش فاکتور خرید"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => {
                            if (confirm(`آیا از حذف فاکتور خرید ${inv.serialNumber} اطمینان دارید؟`)) {
                              onDeleteInvoice(inv.id);
                            }
                          }}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                          title="حذف فاکتور"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
