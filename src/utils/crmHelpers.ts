import { Guest, LodgeSettings, SalesInvoice } from '../types';
import { isDateInRange, normalizePersianText, toEnglishDigits } from './persianDate';
import { normalizeDate } from './guestSummary';

export const DEFAULT_BEHAVIOR_TAGS: string[] = [
  'سکوت',
  'تعامل',
  'خانوادگی',
  'دوستانه',
  'آرام',
  'گروهی',
  'کاری',
  'عکاسی'
];

export const DEFAULT_REFERRAL_SOURCES: string[] = [
  'سایت رزرو',
  'جستجو',
  'هوش مصنوعی',
  'اینستاگرام',
  'معرفی دوستان',
  'مراجعه حضوری'
];

export function dedupeStrings(values: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const key = normalizePersianText(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

/**
 * Returns all rooms configured in settings plus any room names already recorded on invoices.
 */
export function collectKnownRooms(settings: LodgeSettings, invoices: SalesInvoice[]): string[] {
  const fromInvoices: string[] = [];
  for (const inv of invoices) {
    if (Array.isArray(inv.stayRooms)) {
      fromInvoices.push(...inv.stayRooms);
    }
  }
  return dedupeStrings([...(settings.rooms || []), ...fromInvoices]);
}

/**
 * Returns all reusable guest behavior tags (defaults + settings + tags recorded on invoices/guests).
 */
export function collectKnownBehaviorTags(
  settings: LodgeSettings,
  invoices: SalesInvoice[],
  guests: Guest[] = []
): string[] {
  const fromInvoices: string[] = [];
  for (const inv of invoices) {
    if (Array.isArray(inv.guestBehaviorTags)) {
      fromInvoices.push(...inv.guestBehaviorTags);
    }
  }
  const fromGuests: string[] = [];
  for (const g of guests) {
    if (Array.isArray(g.tags)) {
      fromGuests.push(...g.tags);
    }
  }
  return dedupeStrings([
    ...(settings.behaviorTags || []),
    ...DEFAULT_BEHAVIOR_TAGS,
    ...fromInvoices,
    ...fromGuests
  ]);
}

/**
 * Returns all reusable non-guest referral sources (defaults + settings + custom sources on guests).
 */
export function collectKnownReferralSources(settings: LodgeSettings, guests: Guest[] = []): string[] {
  const fromGuests = guests
    .filter((g) => g.referrerType === 'SOURCE' || (!g.referrerType && g.referrer && !g.referrerGuestId))
    .map((g) => g.referrer);

  return dedupeStrings([
    ...(settings.referralSources || []),
    ...DEFAULT_REFERRAL_SOURCES,
    ...fromGuests
  ]);
}

/**
 * Convert a Jalali date (YYYY/MM/DD) to Gregorian Date for approximate day-difference calculations.
 */
export function jalaliToGregorianDate(jalaliStr: string): Date | null {
  const norm = normalizeDate(jalaliStr);
  if (!norm) return null;
  const parts = norm.split('/').map((n) => parseInt(toEnglishDigits(n), 10));
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  let [jy, jm, jd] = parts;
  jy -= 979;
  jm -= 1;
  jd -= 1;

  let jDayNo = 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4);
  for (let i = 0; i < jm; ++i) {
    jDayNo += i < 6 ? 31 : 30;
  }
  jDayNo += jd;

  let gDayNo = jDayNo + 79;
  let gy = 1600 + 400 * Math.floor(gDayNo / 146097);
  gDayNo %= 146097;

  let leap = true;
  if (gDayNo >= 36525) {
    gDayNo--;
    gy += 100 * Math.floor(gDayNo / 36524);
    gDayNo %= 36524;
    if (gDayNo >= 365) gDayNo++;
    else leap = false;
  }

  gy += 4 * Math.floor(gDayNo / 1461);
  gDayNo %= 1461;

  if (gDayNo >= 366) {
    leap = false;
    gDayNo--;
    gy += Math.floor(gDayNo / 365);
    gDayNo %= 365;
  }

  const gDaysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (; gm < 12 && gDayNo >= gDaysInMonth[gm]; gm++) {
    gDayNo -= gDaysInMonth[gm];
  }
  const gd = gDayNo + 1;
  return new Date(gy, gm, gd);
}

export function daysSinceJalaliDate(jalaliStr: string): number | null {
  const dt = jalaliToGregorianDate(jalaliStr);
  if (!dt) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today.getTime() - dt.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function getInvoiceEffectiveStayDate(inv: SalesInvoice): string {
  return normalizeDate(inv.checkInDate || '') || normalizeDate(inv.date || '') || inv.checkInDate || inv.date || '';
}

export interface RoomStayRecord {
  invoiceId: string;
  serialNumber: string;
  guestId?: string;
  guestName: string;
  guestPhone?: string;
  stayDate: string;
  invoiceDate: string;
  nights: number;
  behaviorTags: string[];
  internalNotes: string;
  isProforma: boolean;
  totalPayable: number;
}

export interface RoomOccupancyRow {
  roomName: string;
  staysCount: number;
  uniqueGuestsCount: number;
  totalNights: number;
  totalRevenue: number;
  stays: RoomStayRecord[];
}

export function buildRoomOccupancyReport(
  invoices: SalesInvoice[],
  startDate: string,
  endDate: string,
  knownRooms: string[]
): RoomOccupancyRow[] {
  const map = new Map<string, RoomOccupancyRow>();

  for (const r of knownRooms) {
    const trimmed = r.trim();
    if (!trimmed) continue;
    map.set(trimmed, {
      roomName: trimmed,
      staysCount: 0,
      uniqueGuestsCount: 0,
      totalNights: 0,
      totalRevenue: 0,
      stays: []
    });
  }

  for (const inv of invoices) {
    const rooms = Array.isArray(inv.stayRooms) ? inv.stayRooms.filter((r) => r && r.trim()) : [];
    if (rooms.length === 0) continue;
    const effectiveDate = getInvoiceEffectiveStayDate(inv);
    if (!isDateInRange(effectiveDate, startDate, endDate)) continue;

    const nights = Math.max(0, Number(inv.stayNights) || 0);
    const isProforma = inv.status === 'PROFORMA' || inv.invoiceKind === 'PROFORMA';

    for (const rawRoom of rooms) {
      const roomName = rawRoom.trim();
      let row = map.get(roomName);
      if (!row) {
        row = {
          roomName,
          staysCount: 0,
          uniqueGuestsCount: 0,
          totalNights: 0,
          totalRevenue: 0,
          stays: []
        };
        map.set(roomName, row);
      }

      row.staysCount += 1;
      row.totalNights += nights;
      if (!isProforma) {
        row.totalRevenue += Number(inv.totalPayable) || 0;
      }
      row.stays.push({
        invoiceId: inv.id,
        serialNumber: inv.serialNumber,
        guestId: inv.guestId,
        guestName: inv.guestName || 'نامشخص',
        guestPhone: inv.guestPhone,
        stayDate: effectiveDate,
        invoiceDate: inv.date,
        nights,
        behaviorTags: Array.isArray(inv.guestBehaviorTags) ? inv.guestBehaviorTags : [],
        internalNotes: inv.internalGuestNotes || '',
        isProforma,
        totalPayable: Number(inv.totalPayable) || 0
      });
    }
  }

  const rows = Array.from(map.values()).map((row) => {
    const uniqueGuests = new Set(
      row.stays.map((s) => s.guestId || normalizePersianText(s.guestName)).filter(Boolean)
    );
    row.stays.sort((a, b) => (b.stayDate || '').localeCompare(a.stayDate || ''));
    return {
      ...row,
      uniqueGuestsCount: uniqueGuests.size
    };
  });

  rows.sort((a, b) => b.staysCount - a.staysCount || b.totalNights - a.totalNights || a.roomName.localeCompare(b.roomName, 'fa'));
  return rows;
}

export interface GuestStayDetail {
  invoiceId: string;
  serialNumber: string;
  stayDate: string;
  nights: number;
  rooms: string[];
  behaviorTags: string[];
  internalNotes: string;
  isProforma: boolean;
  totalPayable: number;
}

export interface GuestStayReportRow {
  guestId: string;
  guestName: string;
  phone: string;
  job: string;
  city: string;
  referrer: string;
  staysCount: number;
  totalNights: number;
  roomsBreakdown: { roomName: string; count: number }[];
  allRooms: string[];
  behaviorTags: string[];
  lastStayDate: string;
  internalNotesCombined: string;
  stays: GuestStayDetail[];
}

export function buildGuestStayReport(
  guests: Guest[],
  invoices: SalesInvoice[],
  startDate: string,
  endDate: string
): GuestStayReportRow[] {
  const byKey = new Map<string, GuestStayReportRow>();
  const guestById = new Map<string, Guest>();
  const guestByNormName = new Map<string, Guest>();

  for (const g of guests) {
    guestById.set(g.id, g);
    const n = normalizePersianText(g.name || '');
    if (n) guestByNormName.set(n, g);
  }

  const ensureRow = (inv: SalesInvoice): GuestStayReportRow => {
    const matchedGuest =
      (inv.guestId ? guestById.get(inv.guestId) : undefined) ||
      guestByNormName.get(normalizePersianText(inv.guestName || ''));
    const key = matchedGuest ? matchedGuest.id : `invname:${normalizePersianText(inv.guestName || 'نامشخص')}`;
    let row = byKey.get(key);
    if (!row) {
      row = {
        guestId: matchedGuest?.id || key,
        guestName: matchedGuest?.name || inv.guestName || 'نامشخص',
        phone: matchedGuest?.phone || inv.guestPhone || '',
        job: matchedGuest?.job || inv.guestJob || '',
        city: matchedGuest?.city || '',
        referrer: matchedGuest?.referrer || '',
        staysCount: 0,
        totalNights: 0,
        roomsBreakdown: [],
        allRooms: [],
        behaviorTags: [],
        lastStayDate: '',
        internalNotesCombined: '',
        stays: []
      };
      byKey.set(key, row);
    }
    return row;
  };

  for (const inv of invoices) {
    const effectiveDate = getInvoiceEffectiveStayDate(inv);
    if (!isDateInRange(effectiveDate, startDate, endDate)) continue;

    const row = ensureRow(inv);
    const rooms = Array.isArray(inv.stayRooms) ? inv.stayRooms.filter((r) => r && r.trim()) : [];
    const nights = Math.max(0, Number(inv.stayNights) || 0);
    const tags = Array.isArray(inv.guestBehaviorTags) ? inv.guestBehaviorTags.filter(Boolean) : [];
    const isProforma = inv.status === 'PROFORMA' || inv.invoiceKind === 'PROFORMA';

    row.staysCount += 1;
    row.totalNights += nights;
    if (effectiveDate && effectiveDate > row.lastStayDate) {
      row.lastStayDate = effectiveDate;
    }
    row.stays.push({
      invoiceId: inv.id,
      serialNumber: inv.serialNumber,
      stayDate: effectiveDate,
      nights,
      rooms,
      behaviorTags: tags,
      internalNotes: inv.internalGuestNotes || '',
      isProforma,
      totalPayable: Number(inv.totalPayable) || 0
    });
  }

  const rows = Array.from(byKey.values()).map((row) => {
    const roomCounts = new Map<string, number>();
    const allTags: string[] = [];
    const allNotes: string[] = [];
    for (const s of row.stays) {
      for (const r of s.rooms) {
        const trimmed = r.trim();
        roomCounts.set(trimmed, (roomCounts.get(trimmed) || 0) + 1);
      }
      allTags.push(...s.behaviorTags);
      if (s.internalNotes.trim()) allNotes.push(s.internalNotes.trim());
    }
    row.stays.sort((a, b) => (b.stayDate || '').localeCompare(a.stayDate || ''));
    const breakdown = Array.from(roomCounts.entries())
      .map(([roomName, count]) => ({ roomName, count }))
      .sort((a, b) => b.count - a.count || a.roomName.localeCompare(b.roomName, 'fa'));

    return {
      ...row,
      roomsBreakdown: breakdown,
      allRooms: breakdown.map((b) => b.roomName),
      behaviorTags: dedupeStrings(allTags),
      internalNotesCombined: allNotes.join(' | ')
    };
  });

  rows.sort((a, b) => b.staysCount - a.staysCount || (b.lastStayDate || '').localeCompare(a.lastStayDate || ''));
  return rows;
}
