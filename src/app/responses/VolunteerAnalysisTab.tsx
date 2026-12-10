"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import TablePagination from "@/components/TablePagination";
import {
  BarChart3,
  Download,
  MapPinned,
  MapPin,
  RefreshCw,
  Users,
} from "lucide-react";
import type { SurveyResponseRow } from "@/lib/surveyFieldKeys";
import {
  buildWardToAssemblyMap,
  effectiveAssembly,
  type AssemblyRef,
  type WardAssemblyRef,
} from "@/lib/surveyAssembly";
import { API_BASE_URL } from "@/lib/config";
import SurveyCoverageMap, { type SurveyMapPoint } from "./SurveyCoverageMap";
import { useAdminDashboardProfile } from "./AdminDashboardContext";
import {
  allowedAssemblyNos,
  assemblyNameMatchesAllowedScope,
  filterAssembliesForAdmin,
  filterWardsForAdmin,
  isAssemblyScopedAdmin,
  type AssemblyPick,
} from "@/lib/adminAssemblyScope";
import MultiFilterSelect from "./MultiFilterSelect";
import {
  UNASSIGNED_ASSEMBLY_SCOPE,
  UNASSIGNED_WARD_SCOPE,
  filterRowsByAssemblySelection,
  filterRowsByWardSelection,
  MULTI_FILTER_ALL,
  type MultiFilterValue,
} from "@/lib/multiScopeFilter";
import { canDownloadVolunteerCsv } from "@/lib/adminUsers";
import ColumnFilterMenu from "@/components/ColumnFilterMenu";
import { countActiveColumnFilters, type ColumnFiltersState } from "@/lib/columnFilters";
import {
  fetchVolunteerAnalysisColumnValues,
  fetchVolunteerAnalysisPage,
  type VolunteerAnalysisRow,
} from "@/lib/columnFiltersApi";

type AnalysisView = "surveyor" | "ward" | "date" | "booth";
type DisplayMode = "table" | "map";
type SortOption = "name" | "responses" | "latest";

type AggregateRow = {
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
  points: SurveyResponseRow[];
};

function normalise(value: string | null | undefined, fallback: string) {
  return value?.trim() || fallback;
}

function isLocationCaptured(row: SurveyResponseRow) {
  return Number.isFinite(row.latitude) && Number.isFinite(row.longitude);
}

function incrementGender(row: AggregateRow, gender: string | null) {
  const value = gender?.trim().toLowerCase() || "";
  if (value.startsWith("m")) row.male += 1;
  else if (value.startsWith("f")) row.female += 1;
  else row.other += 1;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
}

function istDayKey(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function formatIstDay(dayKey: string) {
  const [y, m, d] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function surveyorLabel(name: string, mobile: string) {
  const team = mobile && mobile !== "-" ? mobile : "—";
  return `${name} (${team})`;
}

function distinctSurveyorsList(points: SurveyResponseRow[]): string {
  const map = new Map<string, string>();
  points.forEach((row) => {
    const name = normalise(row.surveyor_name, "Unassigned surveyor");
    const mobile = normalise(row.surveyor_mobile, "-");
    map.set(`${name}::${mobile}`, surveyorLabel(name, mobile));
  });
  return Array.from(map.values()).join(", ");
}

function formatCoordinate(value: number | null) {
  return typeof value === "number" ? value.toFixed(5) : "-";
}

function createSurveyorRows(rows: SurveyResponseRow[]): AggregateRow[] {
  const aggregated = new Map<string, AggregateRow>();

  rows.forEach((row) => {
    const name = normalise(row.surveyor_name, "Unassigned surveyor");
    const mobile = normalise(row.surveyor_mobile, "-");
    const id = `${name}::${mobile}`;
    const current = aggregated.get(id) ?? {
      id,
      name,
      mobile,
      assembly: "",
      ward: "",
      boothLabel: "",
      surveyorList: "",
      responses: 0,
      surveyors: 1,
      gpsTagged: 0,
      male: 0,
      female: 0,
      other: 0,
      latest: null,
      points: [],
    };
    current.responses += 1;
    current.gpsTagged += Number(isLocationCaptured(row));
    incrementGender(current, row.interviewer_gender);
    current.points.push(row);
    if (!current.latest || new Date(row.created_at).getTime() > new Date(current.latest).getTime()) {
      current.latest = row.created_at;
    }
    aggregated.set(id, current);
  });

  return Array.from(aggregated.values());
}

function createWardRows(rows: SurveyResponseRow[]): AggregateRow[] {
  const aggregated = new Map<string, AggregateRow>();

  rows.forEach((row) => {
    const assembly = normalise(row.assembly, "Unassigned assembly"); // row already enriched when passed in
    const ward = normalise(row.gba_ward, "Unassigned ward");
    const id = `${assembly}::${ward}`;
    const current = aggregated.get(id) ?? {
      id,
      name: ward,
      mobile: "",
      assembly,
      ward,
      boothLabel: "",
      surveyorList: "",
      responses: 0,
      surveyors: 0,
      gpsTagged: 0,
      male: 0,
      female: 0,
      other: 0,
      latest: null,
      points: [],
    };
    current.responses += 1;
    current.gpsTagged += Number(isLocationCaptured(row));
    incrementGender(current, row.interviewer_gender);
    current.points.push(row);
    if (!current.latest || new Date(row.created_at).getTime() > new Date(current.latest).getTime()) {
      current.latest = row.created_at;
    }
    aggregated.set(id, current);
  });

  return Array.from(aggregated.values()).map((row) => ({
    ...row,
    surveyors: new Set(
      row.points.map((point) => `${normalise(point.surveyor_name, "Unassigned surveyor")}::${normalise(point.surveyor_mobile, "-")}`)
    ).size,
  }));
}

function createDateRows(rows: SurveyResponseRow[]): AggregateRow[] {
  const aggregated = new Map<string, AggregateRow>();
  rows.forEach((row) => {
    const day = istDayKey(row.created_at);
    const id = day;
    const current = aggregated.get(id) ?? {
      id,
      name: formatIstDay(day),
      mobile: "",
      assembly: "",
      ward: "",
      boothLabel: "",
      surveyorList: "",
      responses: 0,
      surveyors: 0,
      gpsTagged: 0,
      male: 0,
      female: 0,
      other: 0,
      latest: null,
      points: [],
    };
    current.responses += 1;
    current.gpsTagged += Number(isLocationCaptured(row));
    incrementGender(current, row.interviewer_gender);
    current.points.push(row);
    if (!current.latest || new Date(row.created_at).getTime() > new Date(current.latest).getTime()) {
      current.latest = row.created_at;
    }
    aggregated.set(id, current);
  });
  return Array.from(aggregated.values()).map((row) => ({
    ...row,
    surveyors: new Set(
      row.points.map((point) => `${normalise(point.surveyor_name, "Unassigned surveyor")}::${normalise(point.surveyor_mobile, "-")}`),
    ).size,
  }));
}

function createBoothRows(rows: SurveyResponseRow[]): AggregateRow[] {
  const aggregated = new Map<string, AggregateRow>();
  rows.forEach((row) => {
    const assembly = normalise(row.assembly, "Unassigned assembly");
    const ward = normalise(row.gba_ward, "Unassigned ward");
    const boothNo = normalise(row.polling_station_number, "");
    const boothName = normalise(row.polling_station_name, "");
    const boothLabel =
      boothNo && boothName ? `${boothNo} - ${boothName}` : boothNo || boothName || "Unknown booth";
    const id = `${assembly}::${ward}::${boothNo}::${boothName}`;
    const current = aggregated.get(id) ?? {
      id,
      name: boothLabel,
      mobile: "",
      assembly,
      ward,
      boothLabel,
      surveyorList: "",
      responses: 0,
      surveyors: 0,
      gpsTagged: 0,
      male: 0,
      female: 0,
      other: 0,
      latest: null,
      points: [],
    };
    current.responses += 1;
    current.gpsTagged += Number(isLocationCaptured(row));
    incrementGender(current, row.interviewer_gender);
    current.points.push(row);
    if (!current.latest || new Date(row.created_at).getTime() > new Date(current.latest).getTime()) {
      current.latest = row.created_at;
    }
    aggregated.set(id, current);
  });
  return Array.from(aggregated.values()).map((row) => ({
    ...row,
    surveyorList: distinctSurveyorsList(row.points),
    surveyors: new Set(
      row.points.map((point) => `${normalise(point.surveyor_name, "Unassigned surveyor")}::${normalise(point.surveyor_mobile, "-")}`),
    ).size,
  }));
}

function csvEscape(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

type AnalysisColumn = { key: string; label: string };

function analysisTableColumns(view: AnalysisView): AnalysisColumn[] {
  const metrics: AnalysisColumn[] = [
    { key: "responses", label: "Responses" },
    { key: "gpsTagged", label: "GPS" },
    { key: "male", label: "Male" },
    { key: "female", label: "Female" },
    { key: "other", label: "Other" },
    { key: "latest", label: "Latest survey" },
  ];
  if (view === "surveyor") {
    return [{ key: "name", label: "Surveyor" }, { key: "mobile", label: "Mobile" }, ...metrics];
  }
  if (view === "date") {
    return [{ key: "name", label: "Date" }, { key: "surveyors", label: "Surveyors" }, ...metrics];
  }
  if (view === "booth") {
    return [
      { key: "assembly", label: "Assembly" },
      { key: "ward", label: "Ward" },
      { key: "boothLabel", label: "Polling Station" },
      { key: "responses", label: "Responses" },
      { key: "surveyors", label: "Surveyors" },
      { key: "surveyorList", label: "Surveyor names" },
      ...metrics.filter((c) => c.key !== "responses"),
    ];
  }
  return [
    { key: "assembly", label: "Assembly" },
    { key: "ward", label: "Ward" },
    { key: "responses", label: "Responses" },
    { key: "surveyors", label: "Surveyors" },
    ...metrics.filter((c) => c.key !== "responses"),
  ];
}

function cellForRow(row: VolunteerAnalysisRow, key: string): string | number {
  const raw = row[key as keyof VolunteerAnalysisRow];
  if (key === "latest") return row.latestDisplay || formatDate(row.latest);
  if (raw === null || raw === undefined) return "";
  return raw as string | number;
}

export default function VolunteerAnalysisTab({ responses }: { responses: SurveyResponseRow[] }) {
  const adminProfile = useAdminDashboardProfile();
  const [selectedAssemblies, setSelectedAssemblies] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
  const [selectedWards, setSelectedWards] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
  const [view, setView] = useState<AnalysisView>("surveyor");
  const [sort, setSort] = useState<SortOption>("responses");
  const [mode, setMode] = useState<DisplayMode>("table");
  const [refreshKey, setRefreshKey] = useState(0);
  const [tableOffset, setTableOffset] = useState(0);
  const [tablePageSize, setTablePageSize] = useState(25);
  const [wardToAssembly, setWardToAssembly] = useState<Map<string, string>>(() => new Map());
  const [assemblyCatalog, setAssemblyCatalog] = useState<AssemblyPick[]>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>({});
  const [tableRows, setTableRows] = useState<VolunteerAnalysisRow[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tableLoading, setTableLoading] = useState(false);
  const tableColumns = useMemo(() => analysisTableColumns(view), [view]);
  const activeColumnFilterCount = countActiveColumnFilters(columnFilters);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_BASE_URL}/api/wards`).then((res) => res.json()),
      fetch(`${API_BASE_URL}/api/assemblies`).then((res) => res.json()),
    ])
      .then(([wardsRaw, assembliesRaw]) => {
        if (!active) return;
        const wardsAll = Array.isArray(wardsRaw) ? (wardsRaw as WardAssemblyRef[]) : [];
        const assembliesAll = Array.isArray(assembliesRaw) ? (assembliesRaw as AssemblyRef[]) : [];
        const wards = filterWardsForAdmin(wardsAll, adminProfile);
        const assemblies = filterAssembliesForAdmin(assembliesAll, adminProfile);
        setAssemblyCatalog(assemblies);
        setWardToAssembly(buildWardToAssemblyMap(wards, assemblies));
      })
      .catch(() => {
        if (active) setWardToAssembly(new Map());
      });
    return () => {
      active = false;
    };
  }, [adminProfile]);

  const assemblyForRow = useMemo(
    () => (row: SurveyResponseRow) => effectiveAssembly(row, wardToAssembly),
    [wardToAssembly]
  );

  const assemblies = useMemo(() => {
    // Start from the permitted assembly catalog, not just response rows. A
    // field supervisor can be assigned to an assembly with no entries yet.
    const catalogValues = assemblyCatalog
      .map((item) => (item.assembly_name_en || `Assembly ${item.assembly_no}`).trim())
      .filter(Boolean);
    const responseValues = responses.map((row) => assemblyForRow(row)).filter(Boolean);
    const values = Array.from(new Set([...catalogValues, ...responseValues])).sort();
    if (isAssemblyScopedAdmin(adminProfile)) {
      return values.filter((name) => assemblyNameMatchesAllowedScope(name, adminProfile, assemblyCatalog));
    }
    return values;
  }, [responses, assemblyForRow, adminProfile, assemblyCatalog]);

  useEffect(() => {
    const allowed = allowedAssemblyNos(adminProfile);
    if (allowed === null || allowed.length === 0) return;
    const allowedSet = new Set(allowed);
    const assignedLabels = assemblyCatalog
      .filter((assembly) => allowedSet.has(Number(assembly.assembly_no)))
      .map((assembly) => (assembly.assembly_name_en || `Assembly ${assembly.assembly_no}`).trim())
      .filter(Boolean);
    if (!assignedLabels.length) return;
    setSelectedAssemblies({ mode: "partial", selected: assignedLabels });
    setSelectedWards(MULTI_FILTER_ALL);
  }, [adminProfile, assemblyCatalog]);
  const unassignedAssemblyCount = useMemo(
    () => responses.filter((row) => !assemblyForRow(row)).length,
    [responses, assemblyForRow]
  );
  const scopedByAssembly = useMemo(
    () =>
      filterRowsByAssemblySelection(responses, selectedAssemblies, (row) => assemblyForRow(row) || ""),
    [responses, selectedAssemblies, assemblyForRow, refreshKey],
  );
  const wards = useMemo(
    () =>
      (Array.from(new Set(scopedByAssembly.map((row) => row.gba_ward?.trim()).filter(Boolean))) as string[]).sort(),
    [scopedByAssembly],
  );
  const unassignedWardCount = useMemo(
    () => scopedByAssembly.filter((row) => !row.gba_ward?.trim()).length,
    [scopedByAssembly],
  );
  const filteredResponses = useMemo(
  () => filterRowsByWardSelection(scopedByAssembly, selectedWards, (row) => row.gba_ward ?? ""),
  [scopedByAssembly, selectedWards],
  );
  const assemblyOptions = useMemo(
    () =>
      assemblies.map((item) => ({
        value: item,
        label: `${item} (${responses.filter((row) => assemblyForRow(row) === item).length})`,
      })),
    [assemblies, responses, assemblyForRow],
  );
  const wardOptions = useMemo(() => {
    const options = wards.map((item) => ({
      value: item,
      label: `${item} (${scopedByAssembly.filter((row) => row.gba_ward?.trim() === item).length})`,
    }));
    if (unassignedWardCount > 0) {
      options.push({ value: UNASSIGNED_WARD_SCOPE, label: `Unassigned Ward (${unassignedWardCount})` });
    }
    return options;
  }, [wards, scopedByAssembly, unassignedWardCount]);
  useEffect(() => {
    setTableOffset(0);
    setColumnFilters({});
  }, [view, sort, selectedAssemblies, selectedWards, tablePageSize]);

  const loadAnalysisTable = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return;
    setTableLoading(true);
    try {
      const page = await fetchVolunteerAnalysisPage(token, {
        view,
        sort,
        limit: tablePageSize,
        offset: tableOffset,
        assemblyFilter: selectedAssemblies,
        wardFilter: selectedWards,
        columnFilters,
      });
      setTableRows(page.items);
      setTableTotal(page.total);
    } catch {
      setTableRows([]);
      setTableTotal(0);
    } finally {
      setTableLoading(false);
    }
  }, [view, sort, tablePageSize, tableOffset, selectedAssemblies, selectedWards, columnFilters]);

  useEffect(() => {
    void loadAnalysisTable();
  }, [loadAnalysisTable]);

  const fetchColumnValues = useCallback(
    (columnKey: string) => async (args: { search: string; offset: number }) => {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      if (!token) return { items: [] as string[], total: 0 };
      const page = await fetchVolunteerAnalysisColumnValues(token, {
        column: columnKey,
        view,
        sort,
        search: args.search,
        offset: args.offset,
        assemblyFilter: selectedAssemblies,
        wardFilter: selectedWards,
        columnFilters,
      });
      return { items: page.items, total: page.total };
    },
    [view, sort, selectedAssemblies, selectedWards, columnFilters],
  );

  const updateColumnFilter = (columnKey: string, values: string[]) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      if (values.length) next[columnKey] = values;
      else delete next[columnKey];
      return next;
    });
    setTableOffset(0);
  };

  const clearAllColumnFilters = () => {
    setColumnFilters({});
    setTableOffset(0);
  };

  const gpsPoints = useMemo(
    () => filteredResponses.filter(isLocationCaptured),
    [filteredResponses]
  );
  const mapPoints = useMemo<SurveyMapPoint[]>(() => gpsPoints.map((point) => ({
    id: point.id,
    name: normalise(point.interviewer_name, "Unnamed respondent"),
    surveyor: normalise(point.surveyor_name, "Unassigned surveyor"),
    assembly: normalise(assemblyForRow(point) || point.assembly, "Unassigned assembly"),
    ward: normalise(point.gba_ward, "Unassigned ward"),
    gender: point.interviewer_gender,
    latitude: point.latitude as number,
    longitude: point.longitude as number,
    submittedAt: point.created_at,
  })), [gpsPoints, assemblyForRow]);
  const summary = useMemo(() => ({
    responses: filteredResponses.length,
    surveyors: new Set(filteredResponses.map((row) => `${normalise(row.surveyor_name, "Unassigned surveyor")}::${normalise(row.surveyor_mobile, "-")}`)).size,
    gpsTagged: gpsPoints.length,
    wards: new Set(filteredResponses.map((row) => row.gba_ward?.trim()).filter(Boolean)).size,
  }), [filteredResponses, gpsPoints]);

  const downloadCsv = async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  if (!token) return;
  const all = await fetchVolunteerAnalysisPage(token, {
    view,
    sort,
    limit: 10000,
    offset: 0,
    assemblyFilter: selectedAssemblies,
    wardFilter: selectedWards,
    columnFilters,
  });
  const rows = all.items;
    const heading = tableColumns.map((c) => c.label);
    const data = rows.map((row) => tableColumns.map((col) => cellForRow(row, col.key)));
    const csv = [heading, ...data].map((line) => line.map(csvEscape).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `survey-volunteer-analysis-${view}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section className="space-y-3">
      <div className="ps-premium-card p-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex items-center gap-2 text-slate-900">
              <span className="ps-premium-icon rounded-lg p-2"><BarChart3 className="h-4 w-4" /></span>
              <div>
                <h2 className="text-sm font-bold">Volunteer Analysis</h2>
                <p className="text-xs text-slate-500">Survey activity, respondent coverage and captured GPS locations.</p>
              </div>
            </div>
          </div>
          {canDownloadVolunteerCsv(adminProfile) ? (
            <button
              type="button"
              onClick={() => void downloadCsv()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              <Download className="h-3.5 w-3.5" /> Download CSV
            </button>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Ward/Assembly</span>
            <MultiFilterSelect
              options={[
                ...assemblyOptions,
                ...(unassignedAssemblyCount > 0
                  ? [{ value: UNASSIGNED_ASSEMBLY_SCOPE, label: `Unassigned Assembly (${unassignedAssemblyCount})` }]
                  : []),
              ]}
              value={selectedAssemblies}
              onChange={(next) => {
                setSelectedAssemblies(next);
                setSelectedWards(MULTI_FILTER_ALL);
              }}
              allLabel={`All Assemblies (${responses.length})`}
              disabled={isAssemblyScopedAdmin(adminProfile)}
              className="w-full"
              searchPlaceholder="Search assemblies…"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">Ward/Assembly</span>
            <MultiFilterSelect
              options={wardOptions}
              value={selectedWards}
              onChange={setSelectedWards}
              allLabel={`All Wards (${scopedByAssembly.length})`}
              disabled={wardOptions.length === 0}
              className="w-full"
              searchPlaceholder="Search wards…"
            />
          </label>
          <FilterSelect label="View" value={view} onChange={(value) => setView(value as AnalysisView)}>
            <option value="surveyor">Surveyor wise</option>
            <option value="ward">Ward wise</option>
            <option value="date">Date wise</option>
            <option value="booth">Booth wise</option>
          </FilterSelect>
          <FilterSelect label="Sort by" value={sort} onChange={(value) => setSort(value as SortOption)}>
            <option value="responses">Most responses</option>
            <option value="name">Name A-Z</option>
            <option value="latest">Latest activity</option>
          </FilterSelect>
        </div>
        {activeColumnFilterCount > 0 ? (
          <button
            type="button"
            onClick={clearAllColumnFilters}
            className="mt-2 text-[11px] font-bold text-indigo-700 hover:text-indigo-900"
          >
            Clear all column filters ({activeColumnFilterCount})
          </button>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <SummaryCard label="Responses" value={summary.responses} icon={<BarChart3 className="h-4 w-4" />} color="indigo" />
          <SummaryCard label="Surveyors" value={summary.surveyors} icon={<Users className="h-4 w-4" />} color="sky" />
          <SummaryCard label="GPS tagged" value={summary.gpsTagged} icon={<MapPin className="h-4 w-4" />} color="emerald" />
          <SummaryCard label="Wards covered" value={summary.wards} icon={<MapPinned className="h-4 w-4" />} color="amber" />
        </div>
      </div>

      <div className="ps-premium-card p-3">
        <div className="ps-premium-segment flex">
          <button onClick={() => setMode("table")} className={`flex-1 rounded-md px-3 py-2 text-xs font-bold transition ${mode === "table" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>Table</button>
          <button onClick={() => setMode("map")} className={`flex-1 rounded-md px-3 py-2 text-xs font-bold transition ${mode === "map" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>Map</button>
        </div>

        {mode === "table" ? (
          <div className="ps-volunteer-analysis-table-scroll mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-gradient-to-r from-indigo-700 to-blue-600 text-white">
                <tr>
                  {tableColumns.map((col) => (
                    <th key={col.key} className="whitespace-nowrap px-3 py-3 font-bold align-top">
                      <ColumnFilterMenu
                        columnKey={col.key}
                        label={col.label}
                        selected={columnFilters[col.key] ?? []}
                        onChange={(values) => updateColumnFilter(col.key, values)}
                        fetchPage={fetchColumnValues(col.key)}
                        disabled={tableLoading}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {tableLoading ? (
                  <tr>
                    <td colSpan={tableColumns.length} className="px-4 py-10 text-center text-slate-500">
                      Loading analysis…
                    </td>
                  </tr>
                ) : (
                  tableRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      {tableColumns.map((col) => {
                        const value = cellForRow(row, col.key);
                        const strong =
                          col.key === "name" || col.key === "ward" || col.key === "boothLabel" || col.key === "responses";
                        if (col.key === "gpsTagged") {
                          return (
                            <Cell key={col.key}>
                              <span className="rounded-full bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">
                                {value}
                              </span>
                            </Cell>
                          );
                        }
                        return (
                          <Cell key={col.key} strong={strong}>
                            {value === "" ? "—" : value}
                          </Cell>
                        );
                      })}
                    </tr>
                  ))
                )}
                {!tableLoading && !tableRows.length && (
                  <tr>
                    <td colSpan={tableColumns.length} className="px-4 py-10 text-center text-slate-500">
                      No survey activity matches this selection.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <TablePagination
              total={tableTotal}
              offset={tableOffset}
              pageSize={tablePageSize}
              onPageChange={setTableOffset}
              onPageSizeChange={(size) => {
                setTablePageSize(size);
                setTableOffset(0);
              }}
            />
          </div>
        ) : (
          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div><h3 className="text-sm font-bold text-slate-900">Captured location coverage</h3><p className="text-xs text-slate-500">Click a marker to see the respondent, surveyor and submission details.</p></div>
              <button onClick={() => setRefreshKey((value) => value + 1)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900"><RefreshCw className="h-3.5 w-3.5" /> Refresh points</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600"><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-fuchsia-500" />Male</span><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-rose-400" />Female</span><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-slate-500" />Other / not recorded</span></div>
            <SurveyCoverageMap points={mapPoints} />
          </div>
        )}
      </div>
    </section>
  );
}

function FilterSelect({ label, value, onChange, children, disabled = false }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode; disabled?: boolean }) {
  return <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-500">{label}</span><select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:opacity-60">{children}</select></label>;
}

function SummaryCard({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: "indigo" | "sky" | "emerald" | "amber" }) {
  const styles = { indigo: "bg-indigo-50 text-indigo-700", sky: "bg-sky-50 text-sky-700", emerald: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700" };
  return <div className="ps-premium-stat p-3"><div className="flex items-start justify-between"><span className="text-[11px] font-semibold text-slate-500">{label}</span><span className={`rounded-md p-1.5 ${styles[color]}`}>{icon}</span></div><p className="mt-1 text-xl font-bold text-slate-900">{value}</p></div>;
}

function Header({ children }: { children: React.ReactNode }) { return <th className="whitespace-nowrap px-3 py-3 font-bold">{children}</th>; }
function Cell({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) { return <td className={`whitespace-nowrap px-3 py-3 ${strong ? "font-semibold text-slate-900" : ""}`}>{children}</td>; }
