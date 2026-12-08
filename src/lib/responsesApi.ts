import { API_BASE_URL } from "@/lib/config";
import type { SurveyResponseRow } from "@/lib/surveyFieldKeys";
import type { MultiFilterValue } from "@/lib/multiScopeFilter";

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
  limit?: number;
  offset?: number;
  all?: boolean;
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
  if (query.all) {
    params.set("all", "1");
  } else {
    params.set("limit", String(query.limit ?? 50));
    params.set("offset", String(query.offset ?? 0));
  }
  return params;
}

export async function fetchSurveyResponsesPage(
  token: string,
  query: FieldRecordsQuery,
): Promise<PaginatedSurveys> {
  const params = buildResponsesSearchParams(query);
  const res = await fetch(`${API_BASE_URL}/api/responses?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error("Failed to fetch responses");
  }
  return res.json() as Promise<PaginatedSurveys>;
}

export async function fetchAllSurveyResponses(
  token: string,
  query: Omit<FieldRecordsQuery, "limit" | "offset" | "all"> = {
    wardFilter: { mode: "all", selected: [] },
    reviewFilter: "all",
  },
): Promise<SurveyResponseRow[]> {
  const page = await fetchSurveyResponsesPage(token, { ...query, all: true });
  return page.items;
}