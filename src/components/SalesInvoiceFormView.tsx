import React, { useState, useEffect, useRef } from 'react';
import {
  LodgeSettings,
  Item,
  Category,
  SalesInvoice,
  SalesInvoiceItem,
  InvoicePayment,
  Guest
} from '../types';
import { getCurrentJalaliDate, generateNextInvoiceSerialNumber, normalizePersianText, toEnglishDigits } from '../utils/persianDate';
import { PersianDatePicker } from './PersianDatePicker';
import { numberToWordsPersian, formatPersianPrice } from '../utils/numberToWords';
import { VoiceInvoiceModal } from './VoiceInvoiceModal';
import { findCatalogItem, resolveCatalogCategoryForSalesItem } from '../utils/categorySync';
import { HelpButton } from './HelpButton';
import { HelpSectionId } from '../constants/helpContent';
import { TagAutocompleteInput } from './TagAutocompleteInput';
import { collectKnownBehaviorTags, collectKnownRooms } from '../utils/crmHelpers';
import {
  FileText,
  Plus,
  Trash2,
  Save,
  Printer,
  CheckCircle2,
  Clock,
  Building2,
  User,
  Phone,
  Mic,
  CreditCard,
  AlertCircle,
  Users,
  ChevronDown,
  Layers,
  Send,
  MessageSquare,
  Sparkles,
  ArrowRight,
  RefreshCw,
  X,
  Share2,
  Briefcase,
  BedDouble,
  EyeOff,
  CalendarDays,
  Moon
} from 'lucide-react';

interface SalesInvoiceFormViewProps {
  settings: LodgeSettings;
  categories?: Category[];
  existingItems: Item[];
  existingGuests?: Guest[];
  existingInvoices?: SalesInvoice[];
  invoiceToEdit?: SalesInvoice | null;
  onSaveInvoice: (invoice: Partial<SalesInvoice>) => Promise<SalesInvoice>;
  onAutoCreateItem?: (item: Partial<Item>) => Promise<Item>;
  onPrintInvoice?: (invoice: SalesInvoice) => void;
  onCancelEdit?: () => void;
  onNavigateToList?: () => void;
  onOpenHelp?: (section: HelpSectionId) => void;
  onAddRoom?: (roomName: string) => void;
  onAddBehaviorTag?: (tag: string) => void;
}

export const SalesInvoiceFormView: React.FC<SalesInvoiceFormViewProps> = ({
  settings,
  categories = [],
  existingItems,
  existingGuests = [],
  existingInvoices = [],
  invoiceToEdit,
  onSaveInvoice,
  onAutoCreateItem,
  onPrintInvoice,
  onCancelEdit,
  onNavigateToList,
  onOpenHelp,
  onAddRoom,
  onAddBehaviorTag,
}) => {
  const customerTitle = settings.customerTitle || 'مهمان';

  const [currentInvoiceId, setCurrentInvoiceId] = useState<string | undefined>(invoiceToEdit?.id);

  const [serialNumber, setSerialNumber] = useState<string>(() => {
    if (invoiceToEdit?.serialNumber) return invoiceToEdit.serialNumber;
    const pastSerials = existingInvoices.map((inv) => inv.serialNumber).filter(Boolean);
    return generateNextInvoiceSerialNumber(pastSerials);
  });
  const [date, setDate] = useState<string>(invoiceToEdit?.date || getCurrentJalaliDate());
  const [status, setStatus] = useState<'FINAL' | 'PROFORMA'>(invoiceToEdit?.status || invoiceToEdit?.invoiceKind || 'FINAL');
  const [guestId, setGuestId] = useState<string | undefined>(invoiceToEdit?.guestId);
  const [guestName, setGuestName] = useState<string>(invoiceToEdit?.guestName || '');
  const [guestPhone, setGuestPhone] = useState<string>(invoiceToEdit?.guestPhone || '');
  const [guestJob, setGuestJob] = useState<string>(invoiceToEdit?.guestJob || '');
  const [notes, setNotes] = useState<string>(invoiceToEdit?.notes || '');
  // Optional internal stay / CRM metadata (never shown on printed invoice)
  const [stayRooms, setStayRooms] = useState<string[]>(invoiceToEdit?.stayRooms || []);
  const [internalGuestNotes, setInternalGuestNotes] = useState<string>(invoiceToEdit?.internalGuestNotes || '');
  const [checkInDate, setCheckInDate] = useState<string>(invoiceToEdit?.checkInDate || '');
  const [stayNights, setStayNights] = useState<string>(
    invoiceToEdit?.stayNights ? String(invoiceToEdit.stayNights) : ''
  );
  const [guestBehaviorTags, setGuestBehaviorTags] = useState<string[]>(invoiceToEdit?.guestBehaviorTags || []);
  const [newRoomInput, setNewRoomInput] = useState<string>('');
  const [localExtraRooms, setLocalExtraRooms] = useState<string[]>([]);
  const [localExtraTags, setLocalExtraTags] = useState<string[]>([]);

  const availableRooms = Array.from(
    new Set([...collectKnownRooms(settings, existingInvoices), ...localExtraRooms, ...stayRooms])
  );
  const availableBehaviorTags = Array.from(
    new Set([
      ...collectKnownBehaviorTags(settings, existingInvoices, existingGuests),
      ...localExtraTags,
      ...guestBehaviorTags
    ])
  );

  const toggleStayRoom = (room: string) => {
    setStayRooms((prev) => (prev.includes(room) ? prev.filter((r) => r !== room) : [...prev, room]));
  };

  const handleQuickAddRoom = () => {
    const trimmed = newRoomInput.trim();
    if (!trimmed) return;
    if (!availableRooms.includes(trimmed)) {
      setLocalExtraRooms((prev) => [...prev, trimmed]);
      if (onAddRoom) onAddRoom(trimmed);
    }
    if (!stayRooms.includes(trimmed)) {
      setStayRooms((prev) => [...prev, trimmed]);
    }
    setNewRoomInput('');
  };

  // Autocomplete UI states
  const [showGuestSuggestions, setShowGuestSuggestions] = useState(false);
  const [showJobSuggestions, setShowJobSuggestions] = useState(false);
  const [activeItemSuggestIndex, setActiveItemSuggestIndex] = useState<number | null>(null);

  // Multi-stage payments
  const [payments, setPayments] = useState<InvoicePayment[]>(
    invoiceToEdit?.payments || []
  );

  // Voice Modal State
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  // Success Confirmation Modal State
  const [savedInvoiceModal, setSavedInvoiceModal] = useState<SalesInvoice | null>(null);

  // Share Dialog State
  const [shareDialog, setShareDialog] = useState<{
    isOpen: boolean;
    type: 'whatsapp' | 'telegram';
    phone: string;
    text: string;
  }>({
    isOpen: false,
    type: 'whatsapp',
    phone: '',
    text: ''
  });

  // Line items state
  const [items, setItems] = useState<SalesInvoiceItem[]>(
    invoiceToEdit?.items && invoiceToEdit.items.length > 0
      ? invoiceToEdit.items
      : [
          {
            id: `row-1`,
            rowNum: 1,
            itemName: '',
            unit: settings.units[0] || 'عدد',
            quantity: 1,
            basePrice: 0,
            totalPrice: 0,
            discountPercent: 0,
            discountAmount: 0,
            taxAmount: 0,
            payableAmount: 0,
            description: '',
          },
        ]
  );

  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (invoiceToEdit) {
      setCurrentInvoiceId(invoiceToEdit.id);
      setSerialNumber(invoiceToEdit.serialNumber);
      setDate(invoiceToEdit.date);
      setStatus(invoiceToEdit.status || invoiceToEdit.invoiceKind || 'FINAL');

      let resolvedGuestId = invoiceToEdit.guestId;
      if (!resolvedGuestId) {
        const cleanPhone = toEnglishDigits(invoiceToEdit.guestPhone || '').replace(/\D/g, '');
        const normName = normalizePersianText(invoiceToEdit.guestName || '');
        const matched = existingGuests.find(
          (g) =>
            (cleanPhone.length >= 10 && g.phone && toEnglishDigits(g.phone).replace(/\D/g, '') === cleanPhone) ||
            (normName && normalizePersianText(g.name) === normName)
        );
        if (matched) resolvedGuestId = matched.id;
      }

      // A PROFORMA follows the CURRENT guest profile (otherwise saving it would revert newer profile edits).
      // A FINAL invoice is an issued document: keep showing its own frozen guest data.
      const isProformaDoc = (invoiceToEdit.status || invoiceToEdit.invoiceKind) === 'PROFORMA';
      const currentGuest =
        isProformaDoc && resolvedGuestId
          ? existingGuests.find((g) => g.id === resolvedGuestId)
          : undefined;

      setGuestId(resolvedGuestId);
      setGuestName(currentGuest ? currentGuest.name || '' : invoiceToEdit.guestName);
      setGuestPhone(currentGuest ? currentGuest.phone || '' : invoiceToEdit.guestPhone || '');
      setGuestJob(currentGuest ? currentGuest.job || '' : invoiceToEdit.guestJob || '');
      setNotes(invoiceToEdit.notes || '');
      setStayRooms(Array.isArray(invoiceToEdit.stayRooms) ? invoiceToEdit.stayRooms : []);
      setInternalGuestNotes(invoiceToEdit.internalGuestNotes || '');
      setCheckInDate(invoiceToEdit.checkInDate || '');
      setStayNights(invoiceToEdit.stayNights ? String(invoiceToEdit.stayNights) : '');
      setGuestBehaviorTags(Array.isArray(invoiceToEdit.guestBehaviorTags) ? invoiceToEdit.guestBehaviorTags : []);
      setItems(invoiceToEdit.items || []);
      setPayments(invoiceToEdit.payments || []);
    }
  }, [invoiceToEdit]);

  // Recalculate line totals
  const recalculateRow = (
    row: SalesInvoiceItem,
    updatedTaxRate: number = settings.taxRate,
    preferAmountOverPercent: boolean = false
  ): SalesInvoiceItem => {
    const qty = Math.max(0, Number(row.quantity) || 0);
    const base = Math.max(0, Number(row.basePrice) || 0);
    const lineTotal = qty * base;

    let discPct = Math.min(100, Math.max(0, Number(row.discountPercent) || 0));
    let discAmt = Math.max(0, Number(row.discountAmount) || 0);

    if (preferAmountOverPercent) {
      if (discAmt > lineTotal) {
        discAmt = lineTotal;
      }
      discPct = lineTotal > 0 ? Math.min(100, Math.round((discAmt / lineTotal) * 100)) : 0;
    } else {
      if (discPct > 0) {
        discAmt = Math.round((lineTotal * discPct) / 100);
      } else if (discAmt > 0) {
        if (discAmt > lineTotal) {
          discAmt = lineTotal;
        }
        discPct = lineTotal > 0 ? Math.min(100, Math.round((discAmt / lineTotal) * 100)) : 0;
      }
    }

    if (discAmt > lineTotal) {
      discAmt = lineTotal;
      discPct = 100;
    }

    const taxableTotal = Math.max(0, lineTotal - discAmt);
    const tax = Math.round((taxableTotal * updatedTaxRate) / 100);
    const payable = taxableTotal + tax;

    return {
      ...row,
      quantity: qty,
      basePrice: base,
      totalPrice: lineTotal,
      discountPercent: discPct,
      discountAmount: discAmt,
      taxAmount: tax,
      payableAmount: payable,
    };
  };

  // Update a field in a line item
  const handleItemChange = (
    index: number,
    field: keyof SalesInvoiceItem,
    value: any
  ) => {
    const newItems = [...items];
    let row = { ...newItems[index] };
    let preferAmount = false;

    if (field === 'discountPercent') {
      let pct = parseFloat(value) || 0;
      if (pct > 100) pct = 100;
      if (pct < 0) pct = 0;
      row.discountPercent = pct;
      const lineTotal = (Math.max(0, Number(row.quantity) || 0)) * (Math.max(0, Number(row.basePrice) || 0));
      row.discountAmount = Math.round((lineTotal * pct) / 100);
      preferAmount = false;
    } else if (field === 'discountAmount') {
      let amt = parseFloat(value) || 0;
      if (amt < 0) amt = 0;
      const lineTotal = (Math.max(0, Number(row.quantity) || 0)) * (Math.max(0, Number(row.basePrice) || 0));
      if (amt > lineTotal) {
        amt = lineTotal;
      }
      row.discountAmount = amt;
      row.discountPercent = lineTotal > 0 ? Math.min(100, Math.round((amt / lineTotal) * 100)) : 0;
      preferAmount = true;
    } else if (field === 'itemName') {
      row.itemName = value;
      // If user typed custom name, disconnect the catalog itemId
      row.itemId = undefined;
      row.isNewlyAddedToCatalog = false;
    } else {
      (row as any)[field] = value;
    }

    newItems[index] = recalculateRow(row, settings.taxRate, preferAmount);
    setItems(newItems);
  };

  // When user selects a suggestion from item autocomplete
  const handleSelectAutocompleteItem = (index: number, selected: Item) => {
    let matchedCat = categories.find((c) => c.id === selected.categoryId);
    if (!matchedCat && selected.categoryName) {
      const normCat = normalizePersianText(selected.categoryName);
      matchedCat = categories.find((c) => {
        const cn = normalizePersianText(c.name);
        return cn === normCat || cn.includes(normCat) || normCat.includes(cn);
      });
    }

    setItems((prevItems) => {
      const newItems = [...prevItems];
      let row = { ...newItems[index] };
      row.itemId = selected.id;
      row.itemName = selected.name;
      row.unit = selected.unit || row.unit;
      row.basePrice = selected.basePrice || 0;
      row.categoryId = matchedCat?.id || selected.categoryId || '';
      row.categoryName = matchedCat?.name || selected.categoryName || '';
      row.isNewlyAddedToCatalog = false;

      newItems[index] = recalculateRow(row);
      return newItems;
    });
    setActiveItemSuggestIndex(null);
  };

  // When guest is chosen from guest autocomplete
  const handleSelectAutocompleteGuest = (guest: Guest) => {
    setGuestId(guest.id);
    setGuestName(guest.name);
    setGuestPhone(guest.phone || '');
    setGuestJob(guest.job || '');
    setShowGuestSuggestions(false);
  };

  // Filtered guest suggestions based on typed guestName (matches name, phone, job, city)
  const filteredGuestSuggestions = guestName.trim()
    ? existingGuests.filter((g) => {
        const qNorm = normalizePersianText(guestName);
        const qDigits = toEnglishDigits(guestName).replace(/\D/g, '');
        return (
          normalizePersianText(g.name).includes(qNorm) ||
          (qDigits.length >= 3 && g.phone && toEnglishDigits(g.phone).replace(/\D/g, '').includes(qDigits)) ||
          (g.job && normalizePersianText(g.job).includes(qNorm)) ||
          (g.city && normalizePersianText(g.city).includes(qNorm))
        );
      })
    : [];

  const linkedGuest = guestId ? existingGuests.find((g) => g.id === guestId) : undefined;
  // The banner says "profile will be updated" only when the user really changed something:
  // compared to the guest profile for new/proforma invoices, compared to the invoice's own
  // frozen data when editing an issued (FINAL) invoice.
  const editingIssuedFinal = Boolean(
    invoiceToEdit && invoiceToEdit.id && (invoiceToEdit.status || invoiceToEdit.invoiceKind) !== 'PROFORMA'
  );
  const identityBaseline =
    editingIssuedFinal && invoiceToEdit
      ? {
          name: invoiceToEdit.guestName,
          phone: invoiceToEdit.guestPhone,
          job: invoiceToEdit.guestJob
        }
      : linkedGuest;
  const hasLinkedGuestProfileChanges = Boolean(
    linkedGuest &&
      identityBaseline &&
      (guestName.trim() !== (identityBaseline.name || '').trim() ||
        guestPhone.trim() !== (identityBaseline.phone || '').trim() ||
        guestJob.trim() !== (identityBaseline.job || '').trim())
  );

  // Distinct job suggestions from guests and defaults
  const allKnownJobs = Array.from(
    new Set([
      'گردشگر',
      'فرهنگی / معلم',
      'پزشک / درمانگر',
      'استاد دانشگاه',
      'طراح / هنرمند',
      'مهندس',
      'کارآفرین / بازرگان',
      'راهنمای تور',
      ...existingGuests.map((g) => g.job).filter(Boolean) as string[],
    ])
  );
  const filteredJobSuggestions = guestJob.trim()
    ? allKnownJobs.filter((j) => j.toLowerCase().includes(guestJob.trim().toLowerCase()))
    : allKnownJobs.slice(0, 6);

  // Add new row
  const handleAddRow = () => {
    const nextRowNumber = items.length + 1;
    const newRow: SalesInvoiceItem = recalculateRow({
      id: `row-${Date.now()}-${nextRowNumber}`,
      rowNum: nextRowNumber,
      itemName: '',
      unit: settings.units[0] || 'عدد',
      quantity: 1,
      basePrice: 0,
      totalPrice: 0,
      discountPercent: 0,
      discountAmount: 0,
      taxAmount: 0,
      payableAmount: 0,
      description: '',
    });
    setItems([...items, newRow]);
  };

  // Remove row
  const handleRemoveRow = (index: number) => {
    if (items.length <= 1) {
      alert('فاکتور باید حداقل یک ردیف کالا داشته باشد.');
      return;
    }
    const updated = items.filter((_, i) => i !== index).map((row, i) => ({ ...row, rowNum: i + 1 }));
    setItems(updated);
  };

  // --- Multi-stage Payment Handlers ---
  const handleAddPaymentStage = () => {
    const newPayment: InvoicePayment = {
      id: `pay-${Date.now()}`,
      date: getCurrentJalaliDate(),
      amount: remainingBalance > 0 ? remainingBalance : 0,
      method: 'POS',
      referenceNumber: '',
      description: 'مرحله پرداخت',
      createdAt: new Date().toISOString()
    };
    setPayments([...payments, newPayment]);
  };

  const handleUpdatePayment = (index: number, field: keyof InvoicePayment, value: any) => {
    const updated = [...payments];
    (updated[index] as any)[field] = field === 'amount' ? (parseFloat(value) || 0) : value;
    setPayments(updated);
  };

  const handleRemovePayment = (index: number) => {
    setPayments(payments.filter((_, i) => i !== index));
  };

  // Compute Invoice Totals
  const totalItemsAmount = items.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  const totalDiscountAmount = items.reduce((sum, item) => sum + (Number(item.discountAmount) || 0), 0);
  const totalTaxAmount = items.reduce((sum, item) => sum + (Number(item.taxAmount) || 0), 0);
  const totalPayable = items.reduce((sum, item) => sum + (Number(item.payableAmount) || 0), 0);
  const totalPayableInWords = numberToWordsPersian(totalPayable);

  const totalPaidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const remainingBalance = Math.max(0, totalPayable - totalPaidAmount);
  const isFullySettled = totalPayable > 0 && totalPaidAmount >= totalPayable;

  // Handle Voice Parsed Invoice
  const handleVoiceInvoiceApplied = async (parsedData: any) => {
    const incomingName = parsedData.guestName || parsedData.customerOrVendorName || parsedData.customerName;
    if (incomingName && incomingName.trim()) setGuestName(incomingName.trim());
    if (parsedData.phone || parsedData.guestPhone) setGuestPhone(parsedData.phone || parsedData.guestPhone);
    if (parsedData.job || parsedData.guestJob) setGuestJob(parsedData.job || parsedData.guestJob);
    if (parsedData.date) setDate(parsedData.date);
    if (parsedData.notes) setNotes(parsedData.notes);

    const incomingItems = parsedData.items || [];
    if (Array.isArray(incomingItems) && incomingItems.length > 0) {
      const parsedRows: SalesInvoiceItem[] = [];

      for (let idx = 0; idx < incomingItems.length; idx++) {
        const it = incomingItems[idx];
        const rawName = (it.itemName || it.name || '').trim();

        // Exact match with existing catalog
        const exactMatch = existingItems.find(
          (catIt) => catIt.name.trim().toLowerCase() === rawName.toLowerCase()
        );

        let isNew = Boolean(it.isNewCatalogItem);
        let catalogId = it.catalogItemId || (exactMatch ? exactMatch.id : undefined);
        let finalItemName = exactMatch ? exactMatch.name : (rawName || `سفارش ${idx + 1}`);
        let base = Number(it.unitPrice) || Number(it.basePrice) || (exactMatch ? exactMatch.basePrice : 0);
        let unit = it.unit || (exactMatch ? exactMatch.unit : settings.units[0] || 'عدد');

        if (!exactMatch && (!catalogId || isNew)) {
          isNew = true;
          // Auto add to catalog in database
          if (onAutoCreateItem) {
            try {
              const created = await onAutoCreateItem({
                name: finalItemName,
                unit: unit || 'عدد',
                basePrice: base || 0,
                categoryName: it.suggestedCategoryName || 'سایر خدمات و پذیرایی اختصاصی',
                type: 'GOODS'
              });
              if (created && created.id) {
                catalogId = created.id;
              }
            } catch (err) {
              console.warn('Auto create catalog item notice:', err);
            }
          }
        }

        const qty = Number(it.quantity) || 1;

        parsedRows.push(
          recalculateRow({
            id: `voice-row-${Date.now()}-${idx + 1}`,
            rowNum: idx + 1,
            itemId: catalogId,
            itemName: finalItemName,
            unit,
            quantity: qty,
            basePrice: base,
            totalPrice: qty * base,
            discountPercent: Number(it.discountPercent) || 0,
            discountAmount: 0,
            taxAmount: 0,
            payableAmount: 0,
            description: it.description || '',
            isNewlyAddedToCatalog: isNew
          })
        );
      }

      setItems(parsedRows);
    }
  };

  // Generate WhatsApp / Telegram sharing text
  const generateShareMessage = (customInv?: SalesInvoice) => {
    const inv = customInv || {
      serialNumber,
      date,
      guestName,
      items,
      totalItemsAmount,
      totalDiscountAmount,
      totalTaxAmount,
      totalPayable,
      totalPayableInWords
    };

    const rawIntro =
      settings.whatsappShareTemplate ||
      settings.whatsappTemplate ||
      'دوست گرامی با احترام، صورتحساب شما به پیوست تقدیم می‌گردد:';

    let intro = rawIntro
      .replace(/{مهمان}/g, inv.guestName || customerTitle)
      .replace(/{مشتری}/g, inv.guestName || customerTitle)
      .replace(/{خریدار}/g, inv.guestName || customerTitle)
      .replace(/{طرف_حساب}/g, inv.guestName || customerTitle)
      .replace(/{شماره_فاکتور}/g, inv.serialNumber)
      .replace(/{مبلغ}/g, formatPersianPrice(inv.totalPayable))
      .replace(/{اقامتگاه}/g, settings.lodgeName || 'اقامتگاه بوم‌گردی خانه برزک');

    const itemsSummary = (inv.items || [])
      .map((item, idx) => {
        return `▫️ ${idx + 1}. ${item.itemName} (${item.quantity} ${item.unit}) : ${formatPersianPrice(item.payableAmount || item.totalPrice)} تومان`;
      })
      .join('\n');

    let msg = `🌿 *${settings.lodgeName || 'اقامتگاه بوم‌گردی خانه برزک'}*\n\n`;
    msg += `${intro}\n\n`;
    msg += `📄 *شماره سند:* ${inv.serialNumber}\n`;
    msg += `📅 *تاریخ:* ${inv.date}\n`;
    msg += `👤 *نام ${customerTitle}:* ${inv.guestName || 'ثبت نشده'}\n\n`;
    if (itemsSummary) {
      msg += `📋 *ریز اقلام و خدمات:*\n${itemsSummary}\n\n`;
    }
    msg += `💰 *جمع اقلام:* ${formatPersianPrice(inv.totalItemsAmount)} تومان\n`;

    if (inv.totalDiscountAmount > 0) {
      msg += `🏷 *تخفیف:* ${formatPersianPrice(inv.totalDiscountAmount)} تومان\n`;
    }
    if (inv.totalTaxAmount > 0) {
      msg += `🏛 *مالیات ارزش افزوده:* ${formatPersianPrice(inv.totalTaxAmount)} تومان\n`;
    }

    msg += `⭐️ *مبلغ نهایی قابل پرداخت:* ${formatPersianPrice(inv.totalPayable)} تومان\n`;
    if (inv.totalPayableInWords) {
      msg += `(به حروف: ${inv.totalPayableInWords} تومان)\n\n`;
    }

    if (settings.cardNumber || settings.shaba || settings.accountOwner) {
      msg += `💳 *اطلاعات حساب جهت واریز:*\n`;
      if (settings.accountOwner) msg += `صاحب حساب: ${settings.accountOwner}\n`;
      if (settings.cardNumber) msg += `شماره کارت: ${settings.cardNumber}\n`;
      if (settings.shaba) msg += `شماره شبا: ${settings.shaba}\n`;
      msg += `\n`;
    }

    msg += `با سپاس از همراهی شما ✨`;
    return msg;
  };

  const handleOpenShare = (type: 'whatsapp' | 'telegram', customInv?: SalesInvoice) => {
    const text = generateShareMessage(customInv);
    const phone = (customInv ? customInv.guestPhone : guestPhone) || '';
    setShareDialog({
      isOpen: true,
      type,
      phone,
      text
    });
  };

  const executeSendShare = () => {
    const text = encodeURIComponent(shareDialog.text);
    const cleanedPhone = shareDialog.phone ? shareDialog.phone.replace(/\D/g, '').replace(/^0/, '98') : '';

    if (shareDialog.type === 'whatsapp') {
      const url = cleanedPhone
        ? `https://wa.me/${cleanedPhone}?text=${text}`
        : `https://api.whatsapp.com/send?text=${text}`;
      window.open(url, '_blank');
    } else {
      const url = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${text}`;
      window.open(url, '_blank');
    }
    setShareDialog((prev) => ({ ...prev, isOpen: false }));
  };

  // Submit Handler
  const handleSubmitInvoice = async (e: React.FormEvent, shouldPrintAfter: boolean = false) => {
    e.preventDefault();
    setFormError(null);

    if (!guestName.trim()) {
      setFormError(`لطفاً نام ${customerTitle} را وارد کنید.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Prune completely blank rows (no name)
    const filledItems = items.filter((it) => it.itemName && it.itemName.trim().length > 0);
    if (filledItems.length === 0) {
      setFormError('لطفاً حداقل نام یک کالا یا خدمت را در جدول اقلام فاکتور وارد کنید.');
      return;
    }

    setSaving(true);
    try {
      // Process items: sync catalog category & auto-register newly typed items
      const processedItems = [...filledItems];
      for (let i = 0; i < processedItems.length; i++) {
        const row = processedItems[i];
        const existing = findCatalogItem(row.itemId, row.itemName, existingItems);
        if (existing) {
          const liveCat = resolveCatalogCategoryForSalesItem(
            { ...row, itemId: existing.id, categoryId: existing.categoryId, categoryName: existing.categoryName },
            categories,
            existingItems
          );
          row.itemId = existing.id;
          row.categoryId = liveCat?.id || existing.categoryId;
          row.categoryName = liveCat?.name || existing.categoryName;
        } else if (!row.itemId && row.itemName.trim()) {
          const trimmed = row.itemName.trim();
          const catId = row.categoryId || (categories.length > 0 ? categories[0].id : '');
          const catName = row.categoryName || (categories.find((c) => c.id === catId)?.name) || 'سایر خدمات و کالاها';
          if (onAutoCreateItem) {
            try {
              const created = await onAutoCreateItem({
                name: trimmed,
                categoryId: catId,
                categoryName: catName,
                unit: row.unit || 'عدد',
                basePrice: Number(row.basePrice) || 0,
                type: 'SALES',
              });
              if (created?.id) {
                row.itemId = created.id;
                row.categoryId = catId;
                row.categoryName = catName;
              }
            } catch (err) {
              console.warn('Could not auto create sales item:', err);
            }
          }
        }
      }

      const saved = await onSaveInvoice({
        id: currentInvoiceId || invoiceToEdit?.id,
        serialNumber: serialNumber.trim() || `INV-${Math.floor(1000 + Math.random() * 9000)}`,
        date: date || getCurrentJalaliDate(),
        status,
        invoiceKind: status,
        guestId,
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        guestJob: guestJob.trim(),
        notes,
        items: processedItems,
        totalItemsAmount,
        totalDiscountAmount,
        totalTaxAmount,
        totalPayable,
        totalPayableInWords,
        payments,
        totalPaidAmount,
        remainingBalance,
        paid: isFullySettled,
        stayRooms,
        internalGuestNotes,
        checkInDate,
        stayNights: Number(stayNights) > 0 ? Number(stayNights) : undefined,
        guestBehaviorTags,
      });

      // Retain the saved invoice ID and details so that subsequent edits, payments, or item changes update this invoice
      setCurrentInvoiceId(saved.id);
      setSerialNumber(saved.serialNumber);
      if (saved.guestId) setGuestId(saved.guestId);
      if (saved.payments) setPayments(saved.payments);

      if (shouldPrintAfter && onPrintInvoice) {
        onPrintInvoice(saved);
      } else {
        // Show rich success modal with WhatsApp/Telegram and Print actions
        setSavedInvoiceModal(saved);
      }
    } catch (err) {
      console.error('Error saving invoice:', err);
      setFormError('خطا در ثبت فاکتور. لطفاً مجدداً بررسی فرمایید.');
    } finally {
      setSaving(false);
    }
  };

  // Reset form for a brand new invoice
  const handleResetForNewInvoice = () => {
    setCurrentInvoiceId(undefined);
    if (onCancelEdit) onCancelEdit();
    setSavedInvoiceModal(null);
    const pastSerials = existingInvoices.map((inv) => inv.serialNumber).filter(Boolean);
    setSerialNumber(generateNextInvoiceSerialNumber(pastSerials));
    setDate(getCurrentJalaliDate());
    setStatus('FINAL');
    setGuestId(undefined);
    setGuestName('');
    setGuestPhone('');
    setGuestJob('');
    setNotes('');
    setStayRooms([]);
    setInternalGuestNotes('');
    setCheckInDate('');
    setStayNights('');
    setGuestBehaviorTags([]);
    setPayments([]);
    setItems([
      {
        id: `row-1`,
        rowNum: 1,
        itemName: '',
        unit: settings.units[0] || 'عدد',
        quantity: 1,
        basePrice: 0,
        totalPrice: 0,
        discountPercent: 0,
        discountAmount: 0,
        taxAmount: 0,
        payableAmount: 0,
        description: '',
      },
    ]);
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-3 sm:px-6">
      <form onSubmit={(e) => handleSubmitInvoice(e, false)} noValidate className="space-y-6">
        {formError && (
          <div className="p-4 bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs font-bold rounded-2xl flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <span className="text-base">⚠️</span>
              <span>{formError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormError(null)}
              className="text-rose-500 hover:text-rose-700 font-bold px-2 py-1"
            >
              متوجه شدم
            </button>
          </div>
        )}
        
        {/* Main Invoice Card */}
        <div className="bg-white rounded-3xl border border-amber-900/15 shadow-md overflow-hidden">
          
          {/* Top Header Bar */}
          <div className="bg-slate-900 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-800 flex items-center justify-center text-amber-200 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base sm:text-lg font-black tracking-tight">
                  {invoiceToEdit
                    ? `ویرایش فاکتور ${invoiceToEdit.serialNumber}`
                    : status === 'PROFORMA'
                    ? `پیش‌فاکتور جدید`
                    : `فاکتور فروش جدید`}
                </h2>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                  status === 'PROFORMA'
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                    : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                }`}>
                  {status === 'PROFORMA' ? 'پیش‌فاکتور' : 'قطعی'}
                </span>
              </div>
            </div>

            {/* Header Action Buttons */}
            <div className="flex items-center gap-2">
              <HelpButton section="sales_invoice_form" onOpenHelp={onOpenHelp} variant="dark" />
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(true)}
                className="flex items-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="ثبت صوتی اقلام"
              >
                <Mic className="w-3.5 h-3.5 text-amber-200" />
                <span>ثبت صوتی</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenShare('whatsapp')}
                className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="ارسال در واتساپ"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-200" />
                <span className="hidden sm:inline">واتساپ</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenShare('telegram')}
                className="flex items-center gap-1.5 bg-sky-700 hover:bg-sky-800 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="ارسال در تلگرام"
              >
                <Send className="w-3.5 h-3.5 text-sky-200" />
                <span className="hidden sm:inline">تلگرام</span>
              </button>
            </div>
          </div>

          {/* Metadata Grid (Invoice number, Date, Type) */}
          <div className="p-5 bg-amber-50/40 border-b border-amber-900/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
            
            {/* Serial Number */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">شماره فاکتور / سریال:</label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-amber-700 outline-hidden bg-white"
                required
              />
            </div>

            {/* Date */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">تاریخ فاکتور (شمسی):</label>
              <PersianDatePicker
                value={date}
                onChange={(newDate) => setDate(newDate)}
                placeholder="انتخاب تاریخ فاکتور..."
                required
              />
            </div>

            {/* Invoice Kind / Status */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">نوع سند:</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'FINAL' | 'PROFORMA')}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-700 outline-hidden bg-white"
              >
                <option value="FINAL">فاکتور نهایی و قطعی فروش</option>
                <option value="PROFORMA">پیش‌فاکتور (رزرو / استعلام)</option>
              </select>
            </div>

          </div>

          {/* Customer / Guest Detail Card */}
          <div className="p-5 border-b border-amber-900/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
            
            {/* Name with Autocomplete */}
            <div className="relative">
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-amber-800" />
                  نام و نام‌خانوادگی {customerTitle} <span className="text-rose-600">*</span>:
                </span>
                {guestId ? (
                  <span className={`text-[10px] border px-1.5 py-0.5 rounded font-normal flex items-center gap-1 ${
                    hasLinkedGuestProfileChanges
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}>
                    <CheckCircle2 className={`w-2.5 h-2.5 ${hasLinkedGuestProfileChanges ? 'text-sky-600' : 'text-emerald-600'}`} />
                    <span>{hasLinkedGuestProfileChanges ? 'بروزرسانی پروفایل مهمان' : 'مهمان ثبت‌شده'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setGuestId(undefined);
                      }}
                      className="hover:text-rose-600 transition-colors cursor-pointer mr-0.5"
                      title="لغو اتصال به این مهمان و ثبت به عنوان مهمان جدید"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ) : guestName.trim() ? (
                  <span className="text-[10px] bg-amber-50 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded font-normal flex items-center gap-0.5" title="این مهمان پس از ثبت فاکتور به فهرست مهمانان اقامتگاه اضافه می‌شود">
                    <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                    مهمان جدید (افزودن خودکار)
                  </span>
                ) : null}
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => {
                  const val = e.target.value;
                  setGuestName(val);
                  // If not already linked to a guest, auto-link on exact normalized name match
                  // If already linked (guestId is set), keep guestId so editing the name updates the existing guest profile instead of creating a duplicate
                  if (!guestId) {
                    const match = existingGuests.find(
                      (g) => normalizePersianText(g.name) === normalizePersianText(val)
                    );
                    if (match) {
                      setGuestId(match.id);
                      if (!guestPhone && match.phone) setGuestPhone(match.phone);
                      if (!guestJob && match.job) setGuestJob(match.job);
                    }
                  } else if (!val.trim() && !guestPhone.trim() && !guestJob.trim()) {
                    setGuestId(undefined);
                  }
                  setShowGuestSuggestions(true);
                }}
                onFocus={() => setShowGuestSuggestions(true)}
                onBlur={() => {
                  // Delay closing so click on suggestion registers
                  setTimeout(() => setShowGuestSuggestions(false), 200);
                }}
                placeholder={`تایپ نام مهمان جهت جستجو یا ثبت جدید...`}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-amber-700 outline-hidden bg-white"
                required
              />

              {/* Guest Suggestions Dropdown */}
              {showGuestSuggestions && filteredGuestSuggestions.length > 0 && (
                <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-amber-200 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
                  <div className="px-3 py-1.5 bg-amber-50/80 border-b border-amber-100 text-[11px] text-amber-900 font-bold flex items-center justify-between">
                    <span>مهمانان مشابه یافت‌شده:</span>
                    <span className="text-[10px] text-slate-400">کلیک برای انتخاب</span>
                  </div>
                  {filteredGuestSuggestions.map((g) => (
                    <div
                      key={g.id}
                      onMouseDown={() => handleSelectAutocompleteGuest(g)}
                      className="px-3 py-2 hover:bg-amber-50 cursor-pointer flex items-center justify-between border-b border-slate-50 last:border-0 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-amber-700" />
                        <div>
                          <p className="text-xs font-bold text-slate-800">{g.name}</p>
                          {(g.job || g.city) && (
                            <p className="text-[10px] text-slate-500">
                              {[g.job, g.city].filter(Boolean).join(' • ')}
                            </p>
                          )}
                        </div>
                      </div>
                      {g.phone && (
                        <span className="text-[11px] font-mono text-slate-500 dir-ltr bg-slate-100 px-1.5 py-0.5 rounded">
                          {g.phone}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Guest Phone */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-amber-800" />
                شماره همراه {customerTitle} (واتساپ/تماس):
              </label>
              <input
                type="text"
                value={guestPhone}
                onChange={(e) => {
                  const val = e.target.value;
                  setGuestPhone(val);
                  if (!guestId && val.trim().length >= 10) {
                    const clean = toEnglishDigits(val).replace(/\D/g, '');
                    const match = existingGuests.find(
                      (g) => g.phone && toEnglishDigits(g.phone).replace(/\D/g, '') === clean
                    );
                    if (match) {
                      setGuestId(match.id);
                      if (!guestName) setGuestName(match.name);
                      if (!guestJob && match.job) setGuestJob(match.job);
                    }
                  }
                }}
                placeholder="09131234567"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-amber-700 outline-hidden bg-white text-left dir-ltr"
              />
            </div>


            {/* Job / Position with Autocomplete */}
            <div className="relative">
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-amber-800" />
                شغل / سمت:
              </label>
              <input
                type="text"
                value={guestJob}
                onChange={(e) => {
                  setGuestJob(e.target.value);
                  setShowJobSuggestions(true);
                }}
                onFocus={() => setShowJobSuggestions(true)}
                onBlur={() => {
                  setTimeout(() => setShowJobSuggestions(false), 200);
                }}
                placeholder="تایپ شغل یا انتخاب از پیشنهادات..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-700 outline-hidden bg-white"
              />

              {/* Job Suggestions Dropdown */}
              {showJobSuggestions && filteredJobSuggestions.length > 0 && (
                <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-amber-200 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                  <div className="px-3 py-1 bg-amber-50/80 border-b border-amber-100 text-[10px] text-amber-900 font-bold">
                    پیشنهادات شغل / سمت:
                  </div>
                  {filteredJobSuggestions.map((jobTitle, idx) => (
                    <div
                      key={idx}
                      onMouseDown={() => {
                        setGuestJob(jobTitle);
                        setShowJobSuggestions(false);
                      }}
                      className="px-3 py-1.5 hover:bg-amber-50 cursor-pointer text-xs text-slate-800 border-b border-slate-50 last:border-0 transition-colors"
                    >
                      {jobTitle}
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Line Items Table */}
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-800" />
                اقلام کالاها و خدمات فاکتور
              </h3>
              <button
                type="button"
                onClick={handleAddRow}
                className="flex items-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-700" />
                <span>افزودن ردیف کالا</span>
              </button>
            </div>

            <div className="md:overflow-x-auto border border-slate-200 rounded-2xl md:min-h-[380px] md:pb-32">
              <table className="block md:table w-full text-right text-xs">
                <thead className="hidden md:table-header-group bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 text-center w-10">#</th>
                    <th className="p-2.5 min-w-[280px]">شرح کالا یا خدمت (با جستجوی خودکار)</th>
                    <th className="p-2.5 w-28">واحد</th>
                    <th className="p-2.5 w-20 text-center">تعداد</th>
                    <th className="p-2.5 w-32">قیمت واحد (تومان)</th>
                    <th className="p-2.5 w-32">مبلغ کل (تومان)</th>
                    <th className="p-2.5 w-44">تخفیف (درصد / مبلغ)</th>
                    <th className="p-2.5 w-32">مبلغ نهایی ردیف</th>
                    <th className="p-2.5 text-center w-12">حذف</th>
                  </tr>
                </thead>
                <tbody className="block md:table-row-group divide-y divide-slate-100">
                  {items.map((row, idx) => {
                    const rowLineTotal = (Math.max(0, Number(row.quantity) || 0)) * (Math.max(0, Number(row.basePrice) || 0));
                    const filteredItemSuggestions = row.itemName.trim()
                      ? existingItems.filter((it) =>
                          normalizePersianText(it.name).includes(normalizePersianText(row.itemName.trim()))
                        )
                      : existingItems.slice(0, 8);

                    return (
                      <tr
                        key={row.id || idx}
                        className={`grid grid-cols-2 gap-x-2 gap-y-1 p-3 md:table-row md:p-0 transition-colors ${
                          row.isNewlyAddedToCatalog
                            ? 'bg-amber-100/70 hover:bg-amber-100 border-y-2 border-amber-400'
                            : 'hover:bg-amber-50/30'
                        }`}
                      >
                        <td className="order-1 block md:table-cell p-2 text-right md:text-center font-mono font-bold text-slate-400">
                          <span className="md:hidden font-sans font-bold text-slate-600 ml-1">ردیف</span>
                          {row.isNewlyAddedToCatalog ? (
                            <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" title="کالای تازه افزوده شده به کاتالوگ" />
                          ) : (
                            idx + 1
                          )}
                        </td>
                        
                        {/* Item Name with Autocomplete */}
                        <td className="order-3 col-span-2 block md:table-cell p-2 relative md:min-w-[280px]">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">شرح کالا یا خدمت</span>
                          <div className="flex flex-col gap-1">
                            <div className="relative">
                              <input
                                type="text"
                                value={row.itemName}
                                onChange={(e) => {
                                  handleItemChange(idx, 'itemName', e.target.value);
                                  setActiveItemSuggestIndex(idx);
                                }}
                                onFocus={() => setActiveItemSuggestIndex(idx)}
                                onBlur={() => {
                                  setTimeout(() => {
                                    setActiveItemSuggestIndex((current) => (current === idx ? null : current));
                                  }, 250);
                                }}
                                placeholder="تایپ نام کالا (با جستجوی خودکار)..."
                                className={`w-full px-2.5 py-1.5 border rounded-lg text-xs font-semibold focus:ring-1 focus:ring-amber-700 outline-hidden bg-white ${
                                  row.isNewlyAddedToCatalog
                                    ? 'border-amber-400 bg-amber-50/50 text-amber-950 font-bold'
                                    : 'border-slate-300'
                                }`}
                                required
                              />

                              {/* Catalog Item Suggestions Dropdown */}
                              {activeItemSuggestIndex === idx && filteredItemSuggestions.length > 0 && (
                                <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-amber-300 rounded-xl shadow-2xl overflow-hidden max-h-52 overflow-y-auto">
                                  <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-100 text-[10px] text-amber-900 font-bold flex items-center justify-between">
                                    <span>کالاهای موجود در کاتالوگ فروش:</span>
                                    <span className="text-[10px] text-slate-400 font-normal">کلیک جهت انتخاب سریع</span>
                                  </div>
                                  {filteredItemSuggestions.map((catIt) => (
                                    <div
                                      key={catIt.id}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleSelectAutocompleteItem(idx, catIt);
                                      }}
                                      className="px-3 py-2 hover:bg-amber-50 cursor-pointer flex items-center justify-between border-b border-slate-50 last:border-0 transition-colors"
                                    >
                                      <div>
                                        <p className="text-xs font-bold text-slate-800">{catIt.name}</p>
                                        <span className="text-[10px] text-slate-500">
                                          دسته: {catIt.categoryName || 'عمومی'} | واحد: {catIt.unit || 'عدد'}
                                        </span>
                                      </div>
                                      <span className="text-xs font-mono font-bold text-amber-900 bg-amber-100/70 px-2 py-0.5 rounded">
                                        {catIt.basePrice.toLocaleString('fa-IR')} ت
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {(() => {
                              const matchedCatalog = findCatalogItem(row.itemId, row.itemName, existingItems);
                              const activeCat = resolveCatalogCategoryForSalesItem(row, categories, existingItems);
                              const activeCatName = activeCat?.name || matchedCatalog?.categoryName || row.categoryName || 'فروش';
                              const activeCatId = activeCat?.id || matchedCatalog?.categoryId || row.categoryId || '';
                              const isCatalogLinked = Boolean(row.itemId || matchedCatalog);

                              return (
                                <>
                                  {isCatalogLinked && (
                                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded w-fit">
                                      ✓ کاتالوگ: {activeCatName}
                                    </span>
                                  )}

                                  {/* If user typed a new item (not in catalog), display Category Selector immediately */}
                                  {row.itemName.trim() && !isCatalogLinked && categories.length > 0 && (
                                    <div className="mt-1 p-1.5 bg-amber-50/90 border border-amber-200 rounded-lg flex flex-col gap-1">
                                      <span className="text-[10px] font-bold text-amber-900">
                                        انتخاب دسته‌بندی کالا یا خدمات:
                                      </span>
                                      <select
                                        value={activeCatId}
                                        onChange={(e) => {
                                          const cat = categories.find((c) => c.id === e.target.value);
                                          setItems((prevItems) => {
                                            const next = [...prevItems];
                                            next[idx] = recalculateRow({
                                              ...next[idx],
                                              categoryId: e.target.value,
                                              categoryName: cat ? cat.name : (categories.find(c => c.id === e.target.value)?.name || ''),
                                            }, settings.taxRate);
                                            return next;
                                          });
                                        }}
                                        className="w-full text-xs font-semibold text-slate-800 bg-white border border-amber-300 rounded-md px-2 py-1 outline-hidden focus:ring-1 focus:ring-amber-600"
                                      >
                                        <option value="">-- انتخاب دسته‌بندی (کالای جدید فروش) --</option>
                                        {categories.map((c) => (
                                          <option key={c.id} value={c.id}>
                                            {c.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </td>

                        {/* Unit */}
                        <td className="order-4 block md:table-cell p-2">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">واحد</span>
                          <select
                            value={row.unit}
                            onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                            className="w-full px-1.5 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-amber-700 outline-hidden bg-white font-medium text-center"
                          >
                            {settings.units.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                            {row.unit && !settings.units.includes(row.unit) && (
                              <option value={row.unit}>{row.unit}</option>
                            )}
                          </select>
                        </td>

                        {/* Quantity */}
                        <td className="order-5 block md:table-cell p-2">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">تعداد</span>
                          <input
                            type="number"
                            min="0.1"
                            step="any"
                            value={row.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs font-mono font-bold text-center focus:ring-1 focus:ring-amber-700 outline-hidden bg-white"
                            required
                          />
                        </td>

                        {/* Base Price */}
                        <td className="order-6 col-span-2 block md:table-cell p-2">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">قیمت واحد (تومان)</span>
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            value={row.basePrice === 0 ? '' : row.basePrice}
                            placeholder="قیمت (خالی)"
                            onChange={(e) => handleItemChange(idx, 'basePrice', e.target.value)}
                            className={`w-full px-2.5 py-1.5 border rounded-lg text-xs font-mono focus:ring-1 focus:ring-amber-700 outline-hidden bg-white text-left dir-ltr ${
                              row.basePrice === 0 ? 'border-amber-400 bg-amber-50/50' : 'border-slate-300'
                            }`}
                          />
                        </td>

                        {/* Line Total Price (Read-only) */}
                        <td className="order-8 block md:table-cell p-2 font-mono font-bold text-slate-700 text-xs">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">مبلغ کل (تومان)</span>
                          {formatPersianPrice(row.totalPrice)}
                        </td>

                        {/* Flexible Discount (Percent & Fixed Amount with validation) */}
                        <td className="order-7 col-span-2 block md:table-cell p-2">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">تخفیف (درصد / مبلغ)</span>
                          <div className="flex items-center gap-1.5">
                            {/* Discount Percent */}
                            <div className="relative w-16">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={row.discountPercent || ''}
                                placeholder="٪۰"
                                title="درصد تخفیف (۰ تا ۱۰۰)"
                                onChange={(e) => handleItemChange(idx, 'discountPercent', e.target.value)}
                                className="w-full pl-5 pr-1.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono text-center focus:ring-1 focus:ring-amber-700 outline-hidden bg-white"
                              />
                              <span className="absolute left-1.5 top-2 text-[10px] text-slate-400 select-none">%</span>
                            </div>

                            {/* Discount Amount */}
                            <div className="relative flex-1 min-w-[90px]">
                              <input
                                type="number"
                                min="0"
                                max={rowLineTotal}
                                step="1000"
                                value={row.discountAmount || ''}
                                placeholder="مبلغ (تومان)"
                                title={`مبلغ تخفیف (حداکثر تا مبلغ کل: ${rowLineTotal.toLocaleString('fa-IR')} تومان)`}
                                onChange={(e) => handleItemChange(idx, 'discountAmount', e.target.value)}
                                className={`w-full px-2 py-1.5 border rounded-lg text-xs font-mono text-left dir-ltr focus:ring-1 focus:ring-amber-700 outline-hidden bg-white ${
                                  row.discountAmount > rowLineTotal && rowLineTotal > 0
                                    ? 'border-rose-500 bg-rose-50 text-rose-900'
                                    : 'border-slate-300'
                                }`}
                              />
                            </div>
                          </div>
                          {row.discountAmount > 0 && rowLineTotal > 0 && (
                            <p className="text-[10px] text-slate-500 mt-0.5 text-left font-mono dir-ltr">
                              -{Number(row.discountAmount).toLocaleString('fa-IR')} ت
                            </p>
                          )}
                        </td>

                        {/* Final Line Payable Amount */}
                        <td className="order-9 block md:table-cell p-2 font-mono font-bold text-amber-950 text-xs">
                          <span className="md:hidden block text-[10px] font-bold text-slate-500 mb-1">مبلغ نهایی ردیف</span>
                          {formatPersianPrice(row.payableAmount)}
                        </td>

                        {/* Remove Button */}
                        <td className="order-2 block md:table-cell p-2 text-left md:text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                            title="حذف ردیف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Stages & Summary Grid */}
          <div className="p-5 border-t border-amber-900/10 grid grid-cols-1 lg:grid-cols-2 gap-6 bg-slate-50/50">
            
            {/* Multi-stage Payment Box */}
            <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-amber-800" />
                  مراحل پرداخت و تسویه {customerTitle}
                </h4>
                <button
                  type="button"
                  onClick={handleAddPaymentStage}
                  className="flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ثبت واریزی جدید</span>
                </button>
              </div>

              {payments.length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  هنوز واریزی برای این فاکتور ثبت نشده است. (در صورت تسویه نهایی، مبلغ به مانده حساب منظور می‌شود)
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {payments.map((p, idx) => (
                    <div key={p.id || idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 text-xs">
                      <div className="w-48 sm:w-52 shrink-0">
                        <PersianDatePicker
                          value={p.date}
                          onChange={(newD) => handleUpdatePayment(idx, 'date', newD)}
                          placeholder="تاریخ واریز"
                          showTodayBtn={false}
                          inputClassName="py-1 px-2.5 text-xs"
                        />
                      </div>
                      <input
                        type="number"
                        value={p.amount}
                        onChange={(e) => handleUpdatePayment(idx, 'amount', e.target.value)}
                        placeholder="مبلغ (تومان)"
                        className="flex-1 px-2 py-1 border border-slate-300 rounded-lg font-mono font-bold text-xs bg-white text-left dir-ltr"
                      />
                      <select
                        value={p.method}
                        onChange={(e) => handleUpdatePayment(idx, 'method', e.target.value)}
                        className="w-24 px-1.5 py-1 border border-slate-300 rounded-lg text-[11px] bg-white"
                      >
                        <option value="POS">کارتخوان</option>
                        <option value="CARD_TO_CARD">کارت به کارت</option>
                        <option value="CASH">نقدی</option>
                        <option value="BANK_TRANSFER">حواله پایا</option>
                        <option value="WALLET">کیف پول</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemovePayment(idx)}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">توضیحات و یادداشت فاکتور:</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="یادداشت‌های اختصاصی، تخفیف ویژه، شماره اتاق یا هماهنگی‌ها..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-700 outline-hidden bg-white"
                />
              </div>
            </div>

            {/* Financial Totals Summary Box */}
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4.5 flex flex-col justify-between space-y-3">
              <h4 className="text-xs font-black text-amber-950 border-b border-amber-900/10 pb-2">
                خلاصه محاسبات مالی فاکتور
              </h4>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>جمع کل اقلام:</span>
                  <span className="font-mono font-bold text-slate-900">{formatPersianPrice(totalItemsAmount)} تومان</span>
                </div>

                {totalDiscountAmount > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>تخفیف کل اعمال شده:</span>
                    <span className="font-mono font-bold">- {formatPersianPrice(totalDiscountAmount)} تومان</span>
                  </div>
                )}

                {totalTaxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>مالیات ارزش افزوده ({settings.taxRate}%):</span>
                    <span className="font-mono font-bold">{formatPersianPrice(totalTaxAmount)} تومان</span>
                  </div>
                )}

                <div className="flex justify-between text-sm font-black text-amber-950 pt-2 border-t border-amber-900/20">
                  <span>مبلغ نهایی قابل پرداخت:</span>
                  <span className="font-mono text-base">{formatPersianPrice(totalPayable)} تومان</span>
                </div>

                <div className="text-[11px] text-amber-900/90 font-medium">
                  به حروف: <span className="font-bold">{totalPayableInWords} تومان</span>
                </div>

                {/* Settlement status */}
                <div className="pt-2 border-t border-amber-900/20 space-y-1.5">
                  <div className="flex justify-between text-emerald-800 font-bold text-xs">
                    <span>مجموع مبالغ پرداخت شده:</span>
                    <span className="font-mono">{formatPersianPrice(totalPaidAmount)} تومان</span>
                  </div>

                  <div className="flex justify-between text-xs font-black">
                    <span className={remainingBalance === 0 ? 'text-emerald-700' : 'text-rose-700'}>
                      {remainingBalance === 0 ? 'وضعیت تسویه:' : 'مانده بدهی / قابل پرداخت:'}
                    </span>
                    <span className={`font-mono ${remainingBalance === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {remainingBalance === 0 ? 'تسویه کامل شد' : `${formatPersianPrice(remainingBalance)} تومان`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Optional Internal Stay & Guest Details (NEVER printed on invoice) */}
          <div className="p-5 border-t border-amber-900/15 bg-amber-50/25 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-black text-amber-950 flex items-center gap-2">
                <BedDouble className="w-4 h-4 text-amber-800" />
                اطلاعات اقامت و یادداشت داخلی {customerTitle} (اختیاری)
              </h4>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-slate-200/80 text-slate-700 px-2.5 py-1 rounded-full">
                <EyeOff className="w-3 h-3 text-slate-500" />
                در چاپ و ارسال فاکتور به {customerTitle} نمایش داده نمی‌شود
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Rooms Multi-select (ب-۱) */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <BedDouble className="w-3.5 h-3.5 text-indigo-700" />
                  انتخاب اتاق(ها):
                </label>

                {availableRooms.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {availableRooms.map((room) => {
                      const active = stayRooms.includes(room);
                      return (
                        <button
                          key={room}
                          type="button"
                          onClick={() => toggleStayRoom(room)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-indigo-700 text-white border-indigo-700 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300'
                          }`}
                        >
                          {active ? `✓ ${room}` : room}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    هنوز اتاقی در تنظیمات تعریف نشده؛ می‌توانید همین‌جا اضافه کنید.
                  </p>
                )}

                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newRoomInput}
                    onChange={(e) => setNewRoomInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddRoom();
                      }
                    }}
                    placeholder="افزودن اتاق جدید (مثال: اتاق آفتاب)..."
                    className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-indigo-600 outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleQuickAddRoom}
                    className="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    + افزودن
                  </button>
                </div>
              </div>

              {/* Check-in Date & Nights (ب-۳) */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <CalendarDays className="w-3.5 h-3.5 text-amber-800" />
                    تاریخ ورود {customerTitle}:
                  </label>
                  <PersianDatePicker
                    value={checkInDate}
                    onChange={(d) => setCheckInDate(d)}
                    placeholder="انتخاب تاریخ ورود..."
                    allowClear
                    inputClassName="py-2 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Moon className="w-3.5 h-3.5 text-amber-800" />
                    تعداد شب اقامت:
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={stayNights}
                    onChange={(e) => setStayNights(e.target.value)}
                    placeholder="مثال: 2"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:ring-2 focus:ring-amber-700 outline-hidden bg-white"
                  />
                </div>
              </div>

              {/* Behavior Tags with Autocomplete (ب-۴) */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  تگ‌های رفتار {customerTitle}:
                </label>
                <TagAutocompleteInput
                  selectedTags={guestBehaviorTags}
                  availableTags={availableBehaviorTags}
                  onChange={setGuestBehaviorTags}
                  onNewTagCreated={(newTag) => {
                    setLocalExtraTags((prev) => (prev.includes(newTag) ? prev : [...prev, newTag]));
                    if (onAddBehaviorTag) onAddBehaviorTag(newTag);
                  }}
                />
              </div>

              {/* Internal Guest Notes (ب-۲) */}
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                  توضیحات داخلی درباره {customerTitle}‌ها:
                </label>
                <textarea
                  value={internalGuestNotes}
                  onChange={(e) => setInternalGuestNotes(e.target.value)}
                  rows={3}
                  placeholder="یادداشت‌های داخلی درباره روحیات، ترجیحات، همراهان و نکات مهم برای اقامت‌های بعدی..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-700 outline-hidden bg-white"
                />
              </div>
            </div>
          </div>

          {/* Bottom Action Buttons Bar */}
          <div className="p-5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {onCancelEdit && (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-all cursor-pointer"
                >
                  انصراف و بازگشت
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* WhatsApp button */}
              <button
                type="button"
                onClick={() => handleOpenShare('whatsapp')}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>ارسال به واتساپ</span>
              </button>

              {/* Telegram button */}
              <button
                type="button"
                onClick={() => handleOpenShare('telegram')}
                className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>ارسال به تلگرام</span>
              </button>

              {/* Save and preview print */}
              <button
                type="button"
                onClick={(e) => handleSubmitInvoice(e, true)}
                disabled={saving}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-amber-300 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>ذخیره و پیش‌نمایش چاپ / خروجی</span>
              </button>

              {/* Final Submit Button */}
              <button
                type="submit"
                onClick={(e) => handleSubmitInvoice(e, false)}
                disabled={saving}
                className="flex items-center gap-2 bg-amber-800 hover:bg-amber-900 text-white px-6 py-2.5 rounded-xl text-xs font-bold shadow-lg transition-all cursor-pointer disabled:opacity-50 ring-2 ring-amber-400/20"
              >
                <Save className="w-4 h-4 text-amber-300" />
                <span>{saving ? 'در حال ثبت...' : invoiceToEdit ? 'بروزرسانی فاکتور' : 'ثبت نهایی فاکتور'}</span>
              </button>
            </div>
          </div>

        </div>
      </form>

      {/* Voice Recognition Modal */}
      {isVoiceModalOpen && (
        <VoiceInvoiceModal
          isOpen={isVoiceModalOpen}
          onClose={() => setIsVoiceModalOpen(false)}
          itemsCatalog={existingItems}
          categories={[]}
          customerTitle={customerTitle}
          onApplyParsedInvoice={(parsed) => {
            handleVoiceInvoiceApplied(parsed);
            setIsVoiceModalOpen(false);
          }}
        />
      )}

      {/* Post-Submit Success Modal */}
      {savedInvoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-emerald-500/30 text-right flex flex-col gap-4 animate-in fade-in zoom-in-95">
            
            {/* Header */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">فاکتور با موفقیت ثبت شد</h3>
                <p className="text-xs text-slate-500 font-mono">شماره سند: {savedInvoiceModal.serialNumber}</p>
              </div>
            </div>

            {/* Quick Details */}
            <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">{customerTitle}:</span>
                <span className="font-bold text-slate-900">{savedInvoiceModal.guestName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">مبلغ کل فاکتور:</span>
                <span className="font-bold font-mono text-amber-950">{formatPersianPrice(savedInvoiceModal.totalPayable)} تومان</span>
              </div>
              {savedInvoiceModal.guestPhone && (
                <div className="flex justify-between">
                  <span className="text-slate-500">شماره همراه:</span>
                  <span className="font-mono text-slate-700">{savedInvoiceModal.guestPhone}</span>
                </div>
              )}
            </div>

            {/* Direct Share Options */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">اشتراک‌گذاری فوری فاکتور:</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenShare('whatsapp', savedInvoiceModal);
                  }}
                  className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>ارسال در واتساپ</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleOpenShare('telegram', savedInvoiceModal);
                  }}
                  className="flex items-center justify-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold py-2.5 rounded-xl text-xs shadow-xs transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>ارسال در تلگرام</span>
                </button>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
              {onPrintInvoice && (
                <button
                  type="button"
                  onClick={() => {
                    const inv = savedInvoiceModal;
                    setSavedInvoiceModal(null);
                    onPrintInvoice(inv);
                  }}
                  className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold py-2.5 rounded-xl text-xs transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>مشاهده، چاپ و خروجی PDF</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleResetForNewInvoice}
                  className="flex items-center justify-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold py-2 rounded-xl text-xs transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>ثبت فاکتور جدید</span>
                </button>

                {onNavigateToList && (
                  <button
                    type="button"
                    onClick={() => {
                      setSavedInvoiceModal(null);
                      onNavigateToList();
                    }}
                    className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs transition-all cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>لیست فاکتورها</span>
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Share Dialog */}
      {shareDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs no-print">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl border border-amber-900/20 text-right flex flex-col gap-4">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                {shareDialog.type === 'whatsapp' ? (
                  <MessageSquare className="w-5 h-5 text-emerald-600" />
                ) : (
                  <Send className="w-5 h-5 text-sky-600" />
                )}
                <h3 className="text-sm font-bold text-slate-900">
                  {shareDialog.type === 'whatsapp' ? 'ارسال فاکتور به واتساپ' : 'ارسال فاکتور به تلگرام'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShareDialog((prev) => ({ ...prev, isOpen: false }))}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                شماره همراه گیرنده (برای واتساپ):
              </label>
              <input
                type="text"
                value={shareDialog.phone}
                onChange={(e) => setShareDialog((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="مثال: 09131234567"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono text-left dir-ltr focus:ring-2 focus:ring-amber-700 outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                پیش‌نمایش و ویرایش متن پیام:
              </label>
              <textarea
                value={shareDialog.text}
                onChange={(e) => setShareDialog((prev) => ({ ...prev, text: e.target.value }))}
                rows={7}
                className="w-full p-3 border border-slate-300 rounded-xl text-xs font-sans leading-relaxed focus:ring-2 focus:ring-amber-700 outline-hidden bg-slate-50"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShareDialog((prev) => ({ ...prev, isOpen: false }))}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={executeSendShare}
                className={`flex items-center gap-1.5 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer ${
                  shareDialog.type === 'whatsapp' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                {shareDialog.type === 'whatsapp' ? <MessageSquare className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                <span>ارسال مستقیم پیام</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
