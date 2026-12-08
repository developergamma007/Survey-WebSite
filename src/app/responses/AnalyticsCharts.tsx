"use client";

import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from "recharts";
import { Users, Vote, MapPin, Activity, ArrowUpRight, SlidersHorizontal, HelpCircle, Download } from "lucide-react";
import { downloadSvgChartAsPng } from "@/lib/pieChartExport";
import { legendNameWithPercent, pieLabelLine, renderPiePercentLabel } from "@/lib/pieChartLabels";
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

    const downloadAllPieCharts = async () => {
        const nodes = Array.from(document.querySelectorAll("[data-pie-export]"));
        let index = 0;
        for (const el of nodes) {
            const svg = el.querySelector("svg");
            if (!svg) continue;
            const title = el.getAttribute("data-pie-export") || `insight-chart-${index + 1}`;
            const safe = title.replace(/[^\w.-]+/g, "_").slice(0, 80);
            try {
                await downloadSvgChartAsPng(svg, `${safe}.png`);
            } catch {
                /* skip failed chart */
            }
            index += 1;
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
                className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
                <div className="flex items-center gap-2">
                    <div className="rounded-md bg-indigo-50 p-1.5 text-indigo-600">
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
                        onClick={() => void downloadAllPieCharts()}
                        className="col-span-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 sm:col-span-2"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Download pie charts (PNG)
                    </button>
                </div>
            </motion.div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatCard icon={<Users className="h-4 w-4" />} label="Total Responses" value={totalResponses} color="blue" />
                <StatCard icon={<MapPin className="h-4 w-4" />} label="Unique Wards" value={uniqueWards} color="green" />
                <StatCard icon={<Activity className="h-4 w-4" />} label="Active Surveyors" value={uniqueSurveyors} color="amber" />
                <StatCard icon={<Vote className="h-4 w-4" />} label="Top Answer" value={topAnswer} color="purple" isText />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                <PieChartCard exportSlug={`gender-${selectedScopeLabel}`} title={`Gender (${selectedScopeLabel})`} data={genderData} icon={<Users className="h-4 w-4 text-emerald-500" />} />
                <PieChartCard exportSlug={`caste-${selectedScopeLabel}`} title={`Caste (${selectedScopeLabel})`} data={casteData} icon={<Users className="h-4 w-4 text-violet-500" />} />
                <PieChartCard exportSlug={`education-${selectedScopeLabel}`} title={`Education (${selectedScopeLabel})`} data={educationData} icon={<Users className="h-4 w-4 text-sky-500" />} />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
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
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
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

    return (
        <motion.div
            variants={itemVariants}
            data-pie-export={exportSlug || title}
            className={`rounded-lg bg-white shadow-sm ring-1 ring-gray-100 ${compact ? "p-2.5" : "p-3"}`}
        >
            <div className="mb-2 flex items-start gap-1.5">
                {icon}
                <h3 className={`font-semibold text-gray-900 ${compact ? "text-[10px] leading-snug" : "text-xs"}`}>{title}</h3>
            </div>
            {total === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">No data</p>
            ) : (
                <div
                    className={`w-full ${compact ? "h-52" : "h-56"}`}
                    style={{ minHeight: compact ? 208 : 224 }}
                >
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart margin={{ top: 4, right: 32, left: 32, bottom: 4 }}>
                            <Pie
                                data={data}
                                cx="50%"
                                cy="42%"
                                innerRadius={compact ? 34 : 40}
                                outerRadius={compact ? 58 : 68}
                                paddingAngle={2}
                                dataKey="value"
                                nameKey="name"
                                labelLine={pieLabelLine}
                                label={renderPiePercentLabel}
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
                                contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)", fontSize: 11 }}
                            />
                            <Legend
                                verticalAlign="bottom"
                                layout="horizontal"
                                align="center"
                                iconSize={10}
                                wrapperStyle={{
                                    fontSize: 11,
                                    lineHeight: "15px",
                                    paddingTop: 6,
                                    maxHeight: compact ? 72 : 64,
                                    overflowY: "auto",
                                }}
                                formatter={(value, entry) => {
                                    const payload = entry.payload as DistributionSlice | undefined;
                                    const count = payload?.value ?? 0;
                                    return legendNameWithPercent(String(value), count, total);
                                }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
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
        <motion.div variants={itemVariants} whileHover={{ y: -3 }} className="relative overflow-hidden rounded-lg bg-white p-2.5 shadow-sm ring-1 ring-gray-100">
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
