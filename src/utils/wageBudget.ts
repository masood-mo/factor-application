import { WageCategory, WagePayment } from '../types';

/**
 * Wage categories all sit under the single "حقوق و دستمزد" budget row.
 * Each category reserves a percentage of the budget-eligible income; the wage row percentage is their sum.
 * Without any category the old single wage percentage from the settings is used.
 */

export function wagePercentageOf(categories: WageCategory[], fallbackPercentage: number): number {
  if (!categories || categories.length === 0) return Number(fallbackPercentage) || 0;
  // round to avoid 0.1 + 0.2 style float noise in the UI
  return Math.round(categories.reduce((s, c) => s + (Number(c.percentage) || 0), 0) * 100) / 100;
}

export interface WageCategoryRow {
  id: string;
  name: string;
  percentage: number;
  allocatedBudget: number;
  actualSpent: number;
  variance: number;
  usagePercent: number;
}

export interface WageCategoryBudget {
  rows: WageCategoryRow[];
  /** payments without a (still existing) category: they count in the wage total but have no ceiling */
  uncategorizedSpent: number;
}

export function buildWageCategoryBudget(
  categories: WageCategory[],
  wages: WagePayment[],
  budgetIncome: number
): WageCategoryBudget {
  const ids = new Set(categories.map((c) => c.id));
  const spent = new Map<string, number>();
  let uncategorizedSpent = 0;
  for (const w of wages) {
    const amount = Number(w.amount) || 0;
    if (w.categoryId && ids.has(w.categoryId)) spent.set(w.categoryId, (spent.get(w.categoryId) || 0) + amount);
    else uncategorizedSpent += amount;
  }
  const rows = categories.map((c) => {
    const allocatedBudget = (budgetIncome * (Number(c.percentage) || 0)) / 100;
    const actualSpent = spent.get(c.id) || 0;
    return {
      id: c.id,
      name: c.name,
      percentage: Number(c.percentage) || 0,
      allocatedBudget,
      actualSpent,
      variance: allocatedBudget - actualSpent,
      usagePercent: allocatedBudget > 0 ? (actualSpent / allocatedBudget) * 100 : 0
    };
  });
  return { rows, uncategorizedSpent };
}

/** All-time paid amount per category (for the wages screen). Key '' = uncategorized. */
export function sumWagesByCategory(categories: WageCategory[], wages: WagePayment[]): Record<string, number> {
  const ids = new Set(categories.map((c) => c.id));
  const out: Record<string, number> = { '': 0 };
  categories.forEach((c) => (out[c.id] = 0));
  for (const w of wages) {
    const key = w.categoryId && ids.has(w.categoryId) ? w.categoryId : '';
    out[key] += Number(w.amount) || 0;
  }
  return out;
}
