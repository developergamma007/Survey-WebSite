"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, Save, ChevronRight, Layout, ListPlus, Copy, Check, Download, ListChecks, TextCursorInput, Upload, FileSpreadsheet } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { API_BASE_URL } from "@/lib/config";
import { fetchAllSurveyResponses } from "@/lib/responsesApi";
import { useAdminDashboardProfile } from "./AdminDashboardContext";
import { filterAssembliesForAdmin, lockedAssemblyNo } from "@/lib/adminAssemblyScope";
import MultiFilterSelect from "./MultiFilterSelect";
import {
    MULTI_FILTER_ALL,
    type MultiFilterValue,
} from "@/lib/multiScopeFilter";
import {
    parseQuestionConfig,
    serializeChoiceQuestion,
    serializeTextQuestion,
    type QuestionFieldType,
} from "@/lib/surveyText";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface EditorQuestion {
    text: string;
    type: QuestionFieldType;
    options: string[];
    fieldLabels: string[];
}

function toEditorQuestion(raw: { text: string; options: string }): EditorQuestion {
    const config = parseQuestionConfig(raw.options);
    if (config.type === "text") {
        return {
            text: raw.text,
            type: "text",
            options: [],
            fieldLabels: config.fields.length ? config.fields : [],
        };
    }
    return {
        text: raw.text,
        type: "choice",
        options: config.options.length ? config.options : [""],
        fieldLabels: [],
    };
}

function toApiQuestion(question: EditorQuestion) {
    return {
        text: question.text,
        options:
            question.type === "text"
                ? serializeTextQuestion(question.fieldLabels.map((f) => f.trim()).filter(Boolean))
                : serializeChoiceQuestion(question.options.map((o) => o.trim()).filter(Boolean)),
    };
}

interface Ward {
    id: number;
    ward_name_en: string;
    assembly_no: number | null;
    is_active?: boolean;
}

interface Assembly {
    assembly_no: number;
    assembly_name_en: string | null;
    assembly_name_local: string | null;
    is_active?: boolean;
}

type SurveyResponseRow = {
    id: number;
    assembly: string | null;
    gba_ward: string | null;
    surveyor_name: string | null;
    surveyor_mobile: string | null;
    interviewer_name: string | null;
    interviewer_age: string | null;
    q1: string | null;
    created_at: string;
};


function assemblyNosFromFilter(value: MultiFilterValue, allNos: string[]): string[] {
    if (value.mode === "all") return allNos;
    if (value.mode === "none") return [];
    return value.selected;
}

function exportResponsesCsv(rows: SurveyResponseRow[], wardName?: string) {
    const filtered = wardName
        ? rows.filter((r) => r.gba_ward === wardName)
        : rows;
    const headers = ["ID", "Date", "Assembly", "Ward", "Surveyor", "Respondent", "Age", "Q1"];
    const lines = [
        headers.join(","),
        ...filtered.map((r) =>
            [
                r.id,
                new Date(r.created_at).toLocaleDateString(),
                r.assembly ?? "",
                r.gba_ward ?? "",
                r.surveyor_name ?? "",
                r.interviewer_name ?? "",
                r.interviewer_age ?? "",
                r.q1 ?? "",
            ]
                .map((v) => `"${String(v).replace(/"/g, '""')}"`)
                .join(",")
        ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = wardName
        ? `responses-${wardName.replace(/\s+/g, "-")}.csv`
        : "survey-responses.csv";
    link.click();
    URL.revokeObjectURL(url);
}

export default function WardManagementTab() {
    const adminProfile = useAdminDashboardProfile();
    const [assemblies, setAssemblies] = useState<Assembly[]>([]);
    const [assemblyFilter, setAssemblyFilter] = useState<MultiFilterValue>(MULTI_FILTER_ALL);
    const [showInactive, setShowInactive] = useState(false);
    const [boothImportFile, setBoothImportFile] = useState<File | null>(null);
    const boothFileInputRef = useRef<HTMLInputElement>(null);
    const [importingBooths, setImportingBooths] = useState(false);
    const [isCreatingAssembly, setIsCreatingAssembly] = useState(false);
    const [wards, setWards] = useState<Ward[]>([]);
    const [selectedWard, setSelectedWard] = useState<Ward | null>(null);
    const [questions, setQuestions] = useState<EditorQuestion[]>([]);
    const [newWardName, setNewWardName] = useState("");
    const [newAssemblyNo, setNewAssemblyNo] = useState("");
    const [newAssemblyName, setNewAssemblyName] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [copiedWardName, setCopiedWardName] = useState<string | null>(null);

    useEffect(() => {
        void fetchAssemblies();
    }, [adminProfile, showInactive]);

    useEffect(() => {
        if (assemblies.length === 0) return;
        const keys = assemblyNosFromFilter(
            assemblyFilter,
            assemblies.map((a) => String(a.assembly_no)),
        );
        void fetchWardsForSelection(keys);
    }, [assemblies, assemblyFilter, adminProfile, showInactive]);

    const inactiveQuery = (base: string) =>
        `${base}${base.includes("?") ? "&" : "?"}include_inactive=${showInactive ? "true" : "false"}`;

    const fetchAssemblies = async () => {
        try {
            const res = await fetch(inactiveQuery(`${API_BASE_URL}/api/assemblies`));
            const data = await res.json();
            if (res.ok && Array.isArray(data)) {
                const rows = filterAssembliesForAdmin(data, adminProfile);
                setAssemblies(rows);
                const lock = lockedAssemblyNo(adminProfile);
                if (lock != null && rows.some((row) => row.assembly_no === lock)) {
                    const lockKey = String(lock);
                    setAssemblyFilter({ mode: "partial", selected: [lockKey] });
                    setSelectedWard(null);
                    setQuestions([]);
                    void fetchWardsForSelection([lockKey]);
                }
            } else {
                setAssemblies([]);
            }
        } catch (err) {
            console.error("Failed to fetch assemblies", err);
        }
    };

    const fetchWards = async (assemblyNo: number) => {
        try {
            const res = await fetch(API_BASE_URL + "/api/wards?assembly_no=" + assemblyNo);
            const data = await res.json();
            setWards(res.ok && Array.isArray(data) ? data : []);
        } catch (err) {
            console.error("Failed to fetch wards", err);
            setWards([]);
        }
    };

    const fetchWardsForSelection = async (selection: string[]) => {
        try {
            if (selection.length === 0) {
                const res = await fetch(inactiveQuery(`${API_BASE_URL}/api/wards`));
                const data = await res.json();
                let rows = res.ok && Array.isArray(data) ? (data as Ward[]) : [];
                const lock = lockedAssemblyNo(adminProfile);
                if (lock != null) {
                    rows = rows.filter((w) => w.assembly_no === lock);
                }
                setWards(rows.sort((a, b) => a.ward_name_en.localeCompare(b.ward_name_en)));
                return;
            }
            const results = await Promise.all(
                selection.map((key) =>
                    fetch(
                        inactiveQuery(
                            `${API_BASE_URL}/api/wards?assembly_no=${encodeURIComponent(key)}`,
                        ),
                    ).then((res) => res.json()),
                ),
            );
            const merged = new Map<number, Ward>();
            for (const batch of results) {
                if (!Array.isArray(batch)) continue;
                for (const ward of batch as Ward[]) {
                    merged.set(ward.id, ward);
                }
            }
            setWards(Array.from(merged.values()).sort((a, b) => a.ward_name_en.localeCompare(b.ward_name_en)));
        } catch (err) {
            console.error("Failed to fetch wards", err);
            setWards([]);
        }
    };

    const selectAssembly = (assemblyNo: number) => {
        const key = String(assemblyNo);
        setAssemblyFilter({ mode: "partial", selected: [key] });
        setSelectedWard(null);
        setQuestions([]);
        setMessage(null);
        void fetchWardsForSelection([key]);
    };

    const assemblyKeysSelected = assemblyNosFromFilter(
        assemblyFilter,
        assemblies.map((a) => String(a.assembly_no)),
    );
    const soleSelectedAssemblyNo =
        assemblyFilter.mode === "partial" && assemblyFilter.selected.length === 1
            ? Number(assemblyFilter.selected[0])
            : null;

    const visibleAssemblies = showInactive
        ? assemblies
        : assemblies.filter((a) => a.is_active !== false);
    const visibleWards = showInactive ? wards : wards.filter((w) => w.is_active !== false);

    const createAssembly = async () => {
        const assemblyNo = Number(newAssemblyNo);
        const assemblyName = newAssemblyName.trim();
        if (!Number.isInteger(assemblyNo) || assemblyNo <= 0 || !assemblyName) {
            setMessage("Enter a valid assembly number and assembly name.");
            return;
        }
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/assemblies`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ assembly_no: assemblyNo, assembly_name_en: assemblyName }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || "Could not create assembly.");
            setNewAssemblyNo("");
            setNewAssemblyName("");
            await fetchAssemblies();
            setIsCreatingAssembly(false);
            selectAssembly(assemblyNo);
            setMessage("Assembly created. You can now create its wards.");
        } catch (err) {
            setMessage(err instanceof Error ? err.message : "Could not create assembly.");
        } finally {
            setLoading(false);
        }
    };

    const fetchQuestions = async (wardName: string) => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/wards/${encodeURIComponent(wardName)}/questions`);
            const data = await res.json();
            if (res.ok && Array.isArray(data)) {
                setQuestions(data.map((q: { text: string; options: string }) => toEditorQuestion(q)));
            } else {
                setQuestions([]);
            }
        } catch (err) {
            console.error("Failed to fetch questions", err);
        } finally {
            setLoading(false);
        }
    };

    const createWard = async () => {
        if (!newWardName.trim() || soleSelectedAssemblyNo == null) {
            setMessage("Select exactly one assembly before creating a ward.");
            return;
        }
        try {
            const res = await fetch(`${API_BASE_URL}/api/wards`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ward_name_en: newWardName.trim(), assembly_no: soleSelectedAssemblyNo }),
            });
            if (res.ok) {
                setNewWardName("");
                void fetchWardsForSelection(assemblyKeysSelected);
                setMessage("Ward created successfully.");
            } else {
                const data = await res.json();
                setMessage(data.detail || "Could not create ward.");
            }
        } catch (err) {
            console.error("Failed to create ward", err);
            setMessage("Could not create ward.");
        }
    };

    const saveQuestions = async () => {
        if (!selectedWard) return;
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/wards/${encodeURIComponent(selectedWard.ward_name_en)}/questions`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(questions.map(toApiQuestion)),
            });
            if (res.ok) {
                setMessage("Questions saved successfully!");
                setTimeout(() => setMessage(null), 3000);
            }
        } catch (err) {
            console.error("Failed to save questions", err);
        } finally {
            setLoading(false);
        }
    };

    const addQuestion = () => {
        setQuestions([
            ...questions,
            {
                text: "",
                type: "choice",
                options: [""],
                fieldLabels: [],
            },
        ]);
    };

    const removeQuestion = (index: number) => {
        setQuestions(questions.filter((_, i) => i !== index));
    };

    const updateQuestionText = (index: number, text: string) => {
        const newQuestions = [...questions];
        newQuestions[index].text = text;
        setQuestions(newQuestions);
    };

    const setQuestionType = (index: number, type: QuestionFieldType) => {
        const newQuestions = [...questions];
        const current = newQuestions[index];
        if (type === "text") {
            newQuestions[index] = {
                ...current,
                type: "text",
                options: [],
                fieldLabels: current.fieldLabels.length ? current.fieldLabels : [""],
            };
        } else {
            newQuestions[index] = {
                ...current,
                type: "choice",
                options: current.options.length ? current.options : [""],
                fieldLabels: [],
            };
        }
        setQuestions(newQuestions);
    };

    const addOption = (qIndex: number) => {
        const newQuestions = [...questions];
        newQuestions[qIndex].options.push("");
        setQuestions(newQuestions);
    };

    const updateOption = (qIndex: number, oIndex: number, text: string) => {
        const newQuestions = [...questions];
        newQuestions[qIndex].options[oIndex] = text;
        setQuestions(newQuestions);
    };

    const removeOption = (qIndex: number, oIndex: number) => {
        const newQuestions = [...questions];
        newQuestions[qIndex].options = newQuestions[qIndex].options.filter((_, i) => i !== oIndex);
        setQuestions(newQuestions);
    };

    const updateFieldLabel = (qIndex: number, fIndex: number, text: string) => {
        const newQuestions = [...questions];
        newQuestions[qIndex].fieldLabels[fIndex] = text;
        setQuestions(newQuestions);
    };

    const addTextField = (qIndex: number) => {
        const newQuestions = [...questions];
        newQuestions[qIndex].fieldLabels.push("");
        setQuestions(newQuestions);
    };

    const removeTextField = (qIndex: number, fIndex: number) => {
        const newQuestions = [...questions];
        newQuestions[qIndex].fieldLabels = newQuestions[qIndex].fieldLabels.filter((_, i) => i !== fIndex);
        setQuestions(newQuestions);
    };

    const readApiDetail = async (res: Response): Promise<string> => {
        const raw = await res.text();
        try {
            const data = JSON.parse(raw) as { detail?: string | string[] };
            const detail = data.detail;
            if (Array.isArray(detail)) return detail.join(", ");
            if (typeof detail === "string") return detail;
        } catch {
            /* plain text */
        }
        return raw.slice(0, 240) || "Request failed";
    };

    const deactivateAssembly = async (assemblyNo: number) => {
        const token = localStorage.getItem("token");
        if (!token) return;
        const previewRes = await fetch(
            `${API_BASE_URL}/api/assemblies/${assemblyNo}/deactivate-preview`,
            { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!previewRes.ok) {
            setMessage(await readApiDetail(previewRes));
            return;
        }
        const preview = (await previewRes.json()) as { response_count: number; label: string };
        const confirmMsg =
            preview.response_count > 0
                ? `${preview.response_count} survey response(s) are linked to "${preview.label}" or its wards. They will appear as Unassigned in Field Records (assembly/ward cleared). Deactivate this assembly anyway?`
                : `Deactivate assembly "${preview.label}"? It will be hidden from lists and its wards will be deactivated.`;
        if (!window.confirm(confirmMsg)) return;
        const res = await fetch(`${API_BASE_URL}/api/assemblies/${assemblyNo}/deactivate`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
            const data = (await res.json()) as { responses_orphaned?: number };
            setMessage(
                `Assembly deactivated.${data.responses_orphaned ? ` ${data.responses_orphaned} response(s) moved to Unassigned.` : ""}`,
            );
            setAssemblyFilter({ mode: "partial", selected: [] });
            setSelectedWard(null);
            await fetchAssemblies();
        } else {
            setMessage(await readApiDetail(res));
        }
    };

    const deactivateWard = async (wardId: number) => {
        const token = localStorage.getItem("token");
        if (!token) return;
        const previewRes = await fetch(`${API_BASE_URL}/api/wards/${wardId}/deactivate-preview`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!previewRes.ok) {
            setMessage(await readApiDetail(previewRes));
            return;
        }
        const preview = (await previewRes.json()) as { response_count: number; label: string };
        const confirmMsg =
            preview.response_count > 0
                ? `${preview.response_count} survey response(s) are linked to ward "${preview.label}". They will appear as Unassigned in Field Records (assembly/ward cleared). Deactivate this ward anyway?`
                : `Deactivate ward "${preview.label}"? It will be hidden from default lists and new surveys will be blocked.`;
        if (!window.confirm(confirmMsg)) return;
        const res = await fetch(`${API_BASE_URL}/api/wards/${wardId}/deactivate`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
            const data = (await res.json()) as { responses_orphaned?: number };
            setMessage(
                `Ward deactivated.${data.responses_orphaned ? ` ${data.responses_orphaned} response(s) moved to Unassigned.` : ""}`,
            );
            void fetchWardsForSelection(assemblyKeysSelected);
            if (selectedWard?.id === wardId) setSelectedWard(null);
        } else {
            setMessage(await readApiDetail(res));
        }
    };

    const importBoothsForWard = async () => {
        if (!selectedWard || !boothImportFile) {
            setMessage("Select a ward and choose an Excel file.");
            return;
        }
        const fileName = boothImportFile.name.toLowerCase();
        if (!fileName.endsWith(".xlsx")) {
            setMessage("Booth import requires .xlsx format (Excel workbook). Save your sheet as .xlsx and try again.");
            return;
        }
        if (
            !window.confirm(
                "This replaces polling stations for this ward with rows from the file. Continue?",
            )
        ) {
            return;
        }
        const token = localStorage.getItem("token");
        if (!token) return;
        setImportingBooths(true);
        try {
            const form = new FormData();
            form.append("file", boothImportFile);
            const res = await fetch(
                `${API_BASE_URL}/api/wards/${selectedWard.id}/booths/import?mode=replace`,
                {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}` },
                    body: form,
                },
            );
            const raw = await res.text();
            let data: {
                detail?: string | string[];
                inserted?: number;
                updated?: number;
                deactivated?: number;
                errors?: string[];
            } = {};
            try {
                data = raw ? JSON.parse(raw) : {};
            } catch {
                throw new Error(
                    raw.trim().startsWith("Internal")
                        ? "Server error during import — ensure openpyxl is installed on the API and check server logs."
                        : raw.slice(0, 240) || "Import failed (invalid server response)",
                );
            }
            if (!res.ok) {
                const detail = data.detail;
                const msg = Array.isArray(detail) ? detail.join(", ") : detail || "Import failed";
                throw new Error(typeof msg === "string" ? msg : "Import failed");
            }
            const warn =
                Array.isArray(data.errors) && data.errors.length > 0
                    ? ` Warnings: ${data.errors.slice(0, 3).join("; ")}`
                    : "";
            setMessage(
                `Saved ${(data.inserted ?? 0) + (data.updated ?? 0)} booth(s) for this ward ` +
                    `(${data.inserted ?? 0} new, ${data.updated ?? 0} updated, ${data.deactivated ?? 0} deactivated).${warn}`,
            );
            setBoothImportFile(null);
        } catch (err) {
            setMessage(err instanceof Error ? err.message : "Booth import failed.");
        } finally {
            setImportingBooths(false);
        }
    };

    const copyToClipboard = (wardName: string) => {
        const url = `${window.location.origin}/w/${encodeURIComponent(wardName)}`;
        navigator.clipboard.writeText(url);
        setCopiedWardName(wardName);
        setTimeout(() => setCopiedWardName(null), 2000);
    };

    return (
        <div className="ps-ward-editor grid grid-cols-1 lg:grid-cols-12 gap-3 animate-in fade-in duration-500">
            {/* Sidebar: Ward Selection */}
            <aside className="lg:col-span-3 space-y-3">
                <div className="bg-white rounded-xl p-3 border border-slate-200/80">
                    <h2 className="text-[11px] font-semibold text-slate-800 mb-2 flex items-center gap-1.5 tracking-tight">
                        <ListPlus className="text-indigo-500" size={14} />
                        Assembly & Wards
                    </h2>

                    <div className="space-y-2 border-b border-slate-100 pb-3">
                        <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">Select existing assembly</label>
                        <MultiFilterSelect
                            options={visibleAssemblies.map((assembly) => ({
                                value: String(assembly.assembly_no),
                                label: `${assembly.assembly_name_en || `Assembly ${assembly.assembly_no}`} (${assembly.assembly_no})${
                                    assembly.is_active === false ? " · inactive" : ""
                                }`,
                            }))}
                            value={assemblyFilter}
                            onChange={(next) => {
                                setIsCreatingAssembly(false);
                                setAssemblyFilter(next);
                                setSelectedWard(null);
                                setQuestions([]);
                                setMessage(null);
                            }}
                            allLabel={`All assemblies (${visibleAssemblies.length})`}
                            searchable
                            searchPlaceholder="Search assemblies…"
                        />
                        {soleSelectedAssemblyNo != null ? (
                            <button
                                type="button"
                                onClick={() => deactivateAssembly(soleSelectedAssemblyNo)}
                                className="w-full rounded-md border border-amber-200 py-1.5 text-[10px] font-semibold text-amber-800"
                            >
                                Deactivate assembly {soleSelectedAssemblyNo}
                            </button>
                        ) : null}
                        <button
                            type="button"
                            onClick={() => {
                                setIsCreatingAssembly((value) => !value);
                                setMessage(null);
                            }}
                            className="w-full rounded-md border border-dashed border-slate-200 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                        >
                            {isCreatingAssembly ? "Cancel new assembly" : "Other — Create new assembly"}
                        </button>

                        {isCreatingAssembly && (
                            <>
                                <div className="grid grid-cols-3 gap-1.5 pt-1">
                                    <input
                                        inputMode="numeric"
                                        placeholder="No."
                                        value={newAssemblyNo}
                                        onChange={(event) => setNewAssemblyNo(event.target.value)}
                                        className="rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium outline-none focus:border-indigo-500"
                                    />
                                    <input
                                        placeholder="New assembly name"
                                        value={newAssemblyName}
                                        onChange={(event) => setNewAssemblyName(event.target.value)}
                                        className="col-span-2 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium outline-none focus:border-indigo-500"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={createAssembly}
                                    disabled={loading}
                                    className="w-full rounded-md border border-indigo-200 bg-indigo-50 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                                >
                                    Create Assembly
                                </button>
                            </>
                        )}
                        {message && !selectedWard && (
                            <p className="text-[11px] font-medium text-emerald-600">{message}</p>
                        )}
                    </div>

                    <div className="space-y-1 my-3 max-h-[calc(100vh-410px)] overflow-y-auto pr-1 custom-scrollbar">
                        <label className="flex items-center gap-2 px-1 py-1 text-[10px] font-semibold text-slate-500">
                            <input
                                type="checkbox"
                                checked={showInactive}
                                onChange={(e) => setShowInactive(e.target.checked)}
                            />
                            Show inactive assemblies & wards
                        </label>
                        {assemblyFilter.mode === "none" && !isCreatingAssembly && (
                            <p className="px-2 py-4 text-center text-xs text-slate-500">
                                No assemblies selected — use All or pick assemblies to view wards.
                            </p>
                        )}
                        {visibleWards.map((ward) => (
                            <div
                                key={ward.id}
                                onClick={() => {
                                    setSelectedWard(ward);
                                    fetchQuestions(ward.ward_name_en);
                                }}
                                className={cn(
                                    "w-full flex items-center justify-between px-2.5 py-2 rounded-lg transition-all group cursor-pointer",
                                    selectedWard?.id === ward.id
                                        ? "bg-indigo-600 text-white shadow-sm"
                                        : "hover:bg-slate-50 text-slate-600 hover:text-slate-900"
                                )}
                            >
                                <div className="text-left min-w-0">
                                    <p className="text-xs font-semibold truncate">
                                        {ward.ward_name_en}
                                        {ward.is_active === false ? (
                                            <span className="ml-1 text-[9px] font-bold uppercase text-amber-600">inactive</span>
                                        ) : null}
                                    </p>
                                    <div className="flex items-center gap-1 mt-0.5">
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                copyToClipboard(ward.ward_name_en);
                                            }}
                                            className={cn(
                                                "flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors text-[9px] font-bold uppercase tracking-wide",
                                                selectedWard?.id === ward.id ? "bg-white/20 text-white hover:bg-white/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                                            )}
                                        >
                                            {copiedWardName === ward.ward_name_en ? <Check size={8} /> : <Copy size={8} />}
                                            {copiedWardName === ward.ward_name_en ? "Copied" : "Copy Link"}
                                        </button>
                                    </div>
                                </div>
                                <ChevronRight size={14} className={cn("shrink-0 transition-transform", selectedWard?.id === ward.id ? "rotate-90" : "group-hover:translate-x-0.5")} />
                            </div>
                        ))}
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-2">
                            Add New Ward Inside Selected Assembly
                        </h3>
                        <div className="space-y-1.5">
                            <input
                                placeholder="Ward Name (e.g. KR Puram)"
                                value={newWardName}
                                onChange={(e) => setNewWardName(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            />
                            <button
                                type="button"
                                onClick={createWard}
                                disabled={soleSelectedAssemblyNo == null || loading}
                                className="w-full py-1.5 bg-slate-900 text-white rounded-md font-semibold text-xs hover:bg-black transition-all disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {soleSelectedAssemblyNo == null ? "Select One Assembly" : "Create Ward"}
                            </button>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Main Area: Question Config */}
            <main className="lg:col-span-9 flex flex-col gap-2">
                {!selectedWard ? (
                    <div className="h-full min-h-[280px] flex flex-col items-center justify-center bg-slate-100/50 rounded-lg border border-dashed border-slate-200 p-6 text-center">
                        <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm border border-slate-100 mb-3">
                            <Layout className="text-indigo-400" size={20} />
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 mb-1">No Ward Selected</h3>
                        <p className="text-xs text-slate-500 max-w-sm">Select a ward from the sidebar to manage its survey questions.</p>
                    </div>
                ) : (
                    <>
                        <div className="ps-booth-import rounded-xl border border-slate-200 bg-slate-50/90 p-3 mb-2 space-y-3">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                                    Polling stations (Excel)
                                </p>
                                <p className="mt-1 text-[10px] text-slate-500">
                                    Use a .xlsx file: column A = booth number (PART NO), column B = booth name (BOOTH_NAME).{" "}
                                    <a
                                        className="font-semibold text-indigo-600 underline-offset-2 hover:underline"
                                        href="/downloads/booth_import_sample.xlsx"
                                        download
                                    >
                                        Download template
                                    </a>
                                </p>
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                                <input
                                    ref={boothFileInputRef}
                                    type="file"
                                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                    className="sr-only"
                                    onChange={(e) => setBoothImportFile(e.target.files?.[0] ?? null)}
                                />
                                <button
                                    type="button"
                                    onClick={() => boothFileInputRef.current?.click()}
                                    className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-indigo-300 bg-white px-4 py-2.5 text-xs font-bold text-indigo-800 shadow-sm transition hover:border-indigo-400 hover:bg-indigo-50"
                                >
                                    <Upload className="h-4 w-4 shrink-0" aria-hidden />
                                    {boothImportFile ? "Change Excel file" : "Choose Excel file to import"}
                                </button>
                                {boothImportFile ? (
                                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                                        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                        <span className="truncate">{boothImportFile.name}</span>
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-medium text-slate-400">No file selected yet</span>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2">
                                <button
                                    type="button"
                                    disabled={importingBooths || !boothImportFile}
                                    onClick={importBoothsForWard}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <Upload className="h-3.5 w-3.5" aria-hidden />
                                    {importingBooths
                                        ? "Extracting & saving…"
                                        : "Extract booths from uploaded Excel and Save"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => deactivateWard(selectedWard.id)}
                                    className="rounded-lg border border-red-200 bg-white px-3 py-2 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                                >
                                    Deactivate ward
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                            <h2 className="text-[13px] font-semibold text-slate-800 tracking-tight">
                                Questions for <span className="text-indigo-600">{selectedWard.ward_name_en}</span>
                            </h2>
                            <div className="flex items-center gap-2 shrink-0">
                                {message && <p className="text-[11px] font-medium text-emerald-600">{message}</p>}
                                <button
                                    type="button"
                                    onClick={() => {
                                        const token = localStorage.getItem("token");
                                        if (!token) return;
                                        void fetchAllSurveyResponses(token).then((rows) =>
                                            exportResponsesCsv(rows, selectedWard.ward_name_en),
                                        );
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition-all hover:border-slate-300 hover:bg-slate-50"
                                >
                                    <Download size={14} />
                                    Export
                                </button>
                                <button
                                    onClick={saveQuestions}
                                    disabled={loading}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-all disabled:opacity-50 shadow-sm shadow-indigo-200/50"
                                >
                                    <Save size={14} />
                                    {loading ? "Saving..." : "Save Changes"}
                                </button>
                            </div>
                        </div>

                        <div className="grid gap-2">
                            {questions.map((q, qIndex) => (
                                <div key={qIndex} className="ps-question-card">
                                    <div className="flex justify-between items-start mb-2 gap-2">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1.5">
                                                <label className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                                                    Question {qIndex + 1}
                                                </label>
                                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                                    {q.type === "text" ? "Input Fields" : "Multiple Choice"}
                                                </span>
                                            </div>
                                            <input
                                                value={q.text}
                                                onChange={(e) => updateQuestionText(qIndex, e.target.value)}
                                                placeholder="Kannada | English | field_key"
                                                className="w-full text-[13px] font-medium text-slate-900 border-none p-0 focus:ring-0 outline-none placeholder:text-slate-300 tracking-tight"
                                            />
                                        </div>
                                        <button
                                            onClick={() => removeQuestion(qIndex)}
                                            className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-all shrink-0"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-2 mb-2">
                                        <button
                                            type="button"
                                            onClick={() => setQuestionType(qIndex, "choice")}
                                            className={cn("ps-type-pill", q.type === "choice" && "is-active")}
                                        >
                                            <ListChecks size={12} />
                                            Multiple Choice
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setQuestionType(qIndex, "text")}
                                            className={cn("ps-type-pill", q.type === "text" && "is-active")}
                                        >
                                            <TextCursorInput size={12} />
                                            Input Fields
                                        </button>
                                    </div>

                                    {q.type === "text" ? (
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block">
                                                Field labels (respondent can click Add for more entries)
                                            </label>
                                            {q.fieldLabels.map((label, fIndex) => (
                                                <div key={fIndex} className="flex items-center gap-2 group">
                                                    <div className="w-5 h-5 rounded-md bg-indigo-50 flex items-center justify-center text-[10px] font-bold text-indigo-500 shrink-0">
                                                        {fIndex + 1}
                                                    </div>
                                                    <input
                                                        value={label}
                                                        onChange={(e) => updateFieldLabel(qIndex, fIndex, e.target.value)}
                                                        placeholder="Field label (e.g. Candidate 1)"
                                                        className="flex-1 bg-slate-50 px-2.5 py-1.5 rounded-md border border-transparent focus:border-indigo-500 focus:bg-white text-xs font-medium text-slate-700 outline-none"
                                                    />
                                                    <button
                                                        onClick={() => removeTextField(qIndex, fIndex)}
                                                        className="p-1 opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all shrink-0"
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                            ))}
                                            <button
                                                onClick={() => addTextField(qIndex)}
                                                className="flex items-center gap-1 text-indigo-600 text-xs font-semibold hover:bg-indigo-50 px-2 py-1 rounded-md transition-all"
                                            >
                                                <Plus size={12} />
                                                Add Field
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-1.5">
                                            <label className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block">Options</label>
                                            {q.options.map((opt, oIndex) => (
                                                <div key={oIndex} className="flex items-center gap-2 group">
                                                    <div className="w-5 h-5 rounded-full bg-slate-50 flex items-center justify-center text-[10px] font-bold text-slate-400 border border-slate-100 shrink-0">
                                                        {String.fromCharCode(65 + oIndex)}
                                                    </div>
                                                    <input
                                                        value={opt}
                                                        onChange={(e) => updateOption(qIndex, oIndex, e.target.value)}
                                                        placeholder={`Option ${oIndex + 1}`}
                                                        className="flex-1 bg-slate-50 px-2.5 py-1.5 rounded-md border border-transparent focus:border-indigo-500 focus:bg-white text-xs font-medium text-slate-700 outline-none"
                                                    />
                                                    <button
                                                        onClick={() => removeOption(qIndex, oIndex)}
                                                        className="p-1 opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition-all shrink-0"
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                            ))}
                                            <button
                                                onClick={() => addOption(qIndex)}
                                                className="flex items-center gap-1 text-indigo-600 text-xs font-semibold hover:bg-indigo-50 px-2 py-1 rounded-md transition-all"
                                            >
                                                <Plus size={12} />
                                                Add Option
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}

                            <button
                                type="button"
                                onClick={addQuestion}
                                className="w-full py-3 border border-dashed border-indigo-200 rounded-xl text-indigo-500 font-semibold text-xs flex items-center justify-center gap-2 hover:bg-indigo-50/40 hover:border-indigo-400 hover:text-indigo-600 transition-all"
                            >
                                <Plus size={14} />
                                Add New Question
                            </button>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}
