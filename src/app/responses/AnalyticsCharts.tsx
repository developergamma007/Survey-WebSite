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
    legendNameWithPercent,
    pieLabelLineRight,
    pieLabelMinPercent,
    renderPiePercentLabelRight,
} from "@/lib/pieChartLabels";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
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
            className="w-full min-w-0 space-y-3"
        >
            <motion.div
                variants={itemVariants}
                className="ps-premium-card flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
                <div className="flex items-center gap-2">
                    <div className="ps-premium-icon rounded-md p-1.5">
                        <SlidersHorizontal className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-slate-900">Insights scope</p>
                        <p className="text-[10px] text-slate-500">Assembly and ward filters apply to every chart below.</p>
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
                        className="col-span-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-60 sm:col-span-2"
                    >
                        <Download className="h-3.5 w-3.5" />
                        {downloadBusy ? "Preparing PNGs…" : "Download pie charts (PNG)"}
                    </button>
                    {downloadNotice ? (
                        <p className="col-span-full text-[11px] font-medium text-slate-600 sm:col-span-2">{downloadNotice}</p>
                    ) : null}
                </div>
            </motion.div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatCard icon={<Users className="h-4 w-4" />} label="Total Responses" value={totalResponses} color="blue" />
                <StatCard icon={<MapPin className="h-4 w-4" />} label="Unique Wards" value={uniqueWards} color="green" />
                <StatCard icon={<Activity className="h-4 w-4" />} label="Active Surveyors" value={uniqueSurveyors} color="amber" />
                <StatCard icon={<Vote className="h-4 w-4" />} label="Top Answer" value={topAnswer} color="purple" isText />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
                <PieChartCard exportSlug={`gender-${selectedScopeLabel}`} title={`Gender (${selectedScopeLabel})`} data={genderData} icon={<Users className="h-4 w-4 text-emerald-500" />} />
                <PieChartCard exportSlug={`caste-${selectedScopeLabel}`} title={`Caste (${selectedScopeLabel})`} data={casteData} icon={<Users className="h-4 w-4 text-violet-500" />} />
                <PieChartCard exportSlug={`education-${selectedScopeLabel}`} title={`Education (${selectedScopeLabel})`} data={educationData} icon={<Users className="h-4 w-4 text-sky-500" />} />
            </div>

            <div className="ps-premium-card p-4">
                <div className="mb-3 flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-indigo-500" />
                    <div>
                        <h3 className="text-xs font-semibold text-gray-900">Survey questions ({selectedScopeLabel})</h3>
                        <p className="text-[10px] text-slate-500">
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
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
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
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 text-[11px] leading-snug sm:max-h-[300px]">
            {data.map((entry, index) => (
                    <li key={`${entry.name}-${index}`} className="flex gap-2">
                        <span
                            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: COLORS[index % COLORS.length] }}
                            aria-hidden
                        />
                        <span className="min-w-0 whitespace-normal font-medium leading-snug text-slate-700">
                            {legendNameWithPercent(entry.name, entry.value, total, { truncate: false })}
                        </span>
                    </li>
                ))}
        </ul>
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
    const chartHeight = compact ? 280 : 300;
    const innerR = compact ? 52 : 58;
    const outerR = compact ? 88 : 96;

    return (
        <motion.div
            variants={itemVariants}
            data-pie-export={exportSlug || title}
            data-pie-has-data={total > 0 ? "true" : "false"}
            className={`ps-premium-card ${compact ? "min-h-[360px] p-4" : "min-h-[380px] p-4"}`}
        >
            <div className="mb-3 flex items-start gap-2">
                {icon}
                <h3 className={`font-semibold text-gray-900 ${compact ? "text-xs leading-snug" : "text-sm"}`}>{title}</h3>
            </div>
            {total === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No data</p>
            ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
                    <div className="w-full shrink-0 sm:w-[52%]" style={{ height: chartHeight, minHeight: chartHeight }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart margin={{ top: 8, right: 56, left: 4, bottom: 8 }}>
                                <Pie
                                    data={data}
                                    cx="42%"
                                    cy="50%"
                                    innerRadius={innerR}
                                    outerRadius={outerR}
                                    paddingAngle={sliceCount > 8 ? 1 : 2}
                                    dataKey="value"
                                    nameKey="name"
                                    labelLine={(props) => pieLabelLineRight(props, minPercent)}
                                    label={(props) => renderPiePercentLabelRight(props, minPercent)}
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
                    <div className="flex min-w-0 flex-1 flex-col border-slate-100 sm:border-l sm:pl-3">
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Breakdown</p>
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
        <motion.div variants={itemVariants} className="ps-premium-stat relative overflow-hidden p-2.5">
            <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate text-[10px] font-medium text-gray-500">{label}</p>
                    <h3 className={`mt-0.5 truncate font-bold text-gray-900 ${isText ? "text-sm" : "text-lg"}`}>{value}</h3>
                </div>
                <div className={`shrink-0 rounded-md p-1.5 ${colorClasses[color]}`}>{icon}</div>
            </div>
            <div className="absolute -bottom-1 -right-1 h-8 w-8 opacity-[0.03]">{icon}</div>
        </motion.div>
    );
}
