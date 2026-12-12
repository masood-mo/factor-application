import React, { useState } from 'react';
import {
  Banknote,
  Search,
  Plus,
  UserCheck,
  Calendar,
  CreditCard,
  Trash2,
  Edit2,
  Edit3,
  X,
  Check,
  Award,
  Clock,
  Loader2,
  Layers
} from 'lucide-react';
import { WageCategory, WagePayment } from '../types';
import { sumWagesByCategory, wagePercentageOf } from '../utils/wageBudget';
import { formatPersianPrice, getCurrentJalaliDate, formatPersianDate } from '../utils/persianDate';
import { PersianDatePicker } from './PersianDatePicker';

interface WagesListViewProps {
  wagePayments: WagePayment[];
  wageCategories?: WageCategory[];
  onSaveWagePayment: (wage: Partial<WagePayment>) => Promise<WagePayment>;
  onDeleteWagePayment: (id: string) => Promise<void>;
  onSaveWageCategory?: (cat: Partial<WageCategory>) => Promise<WageCategory>;
  onDeleteWageCategory?: (id: string) => Promise<void>;
}

// Suggested starting point shown when no category exists yet
const EXAMPLE_WAGE_CATEGORIES = [
  { name: 'حقوق نیروی پذیرش', percentage: 20 },
  { name: 'حقوق مدیریت', percentage: 15 },
  { name: 'حقوق سایر', percentage: 5 }
];

export function WagesListView({
  wagePayments,
  wageCategories = [],
  onSaveWagePayment,
  onDeleteWagePayment,
  onSaveWageCategory,
  onDeleteWageCategory
}: WagesListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL'); // ALL | NONE | category id
  const [editingCategory, setEditingCategory] = useState<Partial<WageCategory> | null>(null);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWage, setEditingWage] = useState<Partial<WagePayment>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const filteredWages = wagePayments.filter((w) => {
    const q = searchQuery.toLowerCase().trim();
    const knownCategory = !!w.categoryId && wageCategories.some((c) => c.id === w.categoryId);
    if (categoryFilter === 'NONE' && knownCategory) return false;
    if (categoryFilter !== 'ALL' && categoryFilter !== 'NONE' && w.categoryId !== categoryFilter) return false;
    return (
      w.employeeName.toLowerCase().includes(q) ||
      (w.categoryName && w.categoryName.toLowerCase().includes(q)) ||
      w.role.toLowerCase().includes(q) ||
      (w.period && w.period.toLowerCase().includes(q)) ||
      (w.notes && w.notes.toLowerCase().includes(q))
    );
  });

  const totalPayroll = wagePayments.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const paidByCategory = sumWagesByCategory(wageCategories, wagePayments);
  const totalWagePercent = wagePercentageOf(wageCategories, 0);

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory || !onSaveWageCategory) return;
    if (!editingCategory.name?.trim()) {
      alert('نام دسته‌بندی را وارد کنید.');
      return;
    }
    const pct = Number(editingCategory.percentage);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      alert('درصد باید عددی بین ۰ تا ۱۰۰ باشد.');
      return;
    }
    try {
      setIsSavingCategory(true);
      await onSaveWageCategory({ ...editingCategory, percentage: pct });
      setEditingCategory(null);
    } catch (err) {
      console.error('Error saving wage category:', err);
      alert('خطا در ذخیره دسته‌بندی.');
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: WageCategory) => {
    if (!onDeleteWageCategory) return;
    const used = wagePayments.filter((w) => w.categoryId === cat.id).length;
    const warn = used > 0 ? `\n${used} سند پرداخت با این دسته ثبت شده؛ اسناد حذف نمی‌شوند ولی «بدون دسته‌بندی» می‌شوند.` : '';
    if (!confirm(`دسته‌بندی «${cat.name}» حذف شود؟${warn}`)) return;
    try {
      await onDeleteWageCategory(cat.id);
      if (categoryFilter === cat.id) setCategoryFilter('ALL');
    } catch (err) {
      console.error('Error deleting wage category:', err);
      alert('خطا در حذف دسته‌بندی.');
    }
  };

  const handleAddExamples = async () => {
    if (!onSaveWageCategory) return;
    try {
      setIsSavingCategory(true);
      for (const ex of EXAMPLE_WAGE_CATEGORIES) {
        await onSaveWageCategory({ name: ex.name, percentage: ex.percentage });
      }
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleOpenNewWage = () => {
    const PERSIAN_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
    const jDate = getCurrentJalaliDate().split('/');
    const currentMonthIdx = parseInt(jDate[1], 10) - 1;
    const currentPeriod = `${PERSIAN_MONTHS[currentMonthIdx] || 'ماه جاری'} ${jDate[0]}`;

    setEditingWage({
      categoryId: '',
      employeeName: '',
      role: 'سرپرست پذیرش و خدمات',
      phone: '',
      date: getCurrentJalaliDate(),
      amount: 0,
      type: 'SALARY',
      paymentMethod: 'CARD_TO_CARD',
      referenceNumber: '',
      period: currentPeriod,
      notes: '',
      paid: true
    });
    setIsModalOpen(true);
  };

  const handleOpenEditWage = (wage: WagePayment) => {
    setEditingWage({ ...wage });
    setIsModalOpen(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWage.employeeName?.trim() || !editingWage.amount || editingWage.amount <= 0) {
      alert('لطفاً نام همکار و مبلغ دستمزد را به درستی وارد کنید.');
      return;
    }
    try {
      setIsSaving(true);
      await onSaveWagePayment(editingWage);
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving wage:', err);
      alert('خطا در ذخیره سند دستمزد. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (wage: WagePayment) => {
    if (!confirm(`آیا از حذف سند دستمزد "${wage.employeeName}" به مبلغ ${formatPersianPrice(wage.amount)} تومان اطمینان دارید؟`)) {
      return;
    }
    try {
      setDeletingId(wage.id);
      await onDeleteWagePayment(wage.id);
    } catch (err) {
      console.error('Error deleting wage:', err);
      alert('خطا در حذف سند دستمزد');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
      
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-amber-950 flex items-center gap-2">
            <Banknote className="w-6 h-6 text-amber-800" />
            ثبت و مدیریت پرداخت دستمزد و حقوق پرسنل
          </h2>
          <p className="text-xs text-amber-900/70 mt-1">
            ثبت اسناد حقوق ماهانه، دستمزد ساعتی، پاداش، انعام و مساعده همکاران اقامتگاه
          </p>
        </div>

        <button
          onClick={handleOpenNewWage}
          className="flex items-center gap-2 bg-amber-800 hover:bg-amber-900 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer self-start md:self-auto"
        >
          <Plus className="w-4 h-4 text-amber-300" />
          <span>ثبت پرداخت دستمزد جدید</span>
        </button>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-amber-900/15 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500">مجموع کل دستمزدهای پرداختی</span>
            <p className="text-2xl font-black text-slate-900 font-mono mt-1">
              {formatPersianPrice(totalPayroll)} <span className="text-xs font-normal">تومان</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center">
            <Banknote className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-amber-900/15 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500">تعداد پرداخت‌های ثبت شده</span>
            <p className="text-2xl font-black text-slate-900 mt-1">
              {wagePayments.length} <span className="text-xs font-normal">سند</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-amber-900/15 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-slate-500">وضعیت در تراز مالی</span>
            <p className="text-sm font-bold text-amber-900 mt-1">
              کسر خودکار از سرجمع هزینه‌های اقامتگاه
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Wage categories: every category sits under the "حقوق و دستمزد" budget row */}
      <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-black text-amber-950 flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-800" />
              دسته‌بندی حقوق و دستمزد و سهم هر دسته از درآمد
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">
              درصد هر دسته از درآمد مشمول بودجه کنار گذاشته می‌شود. جمع درصدها همان سقف ردیف «حقوق و دستمزد» در بودجه است.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {wageCategories.length > 0 && (
              <span
                className={`text-[11px] font-black px-2.5 py-1 rounded-lg border ${
                  totalWagePercent > 100
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                جمع درصدها: {totalWagePercent}٪
              </span>
            )}
            {onSaveWageCategory && (
              <button
                type="button"
                onClick={() => setEditingCategory({ name: '', percentage: 0, description: '' })}
                className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-300" />
                <span>دسته‌بندی جدید</span>
              </button>
            )}
          </div>
        </div>

        {wageCategories.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 flex flex-col items-center gap-3">
            <p>
              هنوز دسته‌بندی تعریف نشده است. تا آن زمان ردیف «حقوق و دستمزد» در بودجه همان درصد ثابت تنظیمات را استفاده می‌کند.
            </p>
            {onSaveWageCategory && (
              <button
                type="button"
                onClick={handleAddExamples}
                disabled={isSavingCategory}
                className="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 font-bold hover:bg-amber-100 cursor-pointer disabled:opacity-50"
              >
                افزودن دسته‌های نمونه (پذیرش ۲۰٪ ، مدیریت ۱۵٪ ، سایر ۵٪)
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
            {wageCategories.map((cat) => {
              const paid = paidByCategory[cat.id] || 0;
              const share = totalPayroll > 0 ? Math.round((paid / totalPayroll) * 100) : 0;
              return (
                <div key={cat.id} className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50/60 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900 truncate">{cat.name}</p>
                      {cat.description && <p className="text-[11px] text-slate-500 mt-0.5">{cat.description}</p>}
                    </div>
                    <span className="shrink-0 text-xs font-black font-mono bg-amber-100 text-amber-900 px-2 py-1 rounded-lg">
                      {cat.percentage}٪
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 flex items-center justify-between">
                    <span>پرداخت‌شده تاکنون</span>
                    <span className="font-mono font-bold text-slate-800">
                      {formatPersianPrice(paid)} تومان {totalPayroll > 0 && <span className="text-slate-400">({share}٪ از کل)</span>}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-200">
                    {onSaveWageCategory && (
                      <button
                        type="button"
                        onClick={() => setEditingCategory({ ...cat })}
                        className="p-1.5 text-slate-500 hover:text-amber-800 hover:bg-amber-100 rounded-lg cursor-pointer"
                        title="ویرایش دسته‌بندی"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onDeleteWageCategory && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="حذف دسته‌بندی"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {(paidByCategory[''] || 0) > 0 && (
              <div className="border border-dashed border-slate-300 rounded-2xl p-3.5 flex flex-col gap-1 text-[11px] text-slate-600">
                <p className="text-sm font-black text-slate-700">بدون دسته‌بندی</p>
                <div className="flex items-center justify-between">
                  <span>پرداخت‌شده تاکنون</span>
                  <span className="font-mono font-bold text-slate-800">{formatPersianPrice(paidByCategory[''])} تومان</span>
                </div>
                <p className="text-slate-400">این پرداخت‌ها در جمع حقوق حساب می‌شوند ولی سقف درصدی ندارند.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-amber-900/15 shadow-xs flex items-center justify-between gap-4">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="جستجوی نام پرسنل، سمت، دوره یا توضیحات دستمزد..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden bg-slate-50/50"
          />
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
        </div>
        {wageCategories.length > 0 && (
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="p-2 border border-slate-300 rounded-xl text-xs bg-white font-semibold focus:ring-2 focus:ring-amber-700 outline-hidden"
          >
            <option value="ALL">همه دسته‌ها</option>
            {wageCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="NONE">بدون دسته‌بندی</option>
          </select>
        )}
      </div>

      {/* Wages Table */}
      <div className="bg-white rounded-2xl border border-amber-900/15 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-amber-200 border-b border-slate-800">
                <th className="py-3 px-3">نام پرسنل</th>
                <th className="py-3 px-3">دسته‌بندی</th>
                <th className="py-3 px-3">سمت و جایگاه</th>
                <th className="py-3 px-3">نوع پرداخت</th>
                <th className="py-3 px-3">دوره / بابت</th>
                <th className="py-3 px-3">تاریخ پرداخت</th>
                <th className="py-3 px-3">شیوه پرداخت</th>
                <th className="py-3 px-3">شماره پیگیری</th>
                <th className="py-3 px-3">مبلغ پرداختی</th>
                <th className="py-3 px-3 text-center">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredWages.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400 font-medium">
                    تاکنون هیچ سند پرداخت دستمزدی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                filteredWages.map((w) => (
                  <tr key={w.id} className="hover:bg-amber-50/40 transition-colors">
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {w.employeeName}
                    </td>

                    <td className="py-3 px-3">
                      {w.categoryId && wageCategories.some((c) => c.id === w.categoryId) ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-800">
                          {wageCategories.find((c) => c.id === w.categoryId)?.name}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-slate-700">
                      {w.role}
                    </td>

                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800">
                        {w.type === 'SALARY'
                          ? 'حقوق ماهانه'
                          : w.type === 'HOURLY'
                          ? 'دستمزد ساعتی/روزمزد'
                          : w.type === 'BONUS'
                          ? 'پاداش و عیدی'
                          : w.type === 'OVERTIME'
                          ? 'اضافه‌کاری'
                          : 'مساعده'}
                      </span>
                    </td>

                    <td className="py-3 px-3 font-medium text-slate-600">
                      {w.period || '-'}
                    </td>

                    <td className="py-3 px-3 font-bold text-slate-800">
                      {formatPersianDate(w.date)}
                    </td>

                    <td className="py-3 px-3 text-slate-700">
                      {w.paymentMethod === 'CARD_TO_CARD'
                        ? 'کارت‌به‌کارت'
                        : w.paymentMethod === 'CASH'
                        ? 'نقدی'
                        : 'چک'}
                    </td>

                    <td className="py-3 px-3 font-mono text-slate-500">
                      {w.referenceNumber || '-'}
                    </td>

                    <td className="py-3 px-3 font-mono font-black text-slate-900">
                      {formatPersianPrice(w.amount)} <span className="text-[10px] font-normal">تومان</span>
                    </td>

                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => handleOpenEditWage(w)}
                          className="p-1.5 text-slate-500 hover:text-amber-800 hover:bg-amber-100 rounded-lg transition-all cursor-pointer"
                          title="ویرایش سند دستمزد"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(w)}
                          disabled={deletingId === w.id}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer disabled:opacity-50"
                          title="حذف سند"
                        >
                          {deletingId === w.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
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

      {/* New Wage Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-amber-900/20 flex flex-col gap-5 text-right">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingWage.id ? 'ویرایش سند پرداخت دستمزد و حقوق' : 'ثبت سند پرداخت دستمزد و حقوق پرسنل'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نام پرسنل / کارمند *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: علی اکبری"
                    value={editingWage.employeeName || ''}
                    onChange={(e) => setEditingWage({ ...editingWage, employeeName: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">سمت / شغل</label>
                  <input
                    type="text"
                    placeholder="مثال: سرآشپز، راهنمای محلی"
                    value={editingWage.role || ''}
                    onChange={(e) => setEditingWage({ ...editingWage, role: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>
              </div>

              {wageCategories.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">دسته‌بندی حقوق (برای محاسبه سهم از درآمد)</label>
                  <select
                    value={editingWage.categoryId || ''}
                    onChange={(e) => setEditingWage({ ...editingWage, categoryId: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-amber-700 outline-hidden font-semibold"
                  >
                    <option value="">بدون دسته‌بندی</option>
                    {wageCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.percentage}٪)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نوع پرداخت</label>
                  <select
                    value={editingWage.type}
                    onChange={(e) => setEditingWage({ ...editingWage, type: e.target.value as any })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-amber-700 outline-hidden font-semibold"
                  >
                    <option value="SALARY">حقوق ماهانه</option>
                    <option value="HOURLY">دستمزد روزمزد / ساعتی</option>
                    <option value="BONUS">پاداش و عیدی</option>
                    <option value="OVERTIME">اضافه‌کاری</option>
                    <option value="ADVANCE">مساعده</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">دوره مربوطه</label>
                  <input
                    type="text"
                    placeholder="مثال: مرداد ۱۴۰۳"
                    value={editingWage.period || ''}
                    onChange={(e) => setEditingWage({ ...editingWage, period: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">مبلغ پرداختی (تومان) *</label>
                  <input
                    type="number"
                    required
                    placeholder="مبلغ به تومان"
                    value={editingWage.amount || ''}
                    onChange={(e) => setEditingWage({ ...editingWage, amount: Number(e.target.value) })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">تاریخ پرداخت *</label>
                  <PersianDatePicker
                    value={editingWage.date || ''}
                    onChange={(newD) => setEditingWage({ ...editingWage, date: newD })}
                    placeholder="انتخاب تاریخ پرداخت..."
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شیوه پرداخت</label>
                  <select
                    value={editingWage.paymentMethod}
                    onChange={(e) => setEditingWage({ ...editingWage, paymentMethod: e.target.value as any })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-amber-700 outline-hidden"
                  >
                    <option value="CARD_TO_CARD">کارت‌به‌کارت / انتقال شبا</option>
                    <option value="CASH">نقدی</option>
                    <option value="CHEQUE">چک</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">شماره پیگیری فیش</label>
                  <input
                    type="text"
                    placeholder="اختیاری"
                    value={editingWage.referenceNumber || ''}
                    onChange={(e) => setEditingWage({ ...editingWage, referenceNumber: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-amber-700 outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">توضیحات و یادداشت</label>
                <input
                  type="text"
                  placeholder="اختیاری"
                  value={editingWage.notes || ''}
                  onChange={(e) => setEditingWage({ ...editingWage, notes: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 bg-amber-800 hover:bg-amber-900 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  ) : (
                    <Check className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{editingWage.id ? 'به‌روزرسانی سند دستمزد' : 'ذخیره سند دستمزد'}</span>
                </button>
              </div>
            </form>

          </div>
        </div>
      )}


      {/* Wage category modal */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveCategory}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-amber-900/20 flex flex-col gap-4 text-right"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingCategory.id ? 'ویرایش دسته‌بندی حقوق' : 'دسته‌بندی جدید حقوق و دستمزد'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">نام دسته‌بندی *</label>
              <input
                type="text"
                required
                autoFocus
                placeholder="مثال: حقوق نیروی پذیرش"
                value={editingCategory.name || ''}
                onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">درصد سهم از درآمد مشمول بودجه (٪) *</label>
              <input
                type="number"
                required
                min="0"
                max="100"
                step="0.5"
                value={editingCategory.percentage ?? ''}
                onChange={(e) =>
                  setEditingCategory({ ...editingCategory, percentage: e.target.value === '' ? undefined : Number(e.target.value) })
                }
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-amber-700 outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">توضیحات</label>
              <input
                type="text"
                value={editingCategory.description || ''}
                onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={isSavingCategory}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-800 hover:bg-amber-900 text-white cursor-pointer disabled:opacity-50"
              >
                {isSavingCategory ? 'در حال ذخیره...' : 'ذخیره دسته‌بندی'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
