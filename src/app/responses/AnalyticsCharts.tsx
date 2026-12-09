"use client";

import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
    ResponsiveContainer,
} from "recharts";
import { Users, Vote, MapPin, Activity, ArrowUpRight, SlidersHorizontal, HelpCircle, Download } from "lucide-react";
import { downloadChartCardAsPng, safeExportFileName, sleep } from "@/lib/pieChartExport";
import {
    buildPieRightLabelLayout,
    pieLabelLineRight,
    pieLabelMinPercent,
    renderPiePercentLabelRight,
} from "@/lib/pieChartLabels";
import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/config";
import type { SurveyResponseRow } from "@/lib/surveyFieldKeys";
import {
    buildDistribution,
    buildFieldDistribution,
    discoverQuestionKeys,
    mergeLegacyQuestionKeys,
    questionsFromWardApi,
    shouldRenderQuestionChart,
    type AnalyticsQuestion,
    type DistributionSlice,
} from "@/lib/surveyAnalytics";
import { parseQuestionConfig } from "@/lib/surveyText";
import {
    buildWardToAssemblyMap,
    effectiveAssembly,
    type AssemblyRef,
    type WardAssemblyRef,
} from "@/lib/surveyAssembly";
import { useAdminDashboardProfile } from "./AdminDashboardContext";
import {
    isAssemblyScopedAdmin,
    lockedAssemblyLabel,
    matchesLockedAssemblyName,
} from "@/lib/adminAssemblyScope";
import MultiFilterSelect from "./MultiFilterSelect";
import {
    UNASSIGNED_ASSEMBLY_SCOPE,
    UNASSIGNED_WARD_SCOPE,
    filterRowsByAssemblySelection,
    filterRowsByWardSelection,
    scopeFilterLabel,
    MULTI_FILTER_ALL,
    type MultiFilterValue,
} from "@/lib/multiScopeFilter";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];

const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { staggerChildren: 0.06 },
    },
};

const itemVariants = {
    hidden: { y: 16, opacity: 0 },
    visible: { y: 0, opacity: 1 },
};

type WardQuestion = { id: number; text: string; options: string };

export default function AnalyticsCharts({ data }: { data: SurveyResponseRow[] }) {
    const adminProfile = useAdminDashboardProfile();
    const [selectedAssemblies, setSelectedAssemblies] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
    const [selectedWards, setSelectedWards] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
    const [wardQuestions, setWardQuestions] = useState<WardQuestion[]>([]);
    const [loadingQuestions, setLoadingQuestions] = useState(false);
    const [wardToAssembly, setWardToAssembly] = useState<Map<string, string>>(() => new Map());

    useEffect(() => {
        let active = true;
        Promise.all([
            fetch(`${API_BASE_URL}/api/wards`).then(async (res) => {
                if (!res.ok) throw new Error(`wards ${res.status}`);
                return res.json();
            }),
            fetch(`${API_BASE_URL}/api/assemblies`).then(async (res) => {
                if (!res.ok) throw new Error(`assemblies ${res.status}`);
                return res.json();
            }),
        ])
            .then(([wardsRaw, assembliesRaw]) => {
                if (!active) return;
                const wards = Array.isArray(wardsRaw) ? (wardsRaw as WardAssemblyRef[]) : [];
                const assemblies = Array.isArray(assembliesRaw) ? (assembliesRaw as AssemblyRef[]) : [];
                setWardToAssembly(buildWardToAssemblyMap(wards, assemblies));
            })
            .catch(() => {
                if (active) setWardToAssembly(new Map());
            });
        return () => {
            active = false;
        };
    }, []);

    const assemblyForRow = useMemo(
        () => (row: SurveyResponseRow) => effectiveAssembly(row, wardToAssembly),
        [wardToAssembly]
    );

    const assemblies = useMemo(() => {
        const values = Array.from(new Set(data.map((row) => assemblyForRow(row)).filter(Boolean)));
        const sorted = values.sort();
        const lockLabel = lockedAssemblyLabel(adminProfile);
        if (lockLabel) {
            return sorted.filter((name) => matchesLockedAssemblyName(name, adminProfile));
        }
        return sorted;
    }, [data, assemblyForRow, adminProfile]);

    useEffect(() => {
        const lockLabel = lockedAssemblyLabel(adminProfile);
        if (lockLabel) {
            setSelectedAssemblies({ mode: "partial", selected: [lockLabel] });
            setSelectedWards(MULTI_FILTER_ALL);
        }
    }, [adminProfile]);

    const unassignedAssemblyCount = useMemo(
        () => data.filter((row) => !assemblyForRow(row)).length,
        [data, assemblyForRow]
    );

    const assemblyScopedData = useMemo(
        () => filterRowsByAssemblySelection(data, selectedAssemblies, (row) => assemblyForRow(row) || ""),
        [data, selectedAssemblies, assemblyForRow],
    );

    const wards = useMemo(() => {
        const values = assemblyScopedData.map((row) => row.gba_ward?.trim()).filter(Boolean);
        return (Array.from(new Set(values)) as string[]).sort();
    }, [assemblyScopedData]);

    const unassignedWardCount = useMemo(
        () => assemblyScopedData.filter((row) => !row.gba_ward?.trim()).length,
        [assemblyScopedData]
    );

    const filteredData = useMemo(
        () =>
            filterRowsByWardSelection(assemblyScopedData, selectedWards, (row) => row.gba_ward ?? ""),
        [assemblyScopedData, selectedWards],
    );

    const assemblyOptions = useMemo(
        () =>
            assemblies.map((assembly) => ({
                value: assembly,
                label: `${assembly} (${data.filter((row) => assemblyForRow(row) === assembly).length})`,
            })),
        [assemblies, data, assemblyForRow],
    );

    const wardOptions = useMemo(() => {
        const options = wards.map((ward) => ({
            value: ward,
            label: `${ward} (${assemblyScopedData.filter((row) => row.gba_ward === ward).length})`,
        }));
        if (unassignedWardCount > 0) {
            options.push({
                value: UNASSIGNED_WARD_SCOPE,
                label: `Unassigned Ward (${unassignedWardCount})`,
            });
        }
        return options;
    }, [wards, assemblyScopedData, unassignedWardCount]);

    const selectedScopeLabel =
        selectedWards.mode !== "all"
            ? scopeFilterLabel(selectedWards, "All Wards/Assembly")
            : selectedAssemblies.mode !== "all"
              ? scopeFilterLabel(selectedAssemblies, "All Assemblies")
              : "All Assemblies";

    const wardForQuestions =
        selectedWards.mode === "partial" &&
        selectedWards.selected.length === 1 &&
        selectedWards.selected[0] !== UNASSIGNED_WARD_SCOPE
          ? selectedWards.selected[0]
          : "";

    useEffect(() => {
        if (!wardForQuestions) {
            setWardQuestions([]);
            return;
        }
        setLoadingQuestions(true);
        fetch(`${API_BASE_URL}/api/wards/${encodeURIComponent(wardForQuestions)}/questions`)
            .then((res) => res.json())
            .then((payload) => setWardQuestions(Array.isArray(payload) ? payload : []))
            .catch(() => setWardQuestions([]))
            .finally(() => setLoadingQuestions(false));
    }, [wardForQuestions]);

    const surveyQuestions = useMemo((): AnalyticsQuestion[] => {
        let list: AnalyticsQuestion[];
        if (wardQuestions.length > 0) {
            list = questionsFromWardApi(wardQuestions);
        } else {
            list = discoverQuestionKeys(filteredData).map((key) => ({
                key,
                label: key,
                config: parseQuestionConfig(""),
            }));
        }
        return mergeLegacyQuestionKeys(list, filteredData);
    }, [wardQuestions, filteredData]);

    const questionCharts = useMemo(() => {
        return surveyQuestions
            .map((question) => {
                const slices = buildDistribution(filteredData, question);
                return { question, slices };
            })
            .filter(({ question, slices }) => shouldRenderQuestionChart(question, slices));
    }, [surveyQuestions, filteredData]);

    const genderData = useMemo(
        () =>
            buildFieldDistribution(filteredData, (row) => row.interviewer_gender ?? null),
        [filteredData]
    );

    const casteData = useMemo(
        () => buildFieldDistribution(filteredData, (row) => row.interviewer_caste ?? null),
        [filteredData]
    );

    const educationData = useMemo(
        () => buildFieldDistribution(filteredData, (row) => row.interviewer_education ?? null),
        [filteredData]
    );

    const totalResponses = filteredData.length;
    const uniqueWards = new Set(filteredData.map((r) => r.gba_ward).filter(Boolean)).size;
    const uniqueSurveyors = new Set(filteredData.map((r) => r.surveyor_name).filter(Boolean)).size;
    const topAnswer = questionCharts[0]?.slices[0]?.name ?? "N/A";
    const [downloadBusy, setDownloadBusy] = useState(false);
    const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

    const downloadAllPieCharts = async () => {
        const nodes = Array.from(
            document.querySelectorAll<HTMLElement>("[data-pie-export][data-pie-has-data='true']"),
        );
        if (nodes.length === 0) {
            setDownloadNotice("No charts to export for the current filters.");
            return;
        }
        setDownloadBusy(true);
        setDownloadNotice(null);
        const scopePrefix = safeExportFileName(selectedScopeLabel);
        let saved = 0;
        let failed = 0;
        for (let index = 0; index < nodes.length; index += 1) {
            const el = nodes[index]!;
            const title = el.getAttribute("data-pie-export") || `insight-chart-${index + 1}`;
            const safe = safeExportFileName(title);
            try {
                await downloadChartCardAsPng(el, `insights_${scopePrefix}_${safe}.png`);
                saved += 1;
                if (index < nodes.length - 1) {
                    await sleep(450);
                }
            } catch {
                failed += 1;
            }
        }
        setDownloadBusy(false);
        if (saved === 0) {
            setDownloadNotice("Could not export charts. Try again or use Chrome/Safari desktop.");
        } else if (failed > 0) {
            setDownloadNotice(`Downloaded ${saved} chart(s); ${failed} failed.`);
        } else {
            setDownloadNotice(
                saved === 1
                    ? "Downloaded 1 chart PNG (includes % labels and legend)."
                    : `Downloaded ${saved} chart PNGs (includes % labels and legend).`,
            );
        }
    };

    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="ps-insights-tab w-full min-w-0 space-y-4"
        >
            <motion.div
                variants={itemVariants}
                className="ps-premium-card ps-insights-scope flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
                <div className="flex items-center gap-2">
                    <div className="ps-premium-icon rounded-md p-1.5">
                        <SlidersHorizontal className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-sm font-semibold tracking-tight text-slate-900">Insights scope</p>
                        <p className="text-[11px] text-slate-500">Assembly and ward filters apply to every chart below.</p>
                    </div>
                </div>
                <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2">
                    <MultiFilterSelect
                        options={[
                            ...assemblyOptions,
                            ...(unassignedAssemblyCount > 0
                                ? [
                                      {
                                          value: UNASSIGNED_ASSEMBLY_SCOPE,
                                          label: `Unassigned Assembly (${unassignedAssemblyCount})`,
                                      },
                                  ]
                                : []),
                        ]}
                        value={selectedAssemblies}
                        onChange={(next) => {
                            setSelectedAssemblies(next);
                            setSelectedWards(MULTI_FILTER_ALL);
                        }}
                        allLabel={`All Assemblies (${data.length})`}
                        disabled={isAssemblyScopedAdmin(adminProfile)}
                        className="w-full min-w-[200px]"
                        searchPlaceholder="Search assemblies…"
                    />
                    <MultiFilterSelect
                        options={wardOptions}
                        value={selectedWards}
                        onChange={setSelectedWards}
                        allLabel={`All Wards/Assembly (${assemblyScopedData.length})`}
                        disabled={wardOptions.length === 0}
                        className="w-full min-w-[200px]"
                        searchPlaceholder="Search wards…"
                    />
                    <button
                        type="button"
                        disabled={downloadBusy}
                        onClick={() => void downloadAllPieCharts()}
                        className="ps-insights-download col-span-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-60 sm:col-span-2"
                    >
                        <Download className="h-3.5 w-3.5" />
                        {downloadBusy ? "Preparing PNGs…" : "Download pie charts (PNG)"}
                    </button>
                    {downloadNotice ? (
                        <p className="col-span-full text-[11px] font-medium text-slate-600 sm:col-span-2">{downloadNotice}</p>
                    ) : null}
                </div>
            </motion.div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard icon={<Users className="h-4 w-4" />} label="Total Responses" value={totalResponses} color="blue" />
                <StatCard icon={<MapPin className="h-4 w-4" />} label="Unique Wards" value={uniqueWards} color="green" />
                <StatCard icon={<Activity className="h-4 w-4" />} label="Active Surveyors" value={uniqueSurveyors} color="amber" />
                <StatCard icon={<Vote className="h-4 w-4" />} label="Top Answer" value={topAnswer} color="purple" isText />
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
                <PieChartCard exportSlug={`gender-${selectedScopeLabel}`} title={`Gender (${selectedScopeLabel})`} data={genderData} icon={<Users className="h-4 w-4 text-emerald-500" />} />
                <PieChartCard exportSlug={`caste-${selectedScopeLabel}`} title={`Caste (${selectedScopeLabel})`} data={casteData} icon={<Users className="h-4 w-4 text-violet-500" />} />
                <PieChartCard exportSlug={`education-${selectedScopeLabel}`} title={`Education (${selectedScopeLabel})`} data={educationData} icon={<Users className="h-4 w-4 text-sky-500" />} />
            </div>

            <div className="ps-premium-card ps-insights-questions p-5">
                <div className="mb-4 flex items-center gap-3">
                    <span className="ps-premium-icon rounded-xl p-2">
                        <HelpCircle className="h-4 w-4" />
                    </span>
                    <div>
                        <h3 className="text-sm font-semibold tracking-tight text-gray-900">
                            Survey questions ({selectedScopeLabel})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                            {loadingQuestions && wardForQuestions
                                ? "Loading ward question list…"
                                : wardForQuestions
                                  ? "Charts follow this ward’s Survey Flow questions."
                                  : "Pick one ward for exact question labels, or browse combined answers across wards."}
                        </p>
                    </div>
                </div>

                {questionCharts.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                        No choice-style answers in this scope yet. Submit surveys or narrow the assembly / ward filter.
                    </p>
                ) : (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                        {questionCharts.map(({ question, slices }) => (
                            <PieChartCard
                                key={question.key}
                                exportSlug={question.label}
                                title={question.label}
                                data={slices}
                                compact
                            />
                        ))}
                    </div>
                )}
            </div>
        </motion.div>
    );
}

function PieSideLegend({
    data,
    total,
}: {
    data: DistributionSlice[];
    total: number;
}) {
    return (
        <>
            <ul className="ps-insights-legend min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 sm:max-h-[260px]">
                {data.map((entry, index) => {
                    const pct = total > 0 ? Math.round((entry.value / total) * 100) : 0;
                    return (
                        <li
                            key={`${entry.name}-${index}`}
                            className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-50/90"
                        >
                            <span
                                className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white"
                                style={{ backgroundColor: COLORS[index % COLORS.length] }}
                                aria-hidden
                            />
                            <div className="min-w-0">
                                <p className="text-[11px] font-semibold leading-snug text-slate-800">{entry.name}</p>
                                <p className="text-[10px] font-medium text-slate-500">
                                    {entry.value.toLocaleString("en-IN")} responses · {pct}%
                                </p>
                            </div>
                        </li>
                    );
                })}
            </ul>
            <div className="ps-insights-breakdown-total mt-3 flex items-center justify-between border-t border-slate-200/80 pt-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Total</span>
                <span className="text-sm font-bold tabular-nums text-indigo-600">
                    {total.toLocaleString("en-IN")}
                </span>
            </div>
        </>
    );
}

function PieChartCard({
    title,
    data,
    icon,
    compact = false,
    exportSlug,
}: {
    title: string;
    data: DistributionSlice[];
    icon?: React.ReactNode;
    compact?: boolean;
    exportSlug?: string;
}) {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    const sliceCount = data.length;
    const minPercent = pieLabelMinPercent(sliceCount);
    const chartHeight = compact ? 292 : 312;
    const innerR = compact ? 52 : 58;
    const outerR = compact ? 88 : 96;
    const paddingAngle = sliceCount > 8 ? 1 : 2;
    const chartWrapRef = useRef<HTMLDivElement>(null);
    const [chartWidth, setChartWidth] = useState(0);

    useEffect(() => {
        const node = chartWrapRef.current;
        if (!node) return;
        const update = () => setChartWidth(node.getBoundingClientRect().width);
        update();
        const ro = new ResizeObserver(update);
        ro.observe(node);
        return () => ro.disconnect();
    }, []);

    const labelLayout = useMemo(() => {
        if (chartWidth <= 0 || total <= 0) return null;
        const cx = chartWidth * 0.42;
        const cy = chartHeight * 0.5;
        return buildPieRightLabelLayout({
            values: data.map((d) => d.value),
            cx,
            cy,
            outerRadius: outerR,
            chartHeight,
            minPercent,
            paddingAngleDeg: paddingAngle,
        });
    }, [chartWidth, chartHeight, data, total, outerR, minPercent, paddingAngle]);

    return (
        <motion.div
            variants={itemVariants}
            data-pie-export={exportSlug || title}
            data-pie-has-data={total > 0 ? "true" : "false"}
            className={`ps-premium-card ps-insights-chart-card ${compact ? "min-h-[380px] p-5" : "min-h-[400px] p-5"}`}
        >
            <div className="mb-4 flex items-start gap-3">
                {icon ? <span className="mt-0.5 shrink-0 rounded-lg bg-white/80 p-1 shadow-sm ring-1 ring-slate-100">{icon}</span> : null}
                <h3 className={`font-semibold tracking-tight text-slate-900 ${compact ? "text-xs leading-snug" : "text-sm"}`}>
                    {title}
                </h3>
            </div>
            {total === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No data</p>
            ) : (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-stretch">
                    <div
                        ref={chartWrapRef}
                        className="w-full shrink-0 sm:w-[52%]"
                        style={{ height: chartHeight, minHeight: chartHeight }}
                    >
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart margin={{ top: 12, right: 62, left: 4, bottom: 12 }}>
                                <Pie
                                    data={data}
                                    cx="42%"
                                    cy="50%"
                                    innerRadius={innerR}
                                    outerRadius={outerR}
                                    paddingAngle={paddingAngle}
                                    dataKey="value"
                                    nameKey="name"
                                    labelLine={(props) => pieLabelLineRight(props, minPercent, labelLayout)}
                                    label={(props) => renderPiePercentLabelRight(props, minPercent, labelLayout)}
                                >
                                    {data.map((entry, index) => (
                                        <Cell key={`${entry.name}-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value, _name, item) => {
                                        const count = typeof value === "number" ? value : Number(value ?? 0);
                                        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                                        return [`${count} (${pct}%)`, item.payload?.name ?? "Count"];
                                    }}
                                    contentStyle={{
                                        borderRadius: "12px",
                                        border: "none",
                                        boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                                        fontSize: 12,
                                    }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col sm:border-l sm:border-slate-200/70 sm:pl-4">
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-400/90">
                            Breakdown
                        </p>
                        <PieSideLegend data={data} total={total} />
                    </div>
                </div>
            )}
        </motion.div>
    );
}

function StatCard({
    icon,
    label,
    value,
    color,
    isText = false,
}: {
    icon: React.ReactNode;
    label: string;
    value: string | number;
    color: "blue" | "green" | "amber" | "purple";
    isText?: boolean;
}) {
    const colorClasses = {
        blue: "bg-blue-50 text-blue-600",
        green: "bg-emerald-50 text-emerald-600",
        amber: "bg-amber-50 text-amber-600",
        purple: "bg-purple-50 text-purple-600",
    };

    return (
        <motion.div variants={itemVariants} className="ps-premium-stat ps-insights-stat relative overflow-hidden p-3.5">
            <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
                    <h3 className={`mt-1 truncate font-bold tracking-tight text-gray-900 ${isText ? "text-sm" : "text-xl"}`}>
                        {value}
                    </h3>
                </div>
                <div className={`shrink-0 rounded-xl p-2 shadow-sm ${colorClasses[color]}`}>{icon}</div>
            </div>
            <div className="absolute -bottom-1 -right-1 h-8 w-8 opacity-[0.03]">{icon}</div>
        </motion.div>
    );
}
