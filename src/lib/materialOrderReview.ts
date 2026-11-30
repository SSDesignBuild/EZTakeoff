import type { MaterialItem } from './types';

type Values = Record<string, string | number | boolean>;
const fields = [
  ['name', 'Material', 'materialNameOverrides'],
  ['quantity', 'Quantity', 'materialQuantityOverrides'],
  ['unit', 'Unit', 'materialUnitOverrides'],
  ['stockRecommendation', 'Stock', 'materialStockOverrides'],
  ['color', 'Color', 'materialColorOverrides'],
  ['notes', 'Notes', 'materialNoteOverrides'],
] as const;

/** Saved order identity predates this review UI. Keep every separator and the
 * original (unshortened) layout label, so edits/exclusions still address it. */
export function materialOrderRowKey(item: MaterialItem): string {
  return `estimate:${item.category}::${item.name}::${item.stockRecommendation ?? ''}::${item.unit}::${item.color ?? ''}::${item.layoutLabel ?? ''}`;
}

export function materialOrderChanges(calculated: MaterialItem, ordered: MaterialItem): string[] {
  return fields.filter(([key]) => String(calculated[key] ?? '') !== String(ordered[key] ?? ''))
    .map(([, label]) => label);
}

export interface MaterialReviewSearchItem extends MaterialItem {
  categories?: string[];
  adjustmentFields?: string[];
  includesCustom?: boolean;
}
export function matchesMaterialReview(item: MaterialReviewSearchItem, query: string, category = ''): boolean {
  if (category && !(item.categories ?? [item.category]).includes(category)) return false;
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = [item.name, item.category, ...(item.categories ?? []), item.stockRecommendation,
    item.color, item.notes, item.layoutLabel, item.unit,
    ...item.cutPlan?.boards.flatMap(board => board.cuts.flatMap(cut => [cut.id, cut.location])) ?? [],
  ].join(' ').toLocaleLowerCase();
  return words.every(word => haystack.includes(word));
}

/** Reset just this calculated line. Other rows, custom items, exclusions and
 * all model geometry stay in the saved values exactly as they were. */
export function resetMaterialRowOverrides(values: Values, rowKey: string): Values {
  const next = { ...values };
  for (const [, , key] of fields) {
    if (typeof values[key] !== 'string') continue;
    try {
      const map = JSON.parse(values[key] as string);
      if (!map || typeof map !== 'object' || Array.isArray(map) || !(rowKey in map)) continue;
      delete map[rowKey];
      next[key] = JSON.stringify(map);
    } catch { /* Preserve an unrelated malformed legacy value. */ }
  }
  return next;
}

const savedOrderKeys = ['customMaterialItems', 'deletedMaterialKeys', 'removedMaterialLog',
  ...fields.map(([, , key]) => key)] as const;
export type MaterialOrderSnapshot = Record<string, string | number | boolean | undefined>;
export function captureMaterialOrder(values: Values): MaterialOrderSnapshot {
  return Object.fromEntries(savedOrderKeys.map(key => [key, values[key]]));
}
export function restoreMaterialOrder(values: Values, snapshot: MaterialOrderSnapshot): Values {
  const next = { ...values };
  for (const key of savedOrderKeys) {
    if (snapshot[key] === undefined) delete next[key];
    else next[key] = snapshot[key]!;
  }
  return next;
}
