"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import TablePagination from "@/components/TablePagination";
import { fetchAllSurveyResponses, fetchSurveyResponsesPage } from "@/lib/responsesApi";
import { Download, MapPin, Trash2 } from "lucide-react";
import { API_BASE_URL } from "@/lib/config";
import { FieldRecordAudio } from "@/components/FieldRecordAudio";
import WardFilterSelect, { singleFieldRecordsRealWardFromValue } from "./WardFilterSelect";
import { hasSurveyAudio } from "@/lib/audioRecording";
import {
  BASE_RECORD_COLUMNS,
  getRecordCellValue,
  type RecordColumn,
  type SurveyResponseRow,
} from "@/lib/surveyFieldKeys";
import { exportRecordsExcel } from "@/lib/surveyAudioExport";
import { questionAnswerKey, questionColumnLabel } from "@/lib/surveyText";
import { canMutateFieldRecords, canViewFieldRecordAudio } from "@/lib/adminUsers";
import { useAdminDashboardProfile } from "./AdminDashboardContext";
import { MULTI_FILTER_ALL, type MultiFilterValue } from "@/lib/multiScopeFilter";
import { isFieldSupervisorProfile, supervisorCellClass, supervisorCellText } from "@/lib/fieldRecordDisplay";

const DEFAULT_PAGE_SIZE = 50;

type Ward = { id: number; ward_name_en: string };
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
const geotagCellStyle: CSSProperties = {
  width: GEOTAG_COL_PX,
  minWidth: GEOTAG_COL_PX,
  maxWidth: GEOTAG_COL_PX,
  paddingLeft: 16,
  paddingRight: 16,
  textAlign: "center",
  boxSizing: "border-box",
};

function columnWidthStyle(key: string): CSSProperties | undefined {
  if (key === "id") return { width: 80 };
  if (key === "audio") return { width: 300 };
  if (key === "geotag") return { width: GEOTAG_COL_PX };
  return undefined;
}

function cellStyle(key: string): CSSProperties | undefined {
  if (key === "geotag") return geotagCellStyle;
  return undefined;
}

function RecordCell({
  row,
  col,
  supervisorMode,
}: {
  row: SurveyResponseRow;
  col: RecordColumn;
  supervisorMode: boolean;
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
  if (col.key === "audio") return <FieldRecordAudio surveyId={row.id} hasAudio={hasSurveyAudio(row)} />;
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

function rowReviewClass(status: string | null | undefined): string {
  if (status === "approved") return "bg-emerald-50/80";
  if (status === "rejected") return "bg-red-50/80";
  return "";
}

export default function FieldRecordsTable({ onRefresh }: Props) {
  const adminProfile = useAdminDashboardProfile();
  const supervisorMode = isFieldSupervisorProfile(adminProfile);
  const showAudio = canViewFieldRecordAudio(adminProfile);
  const canMutate = canMutateFieldRecords(adminProfile);
  const [wards, setWards] = useState<Ward[]>([]);
  const [wardFilter, setWardFilter] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [durMin, setDurMin] = useState("");
  const [durMax, setDurMax] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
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

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/wards`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setWards(data);
      })
      .catch(() => setWards([]));
  }, []);

  const singleWardForQuestions = singleFieldRecordsRealWardFromValue(wardFilter);

  useEffect(() => {
    if (!singleWardForQuestions || supervisorMode) {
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
    if (!singleWardForQuestions || supervisorMode) return [];
    return wardQuestions.map((question) => {
      const key = questionAnswerKey(question.text);
      return { key, label: questionColumnLabel(question.text), isDynamic: true, legacyKeys: key !== question.text ? [question.text] : [] };
    });
  }, [singleWardForQuestions, wardQuestions, supervisorMode]);

  const baseColumns = useMemo(() => {
    let cols = showAudio && !supervisorMode
      ? BASE_RECORD_COLUMNS
      : BASE_RECORD_COLUMNS.filter((c) => c.key !== "audio" || supervisorMode);
    if (supervisorMode) {
      cols = cols.filter((c) => c.key !== "audio" || true);
    }
    return cols;
  }, [showAudio, supervisorMode]);

  const visibleColumns = useMemo(() => [...baseColumns, ...dynamicColumns], [baseColumns, dynamicColumns]);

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
  }, [wardFilter, reviewFilter, durMin, durMax, pageSize, offset]);

  useEffect(() => {
    void reloadPage();
  }, [reloadPage]);

  useEffect(() => {
    setOffset(0);
    setSelectedIds(new Set());
    scrollRef.current?.scrollTo({ top: 0 });
  }, [wardFilter, reviewFilter, durMin, durMax, pageSize]);

  const token = () => (typeof window !== "undefined" ? localStorage.getItem("token") : null);

  const patchReview = async (id: number, review_status: string) => {
    const t = token();
    if (!t) return;
    await fetch(`${API_BASE_URL}/api/responses/${id}/review`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ review_status }),
    });
    await reloadPage();
    onRefresh?.();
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
      });
      await exportRecordsExcel(allRows, visibleColumns, "field-records.xlsx");
    } finally {
      setExporting(false);
    }
  };

  const toggleRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="ps-field-records">
      <div className="ps-field-records-toolbar flex-wrap gap-2">
        <div className="ps-field-records-toolbar-left flex-wrap gap-2">
          <span className="ps-field-records-label">Ward/Assembly</span>
          <WardFilterSelect
            wards={wards}
            value={wardFilter}
            onChange={setWardFilter}
            unassignedAssemblyCount={unassignedAssemblyCount}
            unassignedWardCount={unassignedWardCount}
            totalCount={scopedTotal}
          />
          <select
            className="rounded-md border border-slate-200 px-2 py-1.5 text-xs font-semibold"
            value={reviewFilter}
            onChange={(e) => setReviewFilter(e.target.value as ReviewFilter)}
          >
            <option value="all">All reviews</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="pending">Pending</option>
          </select>
          <label className="text-[10px] font-semibold text-slate-500">
            Duration min (sec)
            <input className="ml-1 w-16 rounded border px-1 py-0.5 text-xs" value={durMin} onChange={(e) => setDurMin(e.target.value)} />
          </label>
          <label className="text-[10px] font-semibold text-slate-500">
            max (sec)
            <input className="ml-1 w-16 rounded border px-1 py-0.5 text-xs" value={durMax} onChange={(e) => setDurMax(e.target.value)} />
          </label>
        </div>
        <div className="flex gap-2">
          {canMutate && selectedIds.size > 0 ? (
            <button type="button" onClick={deleteSelected} className="ps-field-records-export text-red-700">
              <Trash2 size={14} />
              Delete ({selectedIds.size})
            </button>
          ) : null}
          <button type="button" onClick={() => void handleExport()} disabled={exporting} className="ps-field-records-export disabled:opacity-50">
            <Download size={14} />
            {exporting ? "Exporting…" : "Export Excel"}
          </button>
        </div>
      </div>

      <p className="ps-field-records-meta">
        {loadingRows ? "Loading records…" : fetchError ? fetchError : `${total} matching record(s)`}
        {loadingQuestions && singleWardForQuestions ? " — loading ward questions…" : ""}
      </p>

      <div className="ps-field-records-table-shell">
        <div ref={scrollRef} className="ps-field-records-table-scroll">
          <table className="ps-field-records-table">
            <colgroup>
              {canMutate ? <col style={{ width: 36 }} /> : null}
              {visibleColumns.map((col) => (
                <col key={col.key} className={columnClassName(col.key, col.isDynamic)} style={columnWidthStyle(col.key)} />
              ))}
              {canMutate ? <col style={{ width: 140 }} /> : null}
            </colgroup>
            <thead>
              <tr>
                {canMutate ? <th scope="col" /> : null}
                {visibleColumns.map((col) => (
                  <th key={col.key} scope="col" title={col.label} className={columnClassName(col.key, col.isDynamic)} style={cellStyle(col.key)}>
                    <span className="ps-th-label">{col.label}</span>
                  </th>
                ))}
                {canMutate ? <th scope="col">Review</th> : null}
              </tr>
            </thead>
            <tbody>
              {loadingRows ? (
                <tr>
                  <td colSpan={visibleColumns.length + (canMutate ? 2 : 0)} className="ps-field-records-empty">
                    Loading…
                  </td>
                </tr>
              ) : responses.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + (canMutate ? 2 : 0)} className="ps-field-records-empty">
                    No records match this filter.
                  </td>
                </tr>
              ) : (
                <>
                  {responses.map((row) => (
                    <tr key={row.id} className={rowReviewClass(row.review_status)}>
                      {canMutate ? (
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(row.id)}
                            onChange={() => toggleRow(row.id)}
                            aria-label={`Select row ${row.id}`}
                          />
                        </td>
                      ) : null}
                      {visibleColumns.map((col) => (
                        <td key={`${row.id}-${col.key}`} className={columnClassName(col.key, col.isDynamic)} style={cellStyle(col.key)}>
                          <RecordCell row={row} col={col} supervisorMode={supervisorMode} />
                        </td>
                      ))}
                      {canMutate ? (
                        <td className="whitespace-nowrap">
                          <button type="button" className="text-[10px] font-bold text-emerald-700" onClick={() => patchReview(row.id, "approved")}>
                            Approve
                          </button>
                          <button type="button" className="ml-2 text-[10px] font-bold text-red-700" onClick={() => patchReview(row.id, "rejected")}>
                            Reject
                          </button>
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
          total={total}
          offset={offset}
          pageSize={pageSize}
          onPageChange={setOffset}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setOffset(0);
          }}
        />
      </div>
    </div>
  );
}