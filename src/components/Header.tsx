import React, { useState, useEffect, useRef } from 'react';
import { ActiveTab, LodgeSettings, Cheque } from '../types';
import {
  FileText,
  ShoppingBag,
  List,
  BarChart3,
  Settings,
  PlusCircle,
  Download,
  Building2,
  Menu,
  X,
  CreditCard,
  Users,
  Banknote,
  Calculator,
  BellRing,
  Calendar,
  ChevronDown,
  Sparkles,
  ArrowRight,
  TrendingUp,
  FolderOpen,
  Award,
  Database,
  Info,
  HelpCircle,
  BedDouble,
  HeartHandshake
} from 'lucide-react';
import { getChequeAlarmStatus, formatPersianDate, getCurrentJalaliDate } from '../utils/persianDate';
import { APP_INFO } from '../constants/appInfo';

export type HeaderReportSubTab = 'PROFIT_LOSS' | 'ROOMS_REPORT' | 'GUEST_ROOMS_REPORT';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  settings: LodgeSettings;
  cheques?: Cheque[];
  onOpenBackupRestore?: () => void;
  onOpenHelp?: () => void;
  onNavigateReport?: (subTab: HeaderReportSubTab) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  settings,
  cheques = [],
  onOpenBackupRestore,
  onOpenHelp,
  onNavigateReport
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const customerTitle = settings.customerTitle || 'مهمان';
  const alarmDays = settings.chequeAlarmDays ?? 2;

  // Calculate active due cheques for alarm badge
  const dueChequesCount = cheques.filter((c) => {
    if (c.status !== 'PENDING') return false;
    const alarm = getChequeAlarmStatus(c.dueDate, alarmDays);
    return alarm.isAlarm || alarm.isPast;
  }).length;

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstallable(false);
    }
    setDeferredPrompt(null);
  };

  const menuCategories = [
    {
      id: 'sales_group',
      title: 'فروش',
      icon: ShoppingBag,
      subItems: [
        {
          id: 'new_sales_invoice' as ActiveTab,
          label: 'فاکتور فروش جدید',
          icon: PlusCircle,
          highlight: true
        },
        {
          id: 'sales_invoices_list' as ActiveTab,
          label: 'لیست فاکتورهای فروش',
          icon: FileText
        }
      ]
    },
    {
      id: 'guests_group',
      title: `${customerTitle}‌ها`,
      icon: Users,
      subItems: [
        {
          id: 'guests_list' as ActiveTab,
          label: `فهرست و پروفایل ${customerTitle}‌ها`,
          icon: Users
        },
        {
          id: 'customer_club' as ActiveTab,
          label: 'باشگاه مشتریان و پیام‌رسانی',
          icon: HeartHandshake
        }
      ]
    },
    {
      id: 'purchase_group',
      title: 'خرید و هزینه',
      icon: CreditCard,
      subItems: [
        {
          id: 'new_purchase_invoice' as ActiveTab,
          label: 'فاکتور خرید جدید',
          icon: PlusCircle
        },
        {
          id: 'purchase_invoices_list' as ActiveTab,
          label: 'لیست فاکتورهای خرید',
          icon: CreditCard
        },
        {
          id: 'wages_list' as ActiveTab,
          label: 'حقوق و دستمزد',
          icon: Banknote
        },
        {
          id: 'investor_payouts' as ActiveTab,
          label: 'سود سرمایه‌گذاران',
          icon: Award
        }
      ]
    },
    {
      id: 'treasury_group',
      title: 'مالی',
      icon: Calculator,
      badge: dueChequesCount > 0 ? dueChequesCount : undefined,
      subItems: [
        {
          id: 'cheques_list' as ActiveTab,
          label: 'مدیریت چک‌ها',
          icon: CreditCard,
          badge: dueChequesCount > 0 ? dueChequesCount : undefined
        },
        {
          id: 'budget_investor' as ActiveTab,
          label: 'بودجه مصوب',
          icon: Calculator
        }
      ]
    },
    {
      id: 'reports_group',
      title: 'گزارش‌ها',
      icon: BarChart3,
      subItems: [
        {
          id: 'report_profit_loss' as any,
          label: 'گزارش‌های مالی و سود و زیان',
          icon: BarChart3,
          reportSubTab: 'PROFIT_LOSS' as HeaderReportSubTab
        },
        {
          id: 'report_rooms' as any,
          label: 'گزارش اتاق‌ها و اقامت',
          icon: BedDouble,
          reportSubTab: 'ROOMS_REPORT' as HeaderReportSubTab
        },
        {
          id: 'report_guest_rooms' as any,
          label: `اتاق‌های ${customerTitle}‌ها`,
          icon: Users,
          reportSubTab: 'GUEST_ROOMS_REPORT' as HeaderReportSubTab
        }
      ]
    },
    {
      id: 'system_group',
      title: 'پایه و تنظیمات',
      icon: FolderOpen,
      subItems: [
        {
          id: 'items_catalog' as ActiveTab,
          label: 'کالا و خدمات',
          icon: List
        },
        {
          id: 'settings' as ActiveTab,
          label: 'تنظیمات',
          icon: Settings
        },
        {
          id: 'backup_restore' as any,
          label: 'پشتیبان‌گیری و بازیابی',
          icon: Database,
          highlight: true
        },
        {
          id: 'help_modal' as any,
          label: 'راهنمای برنامه',
          icon: HelpCircle
        },
        {
          id: 'about' as ActiveTab,
          label: 'معرفی برنامه',
          icon: Info
        }
      ]
    }
  ];

  // Helper to check if a main menu group is currently active
  const isGroupActive = (category: typeof menuCategories[0]) => {
    if (
      category.id === 'guests_group' &&
      (activeTab === 'guests_list' || activeTab === 'guest_profiles' || activeTab === 'customer_club')
    ) {
      return true;
    }
    if (category.id === 'reports_group' && activeTab === 'reports') {
      return true;
    }
    return category.subItems.some((sub) => sub.id === activeTab);
  };

  const handleSelectTab = (tab: ActiveTab | string, reportSubTab?: HeaderReportSubTab) => {
    if (reportSubTab) {
      if (onNavigateReport) {
        onNavigateReport(reportSubTab);
      } else {
        setActiveTab('reports');
      }
      setOpenDropdown(null);
      setMobileMenuOpen(false);
      return;
    }
    if (tab === 'backup_restore') {
      if (onOpenBackupRestore) onOpenBackupRestore();
      setOpenDropdown(null);
      setMobileMenuOpen(false);
      return;
    }
    if (tab === 'help_modal') {
      if (onOpenHelp) onOpenHelp();
      setOpenDropdown(null);
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab as ActiveTab);
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="bg-white/95 border-b border-slate-200 sticky top-0 z-40 no-print backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            
            {/* Brand Logo & Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              {settings.lodgeLogo ? (
                <img
                  src={settings.lodgeLogo}
                  alt={settings.lodgeName}
                  className="w-8 h-8 rounded-lg object-cover border border-amber-900/20 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-amber-800 text-amber-200 flex items-center justify-center font-bold shrink-0">
                  <Building2 className="w-4 h-4 text-amber-200" />
                </div>
              )}
              <h1 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                {settings.lodgeName || 'اقامتگاه بوم‌گردی خانه برزک'}
              </h1>
            </div>

            {/* Desktop Structured Main Menus with Dropdowns */}
            <nav ref={dropdownRef} className="hidden md:flex items-center gap-1">
              {menuCategories.map((cat) => {
                const CatIcon = cat.icon;
                const active = isGroupActive(cat);
                const isOpen = openDropdown === cat.id;

                if ((cat as any).directTab) {
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectTab((cat as any).directTab)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-800 text-white'
                          : 'text-slate-700 hover:text-amber-950 hover:bg-amber-50'
                      }`}
                    >
                      <CatIcon className={`w-3.5 h-3.5 ${active ? 'text-amber-200' : 'text-slate-400'}`} />
                      <span>{cat.title}</span>
                    </button>
                  );
                }

                return (
                  <div key={cat.id} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(isOpen ? null : cat.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-800 text-white'
                          : 'text-slate-700 hover:text-amber-950 hover:bg-amber-50'
                      }`}
                    >
                      <CatIcon className={`w-3.5 h-3.5 ${active ? 'text-amber-200' : 'text-slate-400'}`} />
                      <span>{cat.title}</span>
                      {cat.badge !== undefined && (
                        <span className="bg-rose-600 text-white text-[10px] font-mono font-bold px-1.5 rounded-md leading-4">
                          {cat.badge}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3 h-3 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''} ${
                          active ? 'text-amber-200' : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {/* Dropdown Menu Window */}
                    {isOpen && (
                      <div className="absolute top-full right-0 mt-1.5 w-52 bg-white rounded-xl shadow-lg border border-slate-200 p-1.5 z-50 text-right">
                        <div className="space-y-0.5">
                          {cat.subItems.map((sub) => {
                            const SubIcon = sub.icon;
                            const isSubActive = activeTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => handleSelectTab(sub.id, (sub as any).reportSubTab)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-right transition-colors cursor-pointer ${
                                  isSubActive
                                    ? 'bg-amber-100/80 text-amber-950 font-black'
                                    : 'hover:bg-slate-50 text-slate-700 font-semibold'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isSubActive ? 'text-amber-800' : 'text-slate-400'}`} />
                                  <span className="text-xs truncate">{sub.label}</span>
                                </div>
                                {sub.badge !== undefined && (
                                  <span className="bg-rose-600 text-white text-[10px] font-mono font-bold px-1.5 rounded-md leading-4">
                                    {sub.badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            {/* Header Right Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              
              {/* Cheque Due Alarm Bell (Direct Click) */}
              {dueChequesCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('cheques_list')}
                  className="flex items-center gap-1 bg-rose-50 border border-rose-200 text-rose-700 px-2 py-1.5 rounded-lg text-xs font-bold hover:bg-rose-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title={`${dueChequesCount} چک در آستانه سررسید`}
                >
                  <BellRing className="w-3.5 h-3.5 text-rose-600" />
                  <span className="bg-rose-600 text-white text-[10px] px-1.5 rounded-md font-mono font-bold leading-4">
                    {dueChequesCount}
                  </span>
                </button>
              )}

              {/* Jalali Date & Version Badge */}
              <div className="hidden lg:flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 whitespace-nowrap shrink-0">
                <Calendar className="w-3.5 h-3.5 text-amber-800" />
                <span>{formatPersianDate(getCurrentJalaliDate())}</span>
                <span className="h-3.5 w-px bg-slate-200 mx-0.5" />
                <button
                  type="button"
                  onClick={() => handleSelectTab('about')}
                  className="text-[11px] font-mono font-bold text-amber-900 hover:text-amber-700 transition-colors cursor-pointer dir-ltr"
                  title="معرفی برنامه و مشخصات نسخه"
                >
                  v{APP_INFO.version}
                </button>
              </div>

              {/* Database Backup & Restore */}
              {onOpenBackupRestore && (
                <button
                  type="button"
                  onClick={onOpenBackupRestore}
                  className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="پشتیبان‌گیری و بازیابی"
                >
                  <Database className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">پشتیبان</span>
                </button>
              )}

              {/* PWA Install */}
              {isInstallable && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="نصب برنامه"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">نصب</span>
                </button>
              )}

              {/* Mobile Drawer Trigger */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="منو"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>

          </div>
        </div>

        {/* Mobile Full Categorized Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-slate-50 border-b border-amber-900/20 px-3 pt-3 pb-6 max-h-[80vh] overflow-y-auto shadow-2xl animate-in slide-in-from-top duration-200">
            <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-500">منوی بخش‌های نرم‌افزار</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md">
                  {formatPersianDate(getCurrentJalaliDate())}
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectTab('about')}
                  className="text-[11px] font-mono font-bold text-slate-700 bg-slate-200/80 px-1.5 py-0.5 rounded-md dir-ltr cursor-pointer"
                  title="معرفی برنامه"
                >
                  v{APP_INFO.version}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {menuCategories.map((cat) => {
                const CatIcon = cat.icon;
                return (
                  <div key={cat.id} className="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-2xs">
                    <div className="flex items-center gap-2 px-2 py-1 mb-1.5 text-xs font-bold text-amber-900 border-b border-slate-100">
                      <CatIcon className="w-4 h-4 text-amber-800" />
                      <span>{cat.title}</span>
                      {cat.badge !== undefined && (
                        <span className="mr-auto bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
                          {cat.badge} چک
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {cat.subItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = activeTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleSelectTab(sub.id, (sub as any).reportSubTab)}
                            className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                              isSubActive
                                ? 'bg-amber-800 text-white shadow-xs'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <SubIcon className={`w-4 h-4 ${isSubActive ? 'text-amber-300' : 'text-slate-500'}`} />
                              <span>{sub.label}</span>
                            </div>
                            {sub.badge !== undefined && (
                              <span className="bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
                                {sub.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* ZIP Download in Mobile Drawer */}
              <div className="pt-2">
                <a
                  href="/api/download-zip"
                  download="factor-application.zip"
                  className="w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-bold text-amber-950 bg-amber-100/70 hover:bg-amber-100 border border-amber-300 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Download className="w-4 h-4 text-amber-800" />
                    <span>دانلود سورس‌کد کامل پروژه (ZIP)</span>
                  </div>
                  <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-2 py-0.5 rounded-md">ZIP</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/98 border-t border-amber-900/15 z-40 shadow-2xl backdrop-blur-lg px-2 py-1.5 no-print">
        <div className="flex items-center justify-around">
          
          {/* 1. Sales */}
          <button
            type="button"
            onClick={() => handleSelectTab('sales_invoices_list')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'sales_invoices_list'
                ? 'text-amber-800 font-black'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">فروش</span>
          </button>

          {/* 2. Purchases */}
          <button
            type="button"
            onClick={() => handleSelectTab('purchase_invoices_list')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'purchase_invoices_list' || activeTab === 'new_purchase_invoice' || activeTab === 'wages_list'
                ? 'text-amber-800 font-black'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <CreditCard className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">خرید</span>
          </button>

          {/* 3. Center Action Button: + New Invoice */}
          <div className="relative -top-4">
            <button
              type="button"
              onClick={() => handleSelectTab('new_sales_invoice')}
              className="w-12 h-12 rounded-full bg-gradient-to-tr from-amber-800 to-amber-600 text-white flex items-center justify-center shadow-lg border-2 border-white hover:scale-105 active:scale-95 transition-all cursor-pointer"
              title="صدور فاکتور جدید"
            >
              <PlusCircle className="w-6 h-6 text-amber-200" />
            </button>
          </div>

          {/* 4. Cheques & Treasury */}
          <button
            type="button"
            onClick={() => handleSelectTab('cheques_list')}
            className={`relative flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'cheques_list' || activeTab === 'budget_investor'
                ? 'text-amber-800 font-black'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calculator className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">مالی و چک</span>
            {dueChequesCount > 0 && (
              <span className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full bg-rose-600 ring-2 ring-white" />
            )}
          </button>

          {/* 5. Full Menu */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
              mobileMenuOpen || activeTab === 'guest_profiles' || activeTab === 'guests_list' || activeTab === 'customer_club' || activeTab === 'items_catalog' || activeTab === 'reports' || activeTab === 'settings' || activeTab === 'about'
                ? 'text-amber-800 font-black'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">سایر منوها</span>
          </button>

        </div>
      </nav>
    </>
  );
};
