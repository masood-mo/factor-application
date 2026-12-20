import React from 'react';
import { ActiveTab, Cheque, LodgeSettings } from '../types';
import {
  Plus,
  FileText,
  ShoppingBag,
  Users,
  BarChart3,
  Tag,
  CreditCard,
  Calculator,
  Banknote,
  HeartHandshake,
} from 'lucide-react';
import { getChequeAlarmStatus } from '../utils/persianDate';

interface QuickAccessBarProps {
  activeTab: ActiveTab;
  settings: LodgeSettings;
  cheques?: Cheque[];
  onNavigate: (tab: ActiveTab, options?: { fresh?: boolean }) => void;
}

export const QuickAccessBar: React.FC<QuickAccessBarProps> = ({
  activeTab,
  settings,
  cheques = [],
  onNavigate,
}) => {
  const customerTitle = settings.customerTitle || 'مهمان';
  const alarmDays = settings.chequeAlarmDays ?? 2;

  const dueChequesCount = cheques.filter((c) => {
    if (c.status !== 'PENDING') return false;
    const alarm = getChequeAlarmStatus(c.dueDate, alarmDays);
    return alarm.isAlarm || alarm.isPast;
  }).length;

  const shortcuts: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    variant?: 'sales' | 'purchase' | 'default';
    fresh?: boolean;
    badge?: number;
  }[] = [
    {
      id: 'new_sales_invoice',
      label: 'فاکتور فروش',
      icon: Plus,
      variant: 'sales',
      fresh: true,
    },
    {
      id: 'new_purchase_invoice',
      label: 'فاکتور خرید',
      icon: Plus,
      variant: 'purchase',
      fresh: true,
    },
    {
      id: 'sales_invoices_list',
      label: 'لیست فروش',
      icon: FileText,
    },
    {
      id: 'purchase_invoices_list',
      label: 'لیست خرید',
      icon: ShoppingBag,
    },
    {
      id: 'guests_list',
      label: `${customerTitle}‌ها`,
      icon: Users,
    },
    {
      id: 'customer_club',
      label: 'باشگاه',
      icon: HeartHandshake,
    },
    {
      id: 'items_catalog',
      label: 'کالا و خدمات',
      icon: Tag,
    },
    {
      id: 'reports',
      label: 'گزارش‌ها',
      icon: BarChart3,
    },
    {
      id: 'cheques_list',
      label: 'چک‌ها',
      icon: CreditCard,
      badge: dueChequesCount > 0 ? dueChequesCount : undefined,
    },
    {
      id: 'wages_list',
      label: 'دستمزد',
      icon: Banknote,
    },
    {
      id: 'budget_investor',
      label: 'بودجه',
      icon: Calculator,
    },
  ];

  return (
    <div className="bg-white border-b border-slate-200/80 no-print">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-1.5 py-2 overflow-x-auto scrollbar-none">
          <span className="text-[11px] font-bold text-slate-400 pl-1.5 shrink-0 hidden sm:inline">
            دسترسی سریع:
          </span>
          {shortcuts.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeTab === item.id ||
              (item.id === 'guests_list' && activeTab === 'guest_profiles');

            let styleClass =
              'bg-slate-50 hover:bg-amber-50 text-slate-700 hover:text-amber-950 border-slate-200/80';

            if (item.variant === 'sales') {
              styleClass = isActive
                ? 'bg-amber-800 text-white border-amber-800'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200';
            } else if (item.variant === 'purchase') {
              styleClass = isActive
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200';
            } else if (isActive) {
              styleClass = 'bg-slate-900 text-white border-slate-900';
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id, { fresh: item.fresh })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${styleClass}`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="bg-rose-600 text-white text-[10px] font-mono font-bold px-1.5 rounded-md leading-4">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
