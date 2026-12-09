/** Sentinel for empty cell values in column filter APIs (matches backend). */
export const EMPTY_FILTER_VALUE = "__empty__";

export type ColumnFiltersState = Record<string, string[]>;

export function serializeColumnFilters(filters: ColumnFiltersState | undefined): string {
  if (!filters) return "";
  const cleaned: ColumnFiltersState = {};
  for (const [key, values] of Object.entries(filters)) {
    if (values?.length) cleaned[key] = values;
  }
  return Object.keys(cleaned).length ? JSON.stringify(cleaned) : "";
}

export function displayColumnFilterValue(value: string): string {
  return value === EMPTY_FILTER_VALUE ? "(empty)" : value;
}

export function countActiveColumnFilters(filters: ColumnFiltersState | undefined): number {
  if (!filters) return 0;
  return Object.values(filters).filter((v) => v.length > 0).length;
}