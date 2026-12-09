import { API_BASE_URL } from "@/lib/config";
import type { MultiFilterValue } from "@/lib/multiScopeFilter";
import { serializeColumnFilters, type ColumnFiltersState } from "@/lib/columnFilters";
import { buildResponsesSearchParams, type FieldRecordsQuery } from "@/lib/responsesApi";

export type ColumnValuesPage = {
  items: string[];
  total: number;
  limit: number;
  offset: number;
};

function multiToParams(prefix: "assembly" | "ward", value: MultiFilterValue): Record<string, string> {
  return {
    [`${prefix}_mode`]: value.mode,
    [`${prefix}_selected`]: value.mode === "partial" ? value.selected.join(",") : "",
  };
}

export async function fetchFieldRecordsColumnValues(
  token: string,
  args: {
    column: string;
    search: string;
    offset: number;
    limit?: number;
    wardFilter: MultiFilterValue;
    reviewFilter: string;
    durMin?: string;
    durMax?: string;
    columnFilters: ColumnFiltersState;
  },
): Promise<ColumnValuesPage> {
  const base = buildResponsesSearchParams({
    wardFilter: args.wardFilter,
    reviewFilter: args.reviewFilter,
    durMin: args.durMin,
    durMax: args.durMax,
    columnFilters: args.columnFilters,
    all: true,
  });
  base.delete("all");
  base.delete("limit");
  base.delete("offset");
  base.delete("slim");
  base.set("column", args.column);
  base.set("search", args.search);
  base.set("offset", String(args.offset));
  base.set("limit", String(args.limit ?? 30));
  const res = await fetch(`${API_BASE_URL}/api/field-records/column-values?${base}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load column filter values");
  return res.json() as Promise<ColumnValuesPage>;
}

export type VolunteerAnalysisQuery = {
  view: string;
  sort: string;
  limit: number;
  offset: number;
  assemblyFilter: MultiFilterValue;
  wardFilter: MultiFilterValue;
  columnFilters: ColumnFiltersState;
};

export function buildVolunteerAnalysisParams(query: VolunteerAnalysisQuery): URLSearchParams {
  const params = new URLSearchParams();
  params.set("view", query.view);
  params.set("sort", query.sort);
  params.set("limit", String(query.limit));
  params.set("offset", String(query.offset));
  const asm = multiToParams("assembly", query.assemblyFilter);
  const ward = multiToParams("ward", query.wardFilter);
  Object.entries({ ...asm, ...ward }).forEach(([k, v]) => {
    if (v) params.set(k, v);
  });
  const cf = serializeColumnFilters(query.columnFilters);
  if (cf) params.set("column_filters", cf);
  return params;
}

export async function fetchVolunteerAnalysisPage(
  token: string,
  query: VolunteerAnalysisQuery,
): Promise<{ items: VolunteerAnalysisRow[]; total: number; limit: number; offset: number }> {
  const params = buildVolunteerAnalysisParams(query);
  const res = await fetch(`${API_BASE_URL}/api/volunteer-analysis?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load volunteer analysis");
  return res.json();
}

export type VolunteerAnalysisRow = {
  id: string;
  name: string;
  mobile: string;
  assembly: string;
  ward: string;
  boothLabel: string;
  surveyorList: string;
  responses: number;
  surveyors: number;
  gpsTagged: number;
  male: number;
  female: number;
  other: number;
  latest: string | null;
  latestDisplay: string;
};

export async function fetchVolunteerAnalysisColumnValues(
  token: string,
  args: {
    column: string;
    view: string;
    sort: string;
    search: string;
    offset: number;
    limit?: number;
    assemblyFilter: MultiFilterValue;
    wardFilter: MultiFilterValue;
    columnFilters: ColumnFiltersState;
  },
): Promise<ColumnValuesPage> {
  const params = buildVolunteerAnalysisParams({
    view: args.view,
    sort: args.sort,
    limit: args.limit ?? 30,
    offset: args.offset,
    assemblyFilter: args.assemblyFilter,
    wardFilter: args.wardFilter,
    columnFilters: args.columnFilters,
  });
  params.set("column", args.column);
  params.set("search", args.search);
  params.set("offset", String(args.offset));
  params.set("limit", String(args.limit ?? 30));
  const res = await fetch(`${API_BASE_URL}/api/volunteer-analysis/column-values?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to load column filter values");
  return res.json() as Promise<ColumnValuesPage>;
}