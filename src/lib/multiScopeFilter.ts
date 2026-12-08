/** Multi-select filters: all (no filter), none (zero rows), partial (OR match). */

import type { SurveyResponseRow } from "@/lib/surveyFieldKeys";
import {
  FIELD_RECORDS_UNASSIGNED_ASSEMBLY,
  FIELD_RECORDS_UNASSIGNED_WARD,
} from "@/lib/fieldRecordsFilter";

export const UNASSIGNED_ASSEMBLY_SCOPE = "__unassigned__";
export const UNASSIGNED_WARD_SCOPE = "__unassigned__";

export type MultiFilterValue = {
  mode: "all" | "none" | "partial";
  selected: string[];
};

export const MULTI_FILTER_ALL: MultiFilterValue = { mode: "all", selected: [] };
export const MULTI_FILTER_NONE: MultiFilterValue = { mode: "none", selected: [] };

export function multiFilterIsAll(value: MultiFilterValue): boolean {
  return value.mode === "all";
}

export function optionAppearsSelected(value: MultiFilterValue, optionValue: string, allValues: string[]): boolean {
  if (value.mode === "all") return true;
  if (value.mode === "none") return false;
  return value.selected.includes(optionValue);
}

export function toggleMultiAll(value: MultiFilterValue, allValues: string[]): MultiFilterValue {
  if (value.mode === "all") {
    return MULTI_FILTER_NONE;
  }
  return MULTI_FILTER_ALL;
}

export function clearMultiSelection(): MultiFilterValue {
  return MULTI_FILTER_NONE;
}

export function toggleMultiOption(value: MultiFilterValue, optionValue: string, allValues: string[]): MultiFilterValue {
  if (value.mode === "all") {
    const selected = allValues.filter((v) => v !== optionValue);
    return { mode: "partial", selected };
  }
  if (value.mode === "none") {
    return { mode: "partial", selected: [optionValue] };
  }
  if (value.selected.includes(optionValue)) {
    const next = value.selected.filter((v) => v !== optionValue);
    if (next.length === 0) return MULTI_FILTER_NONE;
    if (allValues.length > 0 && allValues.every((v) => next.includes(v))) {
      return MULTI_FILTER_ALL;
    }
    return { mode: "partial", selected: next };
  }
  const next = [...value.selected, optionValue];
  if (allValues.length > 0 && allValues.every((v) => next.includes(v))) {
    return MULTI_FILTER_ALL;
  }
  return { mode: "partial", selected: next };
}

export function filterRowsByAssemblySelection<T>(
  rows: T[],
  value: MultiFilterValue,
  getAssembly: (row: T) => string,
): T[] {
  if (value.mode === "all") return rows;
  if (value.mode === "none") return [];
  return rows.filter((row) => {
    const asm = getAssembly(row)?.trim() || "";
    if (!asm) return value.selected.includes(UNASSIGNED_ASSEMBLY_SCOPE);
    return value.selected.includes(asm);
  });
}

export function filterRowsByWardSelection<T>(
  rows: T[],
  value: MultiFilterValue,
  getWard: (row: T) => string,
): T[] {
  if (value.mode === "all") return rows;
  if (value.mode === "none") return [];
  return rows.filter((row) => {
    const ward = getWard(row)?.trim() || "";
    if (!ward) return value.selected.includes(UNASSIGNED_WARD_SCOPE);
    return value.selected.includes(ward);
  });
}

export function filterFieldRecordsByWardValue(
  responses: SurveyResponseRow[],
  value: MultiFilterValue,
): SurveyResponseRow[] {
  if (value.mode === "all") return responses;
  if (value.mode === "none") return [];
  return responses.filter((row) => {
    if (value.selected.includes(FIELD_RECORDS_UNASSIGNED_ASSEMBLY) && !row.assembly?.trim()) return true;
    if (value.selected.includes(FIELD_RECORDS_UNASSIGNED_WARD) && !row.gba_ward?.trim()) return true;
    const ward = row.gba_ward?.trim() || "";
    return Boolean(ward) && value.selected.includes(ward);
  });
}

export function multiFilterTriggerLabel(
  value: MultiFilterValue,
  allLabel: string,
  options: { value: string; label: string }[],
): string {
  if (value.mode === "all") return allLabel;
  if (value.mode === "none") return "None selected";
  if (value.selected.length === 1) {
    const match = options.find((o) => o.value === value.selected[0]);
    return match?.label ?? value.selected[0];
  }
  return `${value.selected.length} selected`;
}

export function scopeFilterLabel(value: MultiFilterValue, allLabel: string): string {
  if (value.mode === "all") return allLabel;
  if (value.mode === "none") return "None selected";
  if (value.selected.length === 1) {
    const v = value.selected[0];
    if (v === UNASSIGNED_ASSEMBLY_SCOPE) return "Unassigned Assembly";
    if (v === UNASSIGNED_WARD_SCOPE) return "Unassigned Ward";
    return v;
  }
  return `${value.selected.length} filters`;
}