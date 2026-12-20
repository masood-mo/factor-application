import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ActiveTab,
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
  Investor,
  InvestorPayout,
  Vendor,
} from './types';
import {
  fetchSettings,
  saveSettings,
  fetchCategories,
  saveCategory,
  deleteCategory,
  fetchPurchaseCategories,
  savePurchaseCategory,
  deletePurchaseCategory,
  fetchItems,
  saveItem,
  deleteItem,
  fetchPurchaseItems,
  savePurchaseItem,
  deletePurchaseItem,
  fetchSalesInvoices,
  saveSalesInvoice,
  deleteSalesInvoice,
  toggleSalesInvoicePaid,
  fetchPurchaseInvoices,
  savePurchaseInvoice,
  deletePurchaseInvoice,
  togglePurchaseInvoicePaid,
  fetchGuests,
  getSyncStatus,
  saveGuest,
  deleteGuest,
  fetchWalletTransactions,
  recordWalletTransaction,
  fetchCheques,
  saveCheque,
  deleteCheque,
  updateChequeStatus,
  fetchWagePayments,
  fetchWageCategories,
  saveWageCategory,
  deleteWageCategory,
  saveWagePayment,
  deleteWagePayment,
  fetchInvestors,
  saveInvestor,
  deleteInvestor,
  fetchInvestorPayouts,
  saveInvestorPayout,
  deleteInvestorPayout,
  fetchVendors,
  saveVendor,
  DEFAULT_SETTINGS,
} from './services/dbService';
import { getCurrentJalaliDate } from './utils/persianDate';

import { Header, HeaderReportSubTab } from './components/Header';
import { QuickAccessBar } from './components/QuickAccessBar';
import { SettingsView } from './components/SettingsView';
import { ItemsCatalogView } from './components/ItemsCatalogView';
import { SalesInvoiceFormView } from './components/SalesInvoiceFormView';
import { PurchaseInvoiceFormView } from './components/PurchaseInvoiceFormView';
import { SalesInvoicesListView } from './components/SalesInvoicesListView';
import { PurchaseInvoicesListView } from './components/PurchaseInvoicesListView';
import { GuestsListView } from './components/GuestsListView';
import { CustomerClubView } from './components/CustomerClubView';
import { resolveInvoicesWithGuests } from './utils/guestSync';
import { resolveSalesInvoicesWithCatalog } from './utils/categorySync';
import { dedupeStrings } from './utils/crmHelpers';
import { ChequesListView } from './components/ChequesListView';
import { WagesListView } from './components/WagesListView';
import { InvestorPayoutsView } from './components/InvestorPayoutsView';
import { BudgetAndInvestorView } from './components/BudgetAndInvestorView';
import { ReportsView } from './components/ReportsView';
import { InvoicePrintModal } from './components/InvoicePrintModal';
import { PurchaseInvoicePrintModal } from './components/PurchaseInvoicePrintModal';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { AboutView } from './components/AboutView';
import { HelpModal } from './components/HelpModal';
import { HelpSectionId } from './constants/helpContent';
import { Loader2 } from 'lucide-react';

const TAB_HELP_MAP: Partial<Record<ActiveTab, HelpSectionId>> = {
  new_sales_invoice: 'sales_invoice_form',
  sales_invoices_list: 'sales_invoices_list',
  new_purchase_invoice: 'purchase_invoice_form',
  purchase_invoices_list: 'purchase_invoices_list',
  guests_list: 'guests',
  guest_profiles: 'guests',
  customer_club: 'customer_club',
  cheques_list: 'cheques',
  wages_list: 'wages',
  investor_payouts: 'investor_payouts',
  budget_investor: 'budget',
  items_catalog: 'catalog',
  purchase_items_catalog: 'catalog',
  reports: 'reports',
  settings: 'settings'
};

export default function App() {
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('new_sales_invoice');

  // App Data State
  const [settings, setSettings] = useState<LodgeSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [purchaseCategories, setPurchaseCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<Item[]>([]);
  const [catalogMode, setCatalogMode] = useState<'SALES' | 'PURCHASE'>('SALES');
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoice[]>([]);
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [cheques, setCheques] = useState<Cheque[]>([]);
  const [wagePayments, setWagePayments] = useState<WagePayment[]>([]);
  const [wageCategories, setWageCategories] = useState<WageCategory[]>([]);
  const [investors, setInvestors] = useState<Investor[]>([]);
  const [investorPayouts, setInvestorPayouts] = useState<InvestorPayout[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);

  // Data freshness / version indicators
  const [syncOk, setSyncOk] = useState<boolean | null>(null);
  const [newBuildAvailable, setNewBuildAvailable] = useState<boolean>(false);
  const lastSyncRef = useRef<number>(0);

  // Guest profile and catalog item categories are single sources of truth:
  // overlay both onto every sales invoice so profile or category edits immediately show up everywhere.
  const resolvedSalesInvoices = useMemo(
    () =>
      resolveSalesInvoicesWithCatalog(
        resolveInvoicesWithGuests(salesInvoices, guests),
        categories,
        items
      ),
    [salesInvoices, guests, categories, items]
  );

  // Edit / Print State
  const [editingSalesInvoice, setEditingSalesInvoice] = useState<SalesInvoice | null>(null);
  const [editingPurchaseInvoice, setEditingPurchaseInvoice] = useState<PurchaseInvoice | null>(null);
  const [printingSalesInvoice, setPrintingSalesInvoice] = useState<SalesInvoice | null>(null);
  const [printingPurchaseInvoice, setPrintingPurchaseInvoice] = useState<PurchaseInvoice | null>(null);
  const [isBackupRestoreOpen, setIsBackupRestoreOpen] = useState<boolean>(false);
  const [helpModalState, setHelpModalState] = useState<{ isOpen: boolean; section: HelpSectionId }>({
    isOpen: false,
    section: 'sales_invoice_form'
  });
  const [reportsSubTab, setReportsSubTab] = useState<HeaderReportSubTab>('PROFIT_LOSS');
  const [selectedGuestIdForClub, setSelectedGuestIdForClub] = useState<string | null>(null);

  const navigateToReport = (subTab: HeaderReportSubTab) => {
    setReportsSubTab(subTab);
    setEditingSalesInvoice(null);
    setEditingPurchaseInvoice(null);
    setActiveTab('reports');
  };

  const openHelp = (section?: HelpSectionId) => {
    setHelpModalState({
      isOpen: true,
      section: section || TAB_HELP_MAP[activeTab] || 'sales_invoice_form'
    });
  };

  // Universal Data Loader / Refresher
  const refreshAllData = async () => {
    try {
      const [st, cats, pcats, its, pits, sales, purchases, gst, wtxs, chq, wgs, invs, payouts, vnds, wcats] = await Promise.all([
        fetchSettings(),
        fetchCategories(),
        fetchPurchaseCategories(),
        fetchItems(),
        fetchPurchaseItems(),
        fetchSalesInvoices(),
        fetchPurchaseInvoices(),
        fetchGuests(),
        fetchWalletTransactions(),
        fetchCheques(),
        fetchWagePayments(),
        fetchInvestors(),
        fetchInvestorPayouts(),
        fetchVendors(),
        fetchWageCategories(),
      ]);

      setSettings(st);
      setCategories(cats);
      setPurchaseCategories(pcats);
      setItems(its);
      setPurchaseItems(pits);
      setSalesInvoices(sales);
      setPurchaseInvoices(purchases);
      setGuests(gst);
      setWalletTransactions(wtxs);
      setCheques(chq);
      setWagePayments(wgs);
      setInvestors(invs);
      setInvestorPayouts(payouts);
      setVendors(vnds);
      setWageCategories(wcats);
    } catch (err) {
      console.error('Error refreshing app data:', err);
    } finally {
      lastSyncRef.current = Date.now();
      setSyncOk(getSyncStatus().ok);
    }
  };

  // Detects a newer deployment: compares the script bundle this page runs with the one the server serves now
  const checkForNewBuild = async () => {
    try {
      const running = Array.from(document.scripts)
        .map((el) => el.src)
        .find((src) => /\/assets\/index-[^/]+\.js/.test(src));
      if (!running) return; // dev mode
      const res = await fetch('/', { cache: 'no-store' });
      const html = await res.text();
      const served = html.match(/\/assets\/index-[^"']+\.js/);
      if (served && !running.endsWith(served[0])) setNewBuildAvailable(true);
    } catch {
      // offline - nothing to compare
    }
  };

  // Fetch Initial Data
  useEffect(() => {
    async function loadInitial() {
      setLoading(true);
      try {
        await refreshAllData();
      } finally {
        setLoading(false);
      }
    }
    loadInitial();
  }, []);

  // A phone keeps the app open in the background for days: refresh when it comes back to the foreground
  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSyncRef.current < 30000) return; // at most every 30 s
      void refreshAllData();
      void checkForNewBuild();
    };
    void checkForNewBuild();
    document.addEventListener('visibilitychange', refreshIfStale);
    window.addEventListener('online', refreshIfStale);
    window.addEventListener('pageshow', refreshIfStale);
    return () => {
      document.removeEventListener('visibilitychange', refreshIfStale);
      window.removeEventListener('online', refreshIfStale);
      window.removeEventListener('pageshow', refreshIfStale);
    };
  }, []);

  // Update dynamic favicon if logo is configured (Requirement 1)
  useEffect(() => {
    if (settings.lodgeLogo) {
      let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.getElementsByTagName('head')[0].appendChild(link);
      }
      link.href = settings.lodgeLogo;
    }
  }, [settings.lodgeLogo]);

  // Handlers for Settings (non-destructive merge for rooms/tags/referral sources)
  const handleSaveSettings = async (newSettings: LodgeSettings) => {
    await saveSettings(newSettings);
    setSettings(newSettings);
  };

  const handleAddRoom = async (room: string) => {
    const trimmed = room.trim();
    if (!trimmed) return;
    const nextRooms = dedupeStrings([...(settings.rooms || []), trimmed]);
    if (nextRooms.length === (settings.rooms || []).length) return;
    const nextSettings = { ...settings, rooms: nextRooms };
    setSettings(nextSettings);
    await saveSettings(nextSettings);
  };

  const handleAddBehaviorTag = async (tag: string) => {
    const trimmed = tag.trim();
    if (!trimmed) return;
    const nextTags = dedupeStrings([...(settings.behaviorTags || []), trimmed]);
    if (nextTags.length === (settings.behaviorTags || []).length) return;
    const nextSettings = { ...settings, behaviorTags: nextTags };
    setSettings(nextSettings);
    await saveSettings(nextSettings);
  };

  const handleAddReferralSource = async (source: string) => {
    const trimmed = source.trim();
    if (!trimmed) return;
    const nextSources = dedupeStrings([...(settings.referralSources || []), trimmed]);
    if (nextSources.length === (settings.referralSources || []).length) return;
    const nextSettings = { ...settings, referralSources: nextSources };
    setSettings(nextSettings);
    await saveSettings(nextSettings);
  };

  // Handlers for Categories
  const handleSaveCategory = async (cat: Partial<Category>): Promise<Category> => {
    const saved = await saveCategory(cat);
    setCategories((prev) => {
      const idx = prev.findIndex((c) => c.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
    const [updated, updatedItems] = await Promise.all([fetchCategories(), fetchItems()]);
    setCategories([...updated]);
    setItems([...updatedItems]);
    return saved;
  };

  const handleDeleteCategory = async (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    await deleteCategory(id);
    const updated = await fetchCategories();
    setCategories([...updated]);
  };

  // Handlers for Purchase Categories
  const handleSavePurchaseCategory = async (cat: Partial<Category>): Promise<Category> => {
    const saved = await savePurchaseCategory(cat);
    const [updated, updatedItems, updatedPurchases] = await Promise.all([
      fetchPurchaseCategories(),
      fetchPurchaseItems(),
      fetchPurchaseInvoices(),
    ]);
    setPurchaseCategories([...updated]);
    setPurchaseItems([...updatedItems]);
    setPurchaseInvoices(updatedPurchases);
    return saved;
  };

  const handleDeletePurchaseCategory = async (id: string) => {
    setPurchaseCategories((prev) => prev.filter((c) => c.id !== id));
    await deletePurchaseCategory(id);
    const updated = await fetchPurchaseCategories();
    setPurchaseCategories([...updated]);
  };

  // Handlers for Items
  const handleSaveItem = async (it: Partial<Item>): Promise<Item> => {
    const saved = await saveItem(it);
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
    const [updated, updatedSales] = await Promise.all([fetchItems(), fetchSalesInvoices()]);
    setItems([...updated]);
    setSalesInvoices(updatedSales);
    return saved;
  };

  const handleDeleteItem = async (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await deleteItem(id);
    const updated = await fetchItems();
    setItems([...updated]);
  };

  // Handlers for Purchase Items
  const handleSavePurchaseItem = async (it: Partial<Item>): Promise<Item> => {
    const saved = await savePurchaseItem(it);
    const [updated, updatedPurchases] = await Promise.all([fetchPurchaseItems(), fetchPurchaseInvoices()]);
    setPurchaseItems([...updated]);
    setPurchaseInvoices(updatedPurchases);
    return saved;
  };

  const handleDeletePurchaseItem = async (id: string) => {
    setPurchaseItems((prev) => prev.filter((i) => i.id !== id));
    await deletePurchaseItem(id);
    const updated = await fetchPurchaseItems();
    setPurchaseItems([...updated]);
  };

  // Auto-Create Item from Sales Invoice (if user typed new item name)
  const handleAutoCreateItem = async (it: Partial<Item>): Promise<Item> => {
    const saved = await saveItem(it);
    const updated = await fetchItems();
    setItems(updated);
    return saved;
  };

  // Auto-Create Item from Purchase Invoice (if user typed new item name)
  const handleAutoCreatePurchaseItem = async (it: Partial<Item>): Promise<Item> => {
    const saved = await savePurchaseItem(it);
    const updated = await fetchPurchaseItems();
    setPurchaseItems(updated);
    return saved;
  };

  // Handlers for Sales Invoices
  const handleSaveSalesInvoice = async (inv: Partial<SalesInvoice>): Promise<SalesInvoice> => {
    const saved = await saveSalesInvoice(inv);
    const [updatedInvoices, updatedGuests, updatedCheques] = await Promise.all([
      fetchSalesInvoices(),
      fetchGuests(),
      fetchCheques()
    ]);
    setSalesInvoices(updatedInvoices);
    setGuests(updatedGuests);
    setCheques(updatedCheques);
    setEditingSalesInvoice(saved);
    return saved;
  };

  const handleDeleteSalesInvoice = async (id: string) => {
    await deleteSalesInvoice(id);
    const updated = await fetchSalesInvoices();
    setSalesInvoices(updated);
  };

  const handleToggleSalesInvoicePaid = async (id: string, paidState: boolean) => {
    await toggleSalesInvoicePaid(id, paidState);
    const updated = await fetchSalesInvoices();
    setSalesInvoices(updated);
  };

  // Convert Proforma to Final Invoice
  const handleConvertToFinalInvoice = async (invoiceId: string) => {
    const target = resolvedSalesInvoices.find((i) => i.id === invoiceId);
    if (!target) return;
    await saveSalesInvoice(
      {
        ...target,
        status: 'FINAL',
        invoiceKind: 'FINAL'
      },
      { syncGuest: false }
    );
    const [updatedInvoices, updatedGuests] = await Promise.all([
      fetchSalesInvoices(),
      fetchGuests()
    ]);
    setSalesInvoices(updatedInvoices);
    setGuests(updatedGuests);
    if (printingSalesInvoice && printingSalesInvoice.id === invoiceId) {
      setPrintingSalesInvoice({
        ...printingSalesInvoice,
        status: 'FINAL',
        invoiceKind: 'FINAL'
      });
    }
  };

  // Handlers for Purchase Invoices
  const handleSavePurchaseInvoice = async (inv: Partial<PurchaseInvoice>): Promise<PurchaseInvoice> => {
    const saved = await savePurchaseInvoice(inv);
    const [updatedInvoices, updatedVendors] = await Promise.all([
      fetchPurchaseInvoices(),
      fetchVendors()
    ]);
    setPurchaseInvoices(updatedInvoices);
    setVendors(updatedVendors);
    setEditingPurchaseInvoice(saved);
    return saved;
  };

  const handleDeletePurchaseInvoice = async (id: string) => {
    await deletePurchaseInvoice(id);
    const updated = await fetchPurchaseInvoices();
    setPurchaseInvoices(updated);
  };

  const handleTogglePurchaseInvoicePaid = async (id: string, paidState: boolean) => {
    await togglePurchaseInvoicePaid(id, paidState);
    const updated = await fetchPurchaseInvoices();
    setPurchaseInvoices(updated);
  };

  // Handlers for Guests & Wallets
  const handleSaveGuest = async (guest: Partial<Guest>): Promise<Guest> => {
    const saved = await saveGuest(guest);
    // saveGuest also updates linked invoices / cheques / wallet entries, so reload them all
    const [updatedGuests, updatedInvoices, updatedCheques, updatedWtxs] = await Promise.all([
      fetchGuests(),
      fetchSalesInvoices(),
      fetchCheques(),
      fetchWalletTransactions()
    ]);
    setGuests(updatedGuests);
    setSalesInvoices(updatedInvoices);
    setCheques(updatedCheques);
    setWalletTransactions(updatedWtxs);
    return saved;
  };

  const handleDeleteGuest = async (id: string) => {
    await deleteGuest(id);
    const updated = await fetchGuests();
    setGuests(updated);
  };

  const handleRecordWalletTransaction = async (tx: Partial<WalletTransaction>): Promise<WalletTransaction> => {
    const saved = await recordWalletTransaction(tx);
    const [updatedGuests, updatedWtxs] = await Promise.all([
      fetchGuests(),
      fetchWalletTransactions(),
    ]);
    setGuests(updatedGuests);
    setWalletTransactions(updatedWtxs);
    return saved;
  };

  // Handlers for Cheques
  const handleSaveCheque = async (cheque: Partial<Cheque>): Promise<Cheque> => {
    const saved = await saveCheque(cheque);
    const updated = await fetchCheques();
    setCheques(updated);
    return saved;
  };

  const handleDeleteCheque = async (id: string) => {
    await deleteCheque(id);
    const updated = await fetchCheques();
    setCheques(updated);
  };

  const handleUpdateChequeStatus = async (id: string, status: 'PENDING' | 'CLEARED' | 'BOUNCED', clearanceDate?: string) => {
    await updateChequeStatus(id, status, clearanceDate);
    const updated = await fetchCheques();
    setCheques(updated);
  };

  // Opens a new FINAL invoice pre-filled with the guest
  const issueInvoiceForGuest = (guest: Guest) => {
    setEditingSalesInvoice({
      id: '',
      serialNumber: '',
      date: getCurrentJalaliDate(),
      guestId: guest.id,
      guestName: guest.name,
      guestPhone: guest.phone || '',
      guestJob: guest.job || '',
      notes: '',
      items: [],
      totalItemsAmount: 0,
      totalDiscountAmount: 0,
      totalTaxAmount: 0,
      totalPayable: 0,
      totalPayableInWords: '',
      payments: [],
      totalPaidAmount: 0,
      remainingBalance: 0,
      paid: false,
      status: 'FINAL',
      invoiceKind: 'FINAL',
      createdAt: new Date().toISOString(),
    });
    setActiveTab('new_sales_invoice');
  };

  // Handlers for Wages / Payroll
  const handleSaveWagePayment = async (wage: Partial<WagePayment>): Promise<WagePayment> => {
    const saved = await saveWagePayment(wage);
    setWagePayments((prev) => {
      const idx = prev.findIndex((w) => w.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
    const updated = await fetchWagePayments();
    if (updated) setWagePayments(updated);
    return saved;
  };

  const handleSaveWageCategory = async (cat: Partial<WageCategory>): Promise<WageCategory> => {
    const saved = await saveWageCategory(cat);
    const updated = await fetchWageCategories();
    setWageCategories([...updated]);
    return saved;
  };

  const handleDeleteWageCategory = async (id: string) => {
    setWageCategories((prev) => prev.filter((c) => c.id !== id));
    await deleteWageCategory(id);
    const updated = await fetchWageCategories();
    setWageCategories([...updated]);
  };

  const handleDeleteWagePayment = async (id: string) => {
    setWagePayments((prev) => prev.filter((w) => w.id !== id));
    await deleteWagePayment(id);
    const updated = await fetchWagePayments();
    if (updated) setWagePayments(updated);
  };

  // Handlers for Investors & Profit Payouts
  const handleSaveInvestor = async (investor: Partial<Investor>): Promise<Investor> => {
    const saved = await saveInvestor(investor);
    const updated = await fetchInvestors();
    setInvestors(updated);
    return saved;
  };

  const handleDeleteInvestor = async (id: string) => {
    setInvestors((prev) => prev.filter((i) => i.id !== id));
    await deleteInvestor(id);
    const updated = await fetchInvestors();
    if (updated) setInvestors(updated);
  };

  const handleSaveInvestorPayout = async (payout: Partial<InvestorPayout>): Promise<InvestorPayout> => {
    const saved = await saveInvestorPayout(payout);
    const updated = await fetchInvestorPayouts();
    setInvestorPayouts(updated);
    return saved;
  };

  const handleDeleteInvestorPayout = async (id: string) => {
    setInvestorPayouts((prev) => prev.filter((p) => p.id !== id));
    await deleteInvestorPayout(id);
    const updated = await fetchInvestorPayouts();
    if (updated) setInvestorPayouts(updated);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-amber-100 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 animate-spin text-amber-500 mb-3" />
        <p className="text-sm font-bold">در حال اتصال به دیتابیس آنلاین اقامتگاه...</p>
        <p className="text-xs text-slate-400 mt-1">لطفاً شکیبا باشید</p>
      </div>
    );
  }

  // Check if opened as standalone view invoice in new tab (e.g. ?view_invoice=...&type=sales|purchase)
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const viewInvoiceId = urlParams.get('view_invoice') || urlParams.get('invoice_id') || urlParams.get('invoiceId');
  const invoiceType = (urlParams.get('type') || 'sales').toLowerCase();

  if (viewInvoiceId) {
    if (invoiceType === 'purchase') {
      const targetPurchase = purchaseInvoices.find(
        (inv) => inv.id === viewInvoiceId || inv.serialNumber === viewInvoiceId
      );
      if (targetPurchase) {
        return (
          <div className="min-h-screen bg-slate-100 flex items-center justify-center p-2 sm:p-6 dir-rtl font-sans antialiased">
            <PurchaseInvoicePrintModal
              invoice={targetPurchase}
              settings={settings}
              onClose={() => {
                window.location.href = window.location.pathname;
              }}
              standaloneMode={true}
            />
          </div>
        );
      } else {
        return (
          <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 dir-rtl font-sans antialiased">
            <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl text-center max-w-md w-full space-y-4 border border-slate-200">
              <h2 className="text-base font-black text-rose-800">فاکتور خرید مورد نظر یافت نشد</h2>
              <p className="text-xs text-slate-500 font-mono">شناسه یا شماره سریال: {viewInvoiceId}</p>
              <button
                onClick={() => {
                  window.location.href = window.location.pathname;
                }}
                className="px-5 py-2.5 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                بازگشت به صفحه اصلی برنامه
              </button>
            </div>
          </div>
        );
      }
    } else {
      const targetSales = resolvedSalesInvoices.find(
        (inv) => inv.id === viewInvoiceId || inv.serialNumber === viewInvoiceId
      );
      if (targetSales) {
        return (
          <div className="min-h-screen bg-slate-100 flex items-center justify-center p-2 sm:p-6 dir-rtl font-sans antialiased">
            <InvoicePrintModal
              invoice={targetSales}
              settings={settings}
              onClose={() => {
                window.location.href = window.location.pathname;
              }}
              onConvertToFinalInvoice={handleConvertToFinalInvoice}
              standaloneMode={true}
            />
          </div>
        );
      } else {
        return (
          <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 dir-rtl font-sans antialiased">
            <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl text-center max-w-md w-full space-y-4 border border-slate-200">
              <h2 className="text-base font-black text-rose-800">فاکتور فروش مورد نظر یافت نشد</h2>
              <p className="text-xs text-slate-500 font-mono">شناسه یا شماره سریال: {viewInvoiceId}</p>
              <button
                onClick={() => {
                  window.location.href = window.location.pathname;
                }}
                className="px-5 py-2.5 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                بازگشت به صفحه اصلی برنامه
              </button>
            </div>
          </div>
        );
      }
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col dir-rtl font-sans antialiased">
      
      {/* App Header & Navigation */}
      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'new_sales_invoice') setEditingSalesInvoice(null);
          if (tab !== 'new_purchase_invoice') setEditingPurchaseInvoice(null);
          if (tab !== 'guests_list' && tab !== 'guest_profiles') setSelectedGuestIdForClub(null);
        }}
        settings={settings}
        cheques={cheques}
        onOpenBackupRestore={() => setIsBackupRestoreOpen(true)}
        onOpenHelp={() => openHelp()}
        onNavigateReport={navigateToReport}
      />

      {/* Quick Access Shortcuts */}
      <QuickAccessBar
        activeTab={activeTab}
        settings={settings}
        cheques={cheques}
        onNavigate={(tab, options) => {
          if (options?.fresh) {
            if (tab === 'new_sales_invoice') setEditingSalesInvoice(null);
            if (tab === 'new_purchase_invoice') setEditingPurchaseInvoice(null);
          } else {
            if (tab !== 'new_sales_invoice') setEditingSalesInvoice(null);
            if (tab !== 'new_purchase_invoice') setEditingPurchaseInvoice(null);
          }
          setActiveTab(tab);
        }}
      />

      {/* Main App Content Views */}
      <main className={`flex-1 pb-24 md:pb-12 ${printingSalesInvoice || printingPurchaseInvoice ? 'no-print' : ''}`}>
        {/* 1. New or Edit Sales Invoice Form */}
        {activeTab === 'new_sales_invoice' && (
          <SalesInvoiceFormView
            settings={settings}
            existingItems={items}
            categories={categories}
            existingGuests={guests}
            existingInvoices={resolvedSalesInvoices}
            invoiceToEdit={editingSalesInvoice}
            onSaveInvoice={handleSaveSalesInvoice}
            onAutoCreateItem={handleAutoCreateItem}
            onPrintInvoice={(inv) => setPrintingSalesInvoice(inv)}
            onNavigateToList={() => setActiveTab('sales_invoices_list')}
            onCancelEdit={
              editingSalesInvoice
                ? () => {
                    setEditingSalesInvoice(null);
                    setActiveTab('sales_invoices_list');
                  }
                : undefined
            }
            onAddRoom={handleAddRoom}
            onAddBehaviorTag={handleAddBehaviorTag}
            onOpenHelp={openHelp}
          />
        )}

        {/* 2. Sales Invoices List Window */}
        {activeTab === 'sales_invoices_list' && (
          <SalesInvoicesListView
            invoices={resolvedSalesInvoices}
            customerTitle={settings.customerTitle || 'مهمان'}
            onSelectEdit={(inv) => {
              setEditingSalesInvoice(inv);
              setActiveTab('new_sales_invoice');
            }}
            onPrintInvoice={(inv) => setPrintingSalesInvoice(inv)}
            onTogglePaid={handleToggleSalesInvoicePaid}
            onDeleteInvoice={handleDeleteSalesInvoice}
            onAddNewInvoice={() => {
              setEditingSalesInvoice(null);
              setActiveTab('new_sales_invoice');
            }}
            onOpenHelp={openHelp}
          />
        )}

        {/* 3. New or Edit Purchase Invoice Form */}
        {activeTab === 'new_purchase_invoice' && (
          <PurchaseInvoiceFormView
            settings={settings}
            existingItems={purchaseItems}
            categories={purchaseCategories}
            existingVendors={vendors}
            invoiceToEdit={editingPurchaseInvoice}
            onSaveInvoice={handleSavePurchaseInvoice}
            onAutoCreatePurchaseItem={handleAutoCreatePurchaseItem}
            onNavigateToList={() => setActiveTab('purchase_invoices_list')}
            onCancelEdit={
              editingPurchaseInvoice
                ? () => {
                    setEditingPurchaseInvoice(null);
                    setActiveTab('purchase_invoices_list');
                  }
                : undefined
            }
            onOpenHelp={openHelp}
          />
        )}

        {/* 4. Purchase Invoices List Window */}
        {activeTab === 'purchase_invoices_list' && (
          <PurchaseInvoicesListView
            invoices={purchaseInvoices}
            onSelectEdit={(inv) => {
              setEditingPurchaseInvoice(inv);
              setActiveTab('new_purchase_invoice');
            }}
            onTogglePaid={handleTogglePurchaseInvoicePaid}
            onDeleteInvoice={handleDeletePurchaseInvoice}
            onAddNewInvoice={() => {
              setEditingPurchaseInvoice(null);
              setActiveTab('new_purchase_invoice');
            }}
            onOpenHelp={openHelp}
          />
        )}

        {/* 5. Unified Guests Directory & Profiles */}
        {(activeTab === 'guests_list' || activeTab === 'guest_profiles') && (
          <GuestsListView
            guests={guests}
            salesInvoices={resolvedSalesInvoices}
            walletTransactions={walletTransactions}
            categories={categories}
            items={items}
            settings={settings}
            customerTitle={settings.customerTitle || 'مهمان'}
            initialSelectedGuestId={selectedGuestIdForClub}
            onSaveGuest={handleSaveGuest}
            onDeleteGuest={handleDeleteGuest}
            onRecordWalletTransaction={handleRecordWalletTransaction}
            onOpenInvoice={(inv) => {
              setEditingSalesInvoice(inv);
              setActiveTab('new_sales_invoice');
            }}
            onPrintInvoice={(inv) => setPrintingSalesInvoice(inv)}
            onIssueInvoiceForGuest={issueInvoiceForGuest}
            onAddReferralSource={handleAddReferralSource}
            onOpenCustomerClub={() => setActiveTab('customer_club')}
            onOpenHelp={openHelp}
          />
        )}

        {/* 5.5. Customer Club & CRM Messaging */}
        {activeTab === 'customer_club' && (
          <CustomerClubView
            guests={guests}
            salesInvoices={resolvedSalesInvoices}
            settings={settings}
            onOpenGuestProfile={(guest) => {
              setSelectedGuestIdForClub(guest.id);
              setActiveTab('guests_list');
            }}
            onOpenHelp={openHelp}
          />
        )}

        {/* 6. Cheques Management & Alarms (Requirement 17 / Alarms) */}
        {activeTab === 'cheques_list' && (
          <ChequesListView
            cheques={cheques}
            settings={settings}
            onSaveCheque={handleSaveCheque}
            onDeleteCheque={handleDeleteCheque}
            onUpdateChequeStatus={handleUpdateChequeStatus}
            onOpenHelp={openHelp}
          />
        )}

        {/* 7. Wages & Payroll (Requirement 7) */}
        {activeTab === 'wages_list' && (
          <WagesListView
            wagePayments={wagePayments}
            wageCategories={wageCategories}
            onSaveWagePayment={handleSaveWagePayment}
            onDeleteWagePayment={handleDeleteWagePayment}
            onSaveWageCategory={handleSaveWageCategory}
            onDeleteWageCategory={handleDeleteWageCategory}
            onOpenHelp={openHelp}
          />
        )}

        {/* 7.5. Investor Profit Payouts */}
        {activeTab === 'investor_payouts' && (
          <InvestorPayoutsView
            investors={investors}
            investorPayouts={investorPayouts}
            settings={settings}
            salesInvoices={resolvedSalesInvoices}
            purchaseInvoices={purchaseInvoices}
            wagePayments={wagePayments}
            categories={categories}
            items={items}
            onSaveInvestor={handleSaveInvestor}
            onDeleteInvestor={handleDeleteInvestor}
            onSaveInvestorPayout={handleSaveInvestorPayout}
            onDeleteInvestorPayout={handleDeleteInvestorPayout}
            onOpenHelp={openHelp}
          />
        )}

        {/* 8. Budget & Investor Profit Share (Requirement 14) */}
        {activeTab === 'budget_investor' && (
          <BudgetAndInvestorView
            settings={settings}
            salesInvoices={resolvedSalesInvoices}
            purchaseInvoices={purchaseInvoices}
            wagePayments={wagePayments}
            wageCategories={wageCategories}
            categories={categories}
            items={items}
            purchaseCategories={purchaseCategories}
            purchaseItems={purchaseItems}
            investorPayouts={investorPayouts}
            investors={investors}
            onNavigateToPayouts={() => setActiveTab('investor_payouts')}
            onOpenHelp={openHelp}
          />
        )}

        {/* 9. Items & Categories Catalog */}
        {activeTab === 'items_catalog' && (
          <ItemsCatalogView
            catalogType={catalogMode}
            onSwitchCatalogType={(type) => setCatalogMode(type)}
            categories={catalogMode === 'PURCHASE' ? purchaseCategories : categories}
            items={catalogMode === 'PURCHASE' ? purchaseItems : items}
            settings={settings}
            onSaveCategory={catalogMode === 'PURCHASE' ? handleSavePurchaseCategory : handleSaveCategory}
            onDeleteCategory={catalogMode === 'PURCHASE' ? handleDeletePurchaseCategory : handleDeleteCategory}
            onSaveItem={catalogMode === 'PURCHASE' ? handleSavePurchaseItem : handleSaveItem}
            onDeleteItem={catalogMode === 'PURCHASE' ? handleDeletePurchaseItem : handleDeleteItem}
            onRefresh={async () => {
              if (catalogMode === 'PURCHASE') {
                const [pcats, pits] = await Promise.all([fetchPurchaseCategories(), fetchPurchaseItems()]);
                setPurchaseCategories([...pcats]);
                setPurchaseItems([...pits]);
              } else {
                const [cats, its] = await Promise.all([fetchCategories(), fetchItems()]);
                setCategories([...cats]);
                setItems([...its]);
              }
            }}
            onOpenHelp={openHelp}
          />
        )}

        {/* 10. Reports & Analytics */}
        {activeTab === 'reports' && (
          <ReportsView
            salesInvoices={resolvedSalesInvoices}
            purchaseInvoices={purchaseInvoices}
            categories={categories}
            items={items}
            purchaseCategories={purchaseCategories}
            purchaseItems={purchaseItems}
            wagePayments={wagePayments}
            guests={guests}
            settings={settings}
            customerTitle={settings.customerTitle || 'مهمان'}
            initialReportTab={reportsSubTab}
            onViewSalesInvoice={(inv) => setPrintingSalesInvoice(inv)}
            onViewPurchaseInvoice={(inv) => setPrintingPurchaseInvoice(inv)}
            onOpenBackupRestore={() => setIsBackupRestoreOpen(true)}
            onOpenHelp={openHelp}
          />
        )}

        {/* 11. Settings (Requirements 1, 10, 11, 18, 19, etc.) */}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            purchaseCategories={purchaseCategories}
            wageCategories={wageCategories}
            onSaveSettings={handleSaveSettings}
            onOpenBackupRestore={() => setIsBackupRestoreOpen(true)}
            onOpenHelp={openHelp}
          />
        )}

        {/* 12. About Application */}
        {activeTab === 'about' && (
          <AboutView
            settings={settings}
            onOpenHelp={openHelp}
            onOpenBackupRestore={() => setIsBackupRestoreOpen(true)}
          />
        )}

        {/* Minimal sync alert & refresh */}
        <div className="no-print max-w-7xl mx-auto px-4 pt-4 text-[11px] text-slate-400 flex flex-wrap items-center justify-end gap-3">
          {syncOk === false && (
            <span className="text-rose-600 font-bold">
              حالت آفلاین (ذخیره روی دستگاه)
            </span>
          )}
          <button
            type="button"
            onClick={() => void refreshAllData()}
            className="text-slate-500 hover:text-amber-800 font-bold cursor-pointer transition-colors"
          >
            بروزرسانی داده‌ها
          </button>
        </div>
      </main>

      {newBuildAvailable && (
        <div className="no-print fixed bottom-20 md:bottom-4 inset-x-3 z-[60] mx-auto max-w-md bg-amber-900 text-white rounded-2xl shadow-2xl p-3 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold">نسخه‌ی جدید برنامه آماده است.</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-white text-amber-900 font-black px-3 py-1.5 rounded-xl cursor-pointer"
          >
            بروزرسانی
          </button>
        </div>
      )}

      {/* Sales Invoice Printable & Export View Modal */}
      {printingSalesInvoice && (
        <InvoicePrintModal
          invoice={printingSalesInvoice}
          settings={settings}
          onClose={() => setPrintingSalesInvoice(null)}
          onConvertToFinalInvoice={handleConvertToFinalInvoice}
        />
      )}

      {/* Purchase Invoice Printable & Export View Modal */}
      {printingPurchaseInvoice && (
        <PurchaseInvoicePrintModal
          invoice={printingPurchaseInvoice}
          settings={settings}
          onClose={() => setPrintingPurchaseInvoice(null)}
        />
      )}

      {/* Full Database Backup & Restore Modal (JSON) */}
      <BackupRestoreModal
        isOpen={isBackupRestoreOpen}
        onClose={() => setIsBackupRestoreOpen(false)}
        onDataRestored={refreshAllData}
      />

      {/* Contextual Help Popup Modal */}
      <HelpModal
        isOpen={helpModalState.isOpen}
        initialSection={helpModalState.section}
        onClose={() => setHelpModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
