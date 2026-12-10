"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import TablePagination from "@/components/TablePagination";
import { fetchAllSurveyResponses, fetchSurveyResponsesPage } from "@/lib/responsesApi";
import ColumnFilterMenu from "@/components/ColumnFilterMenu";
import { countActiveColumnFilters, type ColumnFiltersState } from "@/lib/columnFilters";
import { fetchFieldRecordsColumnValues } from "@/lib/columnFiltersApi";
import { Download, Filter, MapPin, Trash2, X } from "lucide-react";
import { API_BASE_URL } from "@/lib/config";
import { FieldRecordAudio } from "@/components/FieldRecordAudio";
import WardFilterSelect, { singleFieldRecordsRealWardFromValue } from "./WardFilterSelect";
import { hasSurveyAudio } from "@/lib/audioRecording";
import {
  BASE_RECORD_COLUMNS,
  getRecordCellValue,
  type RecordColumn,
  type SurveyResponseRow,
  surveyDurationSeconds,
} from "@/lib/surveyFieldKeys";
import { exportRecordsExcel } from "@/lib/surveyAudioExport";
import { questionAnswerKey, questionColumnLabel } from "@/lib/surveyText";
import { canExportFieldRecords, canMutateFieldRecords, canViewFieldRecordAudio } from "@/lib/adminUsers";
import { filterWardsForAdmin } from "@/lib/adminAssemblyScope";
import { useAdminDashboardProfile } from "./AdminDashboardContext";
import { MULTI_FILTER_ALL, type MultiFilterValue } from "@/lib/multiScopeFilter";
import {
  audioCaptureStatusText,
  isFieldSupervisorProfile,
  supervisorCellClass,
  supervisorCellText,
} from "@/lib/fieldRecordDisplay";

const DEFAULT_PAGE_SIZE = 50;

type Ward = { id: number; ward_name_en: string; assembly_no?: number | null };
type WardQuestion = { id: number; text: string; options: string };
type ReviewFilter = "all" | "approved" | "rejected" | "pending";

type Props = {
  onRefresh?: () => void;
};

function columnClassName(key: string, isDynamic?: boolean): string {
  if (key === "id") return "ps-col-narrow";
  if (key === "audio") return "ps-col-audio";
  if (key === "geotag") return "ps-col-geotag";
  if (key === "village" || key === "voter_of_constituency" || key === "polling_station" || key === "assembly_col" || isDynamic) {
    return "ps-col-wide";
  }
  return "";
}

const GEOTAG_COL_PX = 200;

function columnWidthStyle(key: string, isDynamic?: boolean, useAudioPlayerColumn = true): CSSProperties {
  if (key === "id") return { width: 80, minWidth: 80, maxWidth: 80 };
  if (key === "audio") {
    if (!useAudioPlayerColumn) {
      return { width: 120, minWidth: 120, maxWidth: 140 };
    }
    return { width: 300, minWidth: 300, maxWidth: 300 };
  }
  if (key === "geotag") {
    return {
      width: GEOTAG_COL_PX,
      minWidth: GEOTAG_COL_PX,
      maxWidth: GEOTAG_COL_PX,
    };
  }
  if (
    key === "village" ||
    key === "voter_of_constituency" ||
    key === "polling_station" ||
    key === "assembly_col" ||
    isDynamic
  ) {
    return { width: 200, minWidth: 160, maxWidth: 220 };
  }
  return { width: 128, minWidth: 108, maxWidth: 180 };
}

function cellStyle(key: string, isDynamic?: boolean): CSSProperties {
  const base = columnWidthStyle(key, isDynamic);
  if (key === "geotag") {
    return {
      ...base,
      paddingLeft: 16,
      paddingRight: 16,
      textAlign: "center",
    };
  }
  return base;
}

function RecordCell({
  row,
  col,
  supervisorMode,
  audioPlayerMode,
}: {
  row: SurveyResponseRow;
  col: RecordColumn;
  supervisorMode: boolean;
  audioPlayerMode: boolean;
}) {
  if (supervisorMode) {
    const text = supervisorCellText(row, col);
    return (
      <span className={`ps-cell-text ${supervisorCellClass(row, col)}`} title={text}>
        {text || "—"}
      </span>
    );
  }

  if (col.key === "id") return <span className="ps-cell-id">{row.id}</span>;
  if (col.key === "audio") {
    if (!audioPlayerMode) {
      const text = audioCaptureStatusText(row);
      return (
        <span
          className={`ps-cell-text ${hasSurveyAudio(row) ? "text-emerald-700 font-semibold" : "text-red-600 font-semibold"}`}
          title={text}
        >
          {text}
        </span>
      );
    }
    return (
      <FieldRecordAudio
        surveyId={row.id}
        hasAudio={hasSurveyAudio(row)}
        fallbackDurationSec={surveyDurationSeconds(row)}
      />
    );
  }
  if (col.key === "geotag") {
    if (row.latitude != null && row.longitude != null) {
      return (
        <div className="ps-geotag-wrap">
          <a
            href={`https://www.google.com/maps?q=${row.latitude},${row.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ps-field-records-geotag"
          >
            <MapPin size={11} />
            Open
          </a>
        </div>
      );
    }
    return <span className="ps-cell-empty">—</span>;
  }
  const value = getRecordCellValue(row, col.key, col.legacyKeys);
  return value ? (
    <span className="ps-cell-text" title={value}>
      {value}
    </span>
  ) : (
    <span className="ps-cell-empty">—</span>
  );
}

type ReviewStatus = "approved" | "rejected" | "pending";

function normalizeReviewStatus(status: string | null | undefined): ReviewStatus {
  const value = (status || "pending").trim().toLowerCase();
  if (value === "approved" || value === "rejected") return value;
  return "pending";
}

function rowReviewClass(status: string | null | undefined): string {
  const value = normalizeReviewStatus(status);
  if (value === "approved") return "is-review-approved";
  if (value === "rejected") return "is-review-rejected";
  return "is-review-pending";
}

function ReviewActionCell({
  status,
  onApprove,
  onReject,
}: {
  status: string | null | undefined;
  onApprove: () => void;
  onReject: () => void;
}) {
  const value = normalizeReviewStatus(status);
  if (value === "approved") {
    return (
      <span className="inline-flex rounded-md bg-emerald-700/10 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-900">
        Approved
      </span>
    );
  }
  if (value === "rejected") {
    return (
      <span className="inline-flex rounded-md bg-red-700/10 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-red-900">
        Rejected
      </span>
    );
  }
  return (
    <>
      <button type="button" className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900" onClick={onApprove}>
        Approve
      </button>
      <button type="button" className="ml-2 text-[10px] font-bold text-red-700 hover:text-red-900" onClick={onReject}>
        Reject
      </button>
    </>
  );
}

export default function FieldRecordsTable({ onRefresh }: Props) {
  const adminProfile = useAdminDashboardProfile();
  const supervisorMode = isFieldSupervisorProfile(adminProfile);
  const audioPlayerMode = canViewFieldRecordAudio(adminProfile);
  const canMutate = canMutateFieldRecords(adminProfile);
  const canExport = canExportFieldRecords(adminProfile);
  const [wards, setWards] = useState<Ward[]>([]);
  const [wardFilter, setWardFilter] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [durMin, setDurMin] = useState("");
  const [durMax, setDurMax] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [rowById, setRowById] = useState<Map<number, SurveyResponseRow>>(() => new Map());
  const [selectionFilterActive, setSelectionFilterActive] = useState(false);
  const [pinnedSelectionIds, setPinnedSelectionIds] = useState<Set<number>>(() => new Set());
  const [wardQuestions, setWardQuestions] = useState<WardQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [responses, setResponses] = useState<SurveyResponseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [scopedTotal, setScopedTotal] = useState(0);
  const [unassignedAssemblyCount, setUnassignedAssemblyCount] = useState(0);
  const [unassignedWardCount, setUnassignedWardCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [loadingRows, setLoadingRows] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>({});

  const scrollRef = useRef<HTMLDivElement>(null);
  const activeColumnFilterCount = countActiveColumnFilters(columnFilters);
  const token = () => (typeof window !== "undefined" ? localStorage.getItem("token") : null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/wards`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setWards(data);
      })
      .catch(() => setWards([]));
  }, []);

  const scopedWards = useMemo(
    () => filterWardsForAdmin(wards, adminProfile),
    [wards, adminProfile],
  );

  const singleWardForQuestions = singleFieldRecordsRealWardFromValue(wardFilter);

  useEffect(() => {
    if (!singleWardForQuestions) {
      setWardQuestions([]);
      return;
    }
    setLoadingQuestions(true);
    fetch(`${API_BASE_URL}/api/wards/${encodeURIComponent(singleWardForQuestions)}/questions`)
      .then((res) => res.json())
      .then((data) => setWardQuestions(Array.isArray(data) ? data : []))
      .catch(() => setWardQuestions([]))
      .finally(() => setLoadingQuestions(false));
  }, [singleWardForQuestions, supervisorMode]);

  const dynamicColumns: RecordColumn[] = useMemo(() => {
    if (!singleWardForQuestions) return [];
    return wardQuestions.map((question) => {
      const key = questionAnswerKey(question.text);
      return { key, label: questionColumnLabel(question.text), isDynamic: true, legacyKeys: key !== question.text ? [question.text] : [] };
    });
  }, [singleWardForQuestions, wardQuestions, supervisorMode]);

  const baseColumns = useMemo(() => BASE_RECORD_COLUMNS, []);

  const visibleColumns = useMemo(() => [...baseColumns, ...dynamicColumns], [baseColumns, dynamicColumns]);
  const useAudioPlayerColumn = audioPlayerMode && !supervisorMode;

  const reloadPage = useCallback(async () => {
    const t = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!t) return;
    setLoadingRows(true);
    setFetchError(null);
    try {
      const page = await fetchSurveyResponsesPage(t, {
        wardFilter,
        reviewFilter,
        durMin,
        durMax,
        columnFilters,
        limit: pageSize,
        offset,
      });
      setResponses(page.items);
      setTotal(page.total);
      setScopedTotal(page.scoped_total);
      setUnassignedAssemblyCount(page.unassigned_assembly_count);
      setUnassignedWardCount(page.unassigned_ward_count);
    } catch {
      setFetchError("Could not load field records");
    } finally {
      setLoadingRows(false);
    }
  }, [wardFilter, reviewFilter, durMin, durMax, columnFilters, pageSize, offset]);

  const fetchColumnValues = useCallback(
    (columnKey: string) => async (args: { search: string; offset: number }) => {
      const t = token();
      if (!t) return { items: [] as string[], total: 0 };
      const page = await fetchFieldRecordsColumnValues(t, {
        column: columnKey,
        search: args.search,
        offset: args.offset,
        wardFilter,
        reviewFilter,
        durMin,
        durMax,
        columnFilters,
      });
      return { items: page.items, total: page.total };
    },
    [wardFilter, reviewFilter, durMin, durMax, columnFilters],
  );

  const updateColumnFilter = (columnKey: string, values: string[]) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      if (values.length) next[columnKey] = values;
      else delete next[columnKey];
      return next;
    });
    setOffset(0);
  };

  const clearAllColumnFilters = () => {
    setColumnFilters({});
    setOffset(0);
  };

  useEffect(() => {
    void reloadPage();
  }, [reloadPage]);

  useEffect(() => {
    setOffset(0);
    setSelectedIds(new Set());
    setRowById(new Map());
    setSelectionFilterActive(false);
    setPinnedSelectionIds(new Set());
    scrollRef.current?.scrollTo({ top: 0 });
  }, [wardFilter, reviewFilter, durMin, durMax, columnFilters, pageSize]);

  useEffect(() => {
    if (selectedIds.size === 0) return;
    setRowById((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const row of responses) {
        if (selectedIds.has(row.id) && next.get(row.id) !== row) {
          next.set(row.id, row);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [responses, selectedIds]);

  const patchReview = async (id: number, review_status: string) => {
    const t = token();
    if (!t) return;
    const previous = responses;
    setResponses((rows) =>
      rows.map((row) => (row.id === id ? { ...row, review_status } : row)),
    );
    try {
      const res = await fetch(`${API_BASE_URL}/api/responses/${id}/review`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
        body: JSON.stringify({ review_status }),
      });
      if (!res.ok) {
        throw new Error("review_failed");
      }
      onRefresh?.();
    } catch {
      setResponses(previous);
      setFetchError("Could not update review status");
    }
  };

  const deleteSelected = async () => {
    if (!selectedIds.size) return;
    if (!window.confirm(`Delete ${selectedIds.size} selected record(s)? This cannot be undone.`)) return;
    const t = token();
    if (!t) return;
    await fetch(`${API_BASE_URL}/api/responses`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ids: Array.from(selectedIds) }),
    });
    setSelectedIds(new Set());
    setSelectionFilterActive(false);
    setPinnedSelectionIds(new Set());
    setRowById(new Map());
    await reloadPage();
    onRefresh?.();
  };

  const handleExport = async () => {
    const t = token();
    if (!t) return;
    setExporting(true);
    try {
      const allRows = await fetchAllSurveyResponses(t, {
        wardFilter,
        reviewFilter,
        durMin,
        durMax,
        columnFilters,
      });
      await exportRecordsExcel(allRows, visibleColumns, "field-records.xlsx");
    } finally {
      setExporting(false);
    }
  };

  const toggleRow = (id: number) => {
    const row = responses.find((r) => r.id === id);
    const willSelect = !selectedIds.has(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (willSelect) next.add(id);
      else next.delete(id);
      return next;
    });
    setRowById((prev) => {
      const next = new Map(prev);
      if (willSelect) {
        if (row) next.set(id, row);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const applySelectionFilter = () => {
    if (selectedIds.size === 0) return;
    setPinnedSelectionIds(new Set(selectedIds));
    setSelectionFilterActive(true);
    setOffset(0);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const removeSelectionFilter = () => {
    setSelectionFilterActive(false);
    setPinnedSelectionIds(new Set());
    scrollRef.current?.scrollTo({ top: 0 });
    void reloadPage();
  };

  const displayResponses = useMemo(() => {
    if (!selectionFilterActive) return responses;
    const rows: SurveyResponseRow[] = [];
    for (const id of Array.from(pinnedSelectionIds)) {
      const row = responses.find((r) => r.id === id) ?? rowById.get(id);
      if (row) rows.push(row);
    }
    rows.sort((a, b) => b.id - a.id);
    return rows;
  }, [selectionFilterActive, responses, pinnedSelectionIds, rowById]);

  const displayTotal = selectionFilterActive ? displayResponses.length : total;

  const rowsToRender = useMemo(() => {
    let rows = displayResponses;
    if (!selectionFilterActive && rows.length > pageSize) {
      rows = rows.slice(offset, offset + pageSize);
    } else if (selectionFilterActive && rows.length > pageSize) {
      rows = rows.slice(offset, offset + pageSize);
    }
    return rows;
  }, [displayResponses, selectionFilterActive, pageSize, offset]);

  return (
    <div className="ps-field-records">
      <div className="ps-field-records-toolbar flex-wrap gap-2">
        <div className="ps-field-records-toolbar-left flex min-w-0 flex-1 flex-col gap-2">
          <div className="ps-field-records-scope-row">
            <span className="ps-field-records-label shrink-0">Ward/Assembly</span>
            <WardFilterSelect
              wards={scopedWards}
              value={wardFilter}
              onChange={setWardFilter}
              unassignedAssemblyCount={unassignedAssemblyCount}
              unassignedWardCount={unassignedWardCount}
              totalCount={scopedTotal}
              className="min-w-[min(100%,280px)] max-w-md flex-1"
            />
          </div>
          <div className="ps-field-records-secondary-row">
            <div className="ps-field-records-secondary-group">
              <span className="ps-field-records-label">Review</span>
              <select
                className="ps-field-records-review-select"
                value={reviewFilter}
                onChange={(e) => setReviewFilter(e.target.value as ReviewFilter)}
              >
                <option value="all">All reviews</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            <div className="ps-field-records-secondary-divider" aria-hidden />
            <div className="ps-field-records-secondary-group ps-field-records-duration-group">
              <span className="ps-field-records-label">Duration (sec)</span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Min</span>
                  <input
                    className="ps-field-records-duration-input"
                    value={durMin}
                    onChange={(e) => setDurMin(e.target.value)}
                    placeholder="0"
                    inputMode="decimal"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Max</span>
                  <input
                    className="ps-field-records-duration-input"
                    value={durMax}
                    onChange={(e) => setDurMax(e.target.value)}
                    placeholder="Any"
                    inputMode="decimal"
                  />
                </label>
              </div>
            </div>
          </div>
          {activeColumnFilterCount > 0 ? (
            <button
              type="button"
              onClick={clearAllColumnFilters}
              className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900"
            >
              Clear all column filters ({activeColumnFilterCount})
            </button>
          ) : null}
        </div>
        <div className="flex gap-2">
          {canMutate && selectedIds.size > 0 ? (
            <button type="button" onClick={deleteSelected} className="ps-field-records-export text-red-700">
              <Trash2 size={14} />
              Delete ({selectedIds.size})
            </button>
          ) : null}
          {canExport ? (
            <button type="button" onClick={() => void handleExport()} disabled={exporting} className="ps-field-records-export disabled:opacity-50">
              <Download size={14} />
              {exporting ? "Exporting…" : "Export Excel"}
            </button>
          ) : null}
        </div>
      </div>

      <p className="ps-field-records-meta">
        {loadingRows
          ? "Loading records…"
          : fetchError
            ? fetchError
            : selectionFilterActive
              ? `Showing ${displayTotal} selected record(s) — ward/assembly filter unchanged`
              : `${total} matching record(s)`}
        {loadingQuestions && singleWardForQuestions ? " — loading ward questions…" : ""}
      </p>

      {canMutate && (selectedIds.size > 0 || selectionFilterActive) ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/80 px-3 py-2">
          {selectionFilterActive ? (
            <>
              <span className="text-[11px] font-semibold text-indigo-900">
                Viewing {pinnedSelectionIds.size} row(s) from your selection
              </span>
              <button
                type="button"
                onClick={removeSelectionFilter}
                className="ps-field-records-export border-indigo-200 text-indigo-800"
              >
                <X size={14} />
                Remove selection filter
              </button>
            </>
          ) : selectedIds.size > 0 ? (
            <>
              <span className="text-[11px] font-semibold text-indigo-900">
                {selectedIds.size} row(s) selected
              </span>
              <button
                type="button"
                onClick={applySelectionFilter}
                className="ps-field-records-export border-indigo-200 bg-white text-indigo-800"
              >
                <Filter size={14} />
                Apply filter
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="ps-field-records-table-shell">
        <div ref={scrollRef} className="ps-field-records-table-scroll">
          <table className="ps-field-records-table">
            <colgroup>
              {canMutate ? <col style={{ width: 36 }} /> : null}
              {visibleColumns.map((col) => (
                <col
                  key={col.key}
                  className={columnClassName(col.key, col.isDynamic)}
                  style={columnWidthStyle(col.key, col.isDynamic, useAudioPlayerColumn)}
                />
              ))}
              {canMutate ? <col style={{ width: 140 }} /> : null}
            </colgroup>
            <thead>
              <tr>
                {canMutate ? <th scope="col" className="ps-col-select" /> : null}
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={columnClassName(col.key, col.isDynamic)}
                    style={cellStyle(col.key, col.isDynamic)}
                  >
                    <ColumnFilterMenu
                      columnKey={col.key}
                      label={col.label}
                      selected={columnFilters[col.key] ?? []}
                      onChange={(values) => updateColumnFilter(col.key, values)}
                      fetchPage={fetchColumnValues(col.key)}
                      disabled={loadingRows}
                      tone="light"
                    />
                  </th>
                ))}
                {canMutate ? <th scope="col" className="ps-col-review">Review</th> : null}
              </tr>
            </thead>
            <tbody>
              {loadingRows ? (
                <tr>
                  <td colSpan={visibleColumns.length + (canMutate ? 2 : 0)} className="ps-field-records-empty">
                    Loading…
                  </td>
                </tr>
              ) : rowsToRender.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + (canMutate ? 2 : 0)} className="ps-field-records-empty">
                    {selectionFilterActive ? "No selected rows to show." : "No records match this filter."}
                  </td>
                </tr>
              ) : (
                <>
                  {rowsToRender.map((row) => (
                    <tr key={row.id} className={rowReviewClass(row.review_status)}>
                      {canMutate ? (
                        <td className="ps-col-select">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(row.id)}
                            onChange={() => toggleRow(row.id)}
                            aria-label={`Select row ${row.id}`}
                          />
                        </td>
                      ) : null}
                      {visibleColumns.map((col) => (
                        <td
                          key={`${row.id}-${col.key}`}
                          className={columnClassName(col.key, col.isDynamic)}
                          style={cellStyle(col.key, col.isDynamic)}
                        >
                          <RecordCell
                            row={row}
                            col={col}
                            supervisorMode={supervisorMode}
                            audioPlayerMode={audioPlayerMode}
                          />
                        </td>
                      ))}
                      {canMutate ? (
                        <td className="ps-col-review whitespace-nowrap">
                          <ReviewActionCell
                            status={row.review_status}
                            onApprove={() => void patchReview(row.id, "approved")}
                            onReject={() => void patchReview(row.id, "rejected")}
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          total={displayTotal}
          offset={selectionFilterActive ? 0 : offset}
          pageSize={pageSize}
          onPageChange={setOffset}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setOffset(0);
          }}
          pageSizeOptions={[25, 50, 100]}
        />
      </div>
    </div>
  );
}