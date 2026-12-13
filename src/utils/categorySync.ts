import { Category, Item, SalesInvoice, SalesInvoiceItem } from '../types';
import { normalizePersianText } from './persianDate';

/**
 * Matches an invoice line item to its live catalog item:
 * 1. Exact itemId match
 * 2. Exact normalized itemName match (covers historical/voice/typed rows whose itemId wasn't stored)
 */
export function findCatalogItem(
  itemId: string | undefined,
  itemName: string | undefined,
  catalogItems: Item[] = []
): Item | undefined {
  if (!catalogItems || catalogItems.length === 0) return undefined;
  if (itemId) {
    const byId = catalogItems.find((ci) => ci.id === itemId);
    if (byId) return byId;
  }
  const normName = normalizePersianText(itemName || '');
  if (normName) {
    return catalogItems.find((ci) => normalizePersianText(ci.name || '') === normName);
  }
  return undefined;
}

/**
 * Finds a Category in `categories` matching an id or name (exact normalized name first, then substring).
 */
export function findCategoryByIdOrName(
  categoryId: string | undefined,
  categoryName: string | undefined,
  categories: Category[] = []
): Category | null {
  if (!categories || categories.length === 0) return null;
  if (categoryId) {
    const byId = categories.find((c) => c.id === categoryId);
    if (byId) return byId;
  }
  const normCat = normalizePersianText(categoryName || '');
  if (normCat) {
    const exact = categories.find((c) => normalizePersianText(c.name) === normCat);
    if (exact) return exact;
    const fuzzy = categories.find((c) => {
      const cn = normalizePersianText(c.name);
      return cn.includes(normCat) || normCat.includes(cn);
    });
    if (fuzzy) return fuzzy;
  }
  return null;
}

/**
 * Single source of truth for resolving a sales invoice item's category.
 *
 * Priority:
 * 1. Live catalog item (by itemId or exact normalized itemName) -> its current category in `categories`.
 *    When a user moves an item (e.g. "قهوه") from "رستوران" to a new "قهوه خانه" category in the catalog,
 *    every existing invoice, list, and report immediately reflects the new category.
 * 2. Direct `item.categoryId` in `categories`.
 * 3. Direct `item.categoryName` in `categories` (exact match first, then substring).
 * 4. Domain keyword heuristics (checking coffeehouse/cafe before restaurant).
 * 5. Category name word match.
 */
export function resolveCatalogCategoryForSalesItem(
  item: Pick<SalesInvoiceItem, 'itemId' | 'itemName' | 'categoryId' | 'categoryName'>,
  categories: Category[],
  salesCatalogItems: Item[] = []
): Category | null {
  if (!categories || categories.length === 0) return null;

  const normItemName = normalizePersianText(item.itemName || '');

  // 1. Live catalog item is authoritative for sales items
  const catalogMatch = findCatalogItem(item.itemId, item.itemName, salesCatalogItems);
  if (catalogMatch) {
    const fromCatalog = findCategoryByIdOrName(
      catalogMatch.categoryId,
      catalogMatch.categoryName,
      categories
    );
    if (fromCatalog) return fromCatalog;
  }

  // 2. Direct categoryId match
  if (item.categoryId) {
    const byId = categories.find((c) => c.id === item.categoryId);
    if (byId) return byId;
  }

  // 3. Direct categoryName match (exact before substring)
  const normCatName = normalizePersianText(item.categoryName || '');
  if (normCatName) {
    const exact = categories.find((c) => normalizePersianText(c.name) === normCatName);
    if (exact) return exact;
    const fuzzy = categories.find((c) => {
      const cn = normalizePersianText(c.name);
      return normCatName.includes(cn) || cn.includes(normCatName);
    });
    if (fuzzy) return fuzzy;
  }

  // 4. Keyword heuristics fallback for uncategorized legacy items
  if (normItemName) {
    // Check Coffeehouse / Cafe before Restaurant if such a dedicated category exists
    const coffeeCat = categories.find((c) => {
      const cn = normalizePersianText(c.name);
      return (cn.includes('قهوه') || cn.includes('کافه')) && !cn.includes('رستوران');
    });
    if (
      coffeeCat &&
      /قهوه|اسپرسو|لاته|کاپوچینو|امریکانو|موکا|ترک|فرانسه|چای|دمنوش|شربت|شیک|بستنی|کیک|نوشیدنی/.test(normItemName)
    ) {
      return coffeeCat;
    }

    for (const cat of categories) {
      const cName = normalizePersianText(cat.name);
      // Accommodation & Breakfast
      if (
        (cName.includes('اقامت') || cName.includes('صبحانه') || cat.id === 'cat-1') &&
        /اقامت|اتاق|سوئیت|شاه‌نشین|شاه نشین|ترنج|دربست|حیاط|صبحانه|اسکان|رزرو|تخت|نفر اضافه/.test(normItemName)
      ) {
        return cat;
      }
      // Restaurant & Food
      if (
        (cName.includes('رستوران') || cName.includes('نوشیدنی') || cName.includes('غذا') || cat.id === 'cat-2') &&
        /دیزی|غذا|کباب|شامی|قرمساق|چای|شربت|دمنوش|پذیرایی|دوغ|ترشی|ناهار|شام|شام محلی|سینی|کیک|قهوه/.test(normItemName)
      ) {
        return cat;
      }
      // Handcrafts & Rosewater & Souvenirs
      if (
        (cName.includes('دست‌آفرید') || cName.includes('دست افرید') || cName.includes('صنایع') || cName.includes('سوغات') || cat.id === 'cat-3') &&
        /گلاب|عرق|عرقیات|نعناع|نعنا|بیدمشک|صنایع|صنایع دستی|گلیم|دست‌آفرید|دست افرید|سوغات|کوزه|سفال/.test(normItemName)
      ) {
        return cat;
      }
      // Tours & Eco-tourism experiences
      if (
        (cName.includes('تور') || cName.includes('بوم‌گردی') || cName.includes('تجارب') || cat.id === 'cat-4') &&
        /تور|کویر|باغ|باغ‌گردی|رصد|ستارگان|گشت|راهنما|دوچرخه|عکاسی/.test(normItemName)
      ) {
        return cat;
      }
    }

    // 5. Category name token match
    for (const cat of categories) {
      const cName = normalizePersianText(cat.name);
      const keywords = cName.split(/[\s،,و/]+/).filter((k) => k.length > 2);
      if (keywords.some((k) => normItemName.includes(k))) {
        return cat;
      }
    }
  }

  return null;
}

/**
 * Overlays live catalog categories onto every sales invoice row so moving a catalog item
 * to a new category or renaming a category immediately reflects across all invoices and reports.
 */
export function resolveSalesInvoicesWithCatalog(
  invoices: SalesInvoice[],
  categories: Category[],
  salesCatalogItems: Item[]
): SalesInvoice[] {
  if (!invoices || invoices.length === 0) return invoices;
  if ((!categories || categories.length === 0) && (!salesCatalogItems || salesCatalogItems.length === 0)) {
    return invoices;
  }

  return invoices.map((inv) => {
    if (!Array.isArray(inv.items) || inv.items.length === 0) return inv;

    let changed = false;
    const nextItems = inv.items.map((it) => {
      const catalogMatch = findCatalogItem(it.itemId, it.itemName, salesCatalogItems);
      const resolvedCat = resolveCatalogCategoryForSalesItem(it, categories, salesCatalogItems);

      const nextItemId = it.itemId || catalogMatch?.id;
      const nextCatId = resolvedCat?.id || catalogMatch?.categoryId || it.categoryId;
      const nextCatName = resolvedCat?.name || catalogMatch?.categoryName || it.categoryName;

      if (
        nextItemId !== it.itemId ||
        nextCatId !== it.categoryId ||
        nextCatName !== it.categoryName
      ) {
        changed = true;
        return {
          ...it,
          ...(nextItemId ? { itemId: nextItemId } : {}),
          ...(nextCatId ? { categoryId: nextCatId } : {}),
          ...(nextCatName ? { categoryName: nextCatName } : {}),
        };
      }
      return it;
    });

    return changed ? { ...inv, items: nextItems } : inv;
  });
}
