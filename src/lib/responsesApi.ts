import { API_BASE_URL } from "@/lib/config";
import type { SurveyResponseRow } from "@/lib/surveyFieldKeys";
import type { MultiFilterValue } from "@/lib/multiScopeFilter";
import { serializeColumnFilters, type ColumnFiltersState } from "@/lib/columnFilters";

export type PaginatedSurveys = {
  items: SurveyResponseRow[];
  total: number;
  limit: number;
  offset: number;
  scoped_total: number;
  unassigned_assembly_count: number;
  unassigned_ward_count: number;
};

export type FieldRecordsQuery = {
  wardFilter: MultiFilterValue;
  reviewFilter: string;
  durMin?: string;
  durMax?: string;
  columnFilters?: ColumnFiltersState;
  limit?: number;
  offset?: number;
  all?: boolean;
  slim?: boolean;
};

function wardQueryParams(wardFilter: MultiFilterValue): { ward_mode: string; ward_selected: string } {
  return {
    ward_mode: wardFilter.mode,
    ward_selected: wardFilter.mode === "partial" ? wardFilter.selected.join(",") : "",
  };
}

function parseDurationInput(raw: string | undefined): number | undefined {
  const trimmed = (raw || "").trim();
  if (!trimmed) return undefined;
  const n = parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return trimmed.includes(".") ? n : n * 60;
}

export function buildResponsesSearchParams(query: FieldRecordsQuery): URLSearchParams {
  const ward = wardQueryParams(query.wardFilter);
  const params = new URLSearchParams();
  params.set("ward_mode", ward.ward_mode);
  if (ward.ward_selected) params.set("ward_selected", ward.ward_selected);
  const review = (query.reviewFilter || "all").trim();
  if (review !== "all") params.set("review_status", review);
  const dMin = parseDurationInput(query.durMin);
  const dMax = parseDurationInput(query.durMax);
  if (dMin != null) params.set("dur_min", String(dMin));
  if (dMax != null) params.set("dur_max", String(dMax));
  const cf = serializeColumnFilters(query.columnFilters ?? {});
  if (cf) params.set("column_filters", cf);
  if (query.all) {
    params.set("all", "1");
  }
  if (query.slim) {
    params.set("slim", "1");
  }
  if (!query.all) {
    params.set("limit", String(query.limit ?? 50));
    params.set("offset", String(query.offset ?? 0));
  }
  return params;
}

export function normalizePaginatedSurveys(
  payload: unknown,
  fallbackLimit = 50,
  fallbackOffset = 0,
): PaginatedSurveys {
  if (Array.isArray(payload)) {
    const items = payload as SurveyResponseRow[];
    return {
      items,
      total: items.length,
      limit: items.length || fallbackLimit,
      offset: fallbackOffset,
      scoped_total: items.length,
      unassigned_assembly_count: 0,
      unassigned_ward_count: 0,
    };
  }
  if (payload && typeof payload === "object") {
    const p = payload as Record<string, unknown>;
    const items = Array.isArray(p.items) ? (p.items as SurveyResponseRow[]) : [];
    return {
      items,
      total: typeof p.total === "number" ? p.total : items.length,
      limit: typeof p.limit === "number" ? p.limit : fallbackLimit,
      offset: typeof p.offset === "number" ? p.offset : fallbackOffset,
      scoped_total: typeof p.scoped_total === "number" ? p.scoped_total : items.length,
      unassigned_assembly_count:
        typeof p.unassigned_assembly_count === "number" ? p.unassigned_assembly_count : 0,
      unassigned_ward_count:
        typeof p.unassigned_ward_count === "number" ? p.unassigned_ward_count : 0,
    };
  }
  return {
    items: [],
    total: 0,
    limit: fallbackLimit,
    offset: fallbackOffset,
    scoped_total: 0,
    unassigned_assembly_count: 0,
    unassigned_ward_count: 0,
  };
}

export async function fetchSurveyResponsesPage(
  token: string,
  query: FieldRecordsQuery,
): Promise<PaginatedSurveys> {
  const params = buildResponsesSearchParams(query);
  const limit = query.limit ?? 50;
  const offset = query.offset ?? 0;
  const res = await fetch(`${API_BASE_URL}/api/responses?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("Failed to fetch responses");
  }
  return normalizePaginatedSurveys(await res.json(), limit, offset);
}

export async function fetchAllSurveyResponses(
  token: string,
  query: Omit<FieldRecordsQuery, "limit" | "offset" | "all"> = {
    wardFilter: { mode: "all", selected: [] },
    reviewFilter: "all",
  },
  options?: { slim?: boolean },
): Promise<SurveyResponseRow[]> {
  const page = await fetchSurveyResponsesPage(token, {
    ...query,
    all: true,
    slim: options?.slim,
  });
  return page.items;
}