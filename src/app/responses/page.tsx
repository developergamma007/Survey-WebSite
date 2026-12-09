"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LogOut, LayoutDashboard, List, Activity, Vote, Settings2, Users, BarChart3, Shield } from "lucide-react";
import AdminsTab from "./AdminsTab";
import AnalyticsCharts from "./AnalyticsCharts";
import WardManagementTab from "./WardManagementTab";
import FormFieldsConfigTab from "./FormFieldsConfigTab";
import FieldRecordsTable from "./FieldRecordsTable";
import UsersTab from "./UsersTab";
import VolunteerAnalysisTab from "./VolunteerAnalysisTab";
import { motion, AnimatePresence } from "framer-motion";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { SurveyResponseRow } from "@/lib/surveyFieldKeys";
import { fetchAllSurveyResponses } from "@/lib/responsesApi";
import { clearSurveyorSession, fetchSurveyorProfile, saveCachedProfile, type SurveyorProfile } from "@/lib/surveyorSession";
import { AdminDashboardProvider } from "./AdminDashboardContext";
import { lockedAssemblyLabel, isAssemblyScopedAdmin } from "@/lib/adminAssemblyScope";
import { isFieldSupervisor, isResponsesAdmin } from "@/lib/adminUsers";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

type AdminTab = "analytics" | "list" | "questions" | "fields" | "users" | "admins" | "volunteer-analysis";

const VALID_TABS: AdminTab[] = ["analytics", "list", "questions", "fields", "users", "admins", "volunteer-analysis"];

const TABS_NEEDING_FULL_RESPONSES: AdminTab[] = ["analytics", "volunteer-analysis"];

const FIELD_SUPERVISOR_TABS: AdminTab[] = ["list", "volunteer-analysis"];

function parseTab(value: string | null): AdminTab {
    if (value && VALID_TABS.includes(value as AdminTab)) {
        return value as AdminTab;
    }
    return "analytics";
}

function ResponsesPageInner() {
    const [responses, setResponses] = useState<SurveyResponseRow[]>([]);
    const [responsesLoading, setResponsesLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();
    const searchParams = useSearchParams();
    const [activeTab, setActiveTab] = useState<AdminTab>(() => parseTab(searchParams.get("tab")));
    const [adminProfile, setAdminProfile] = useState<SurveyorProfile | null>(null);

    useEffect(() => {
        setActiveTab(parseTab(searchParams.get("tab")));
    }, [searchParams]);

    const supervisorView = isFieldSupervisor(adminProfile);

    const changeTab = (tab: AdminTab) => {
        setActiveTab(tab);
        router.replace(`/responses?tab=${tab}`, { scroll: false });
    };

    useEffect(() => {
        if (!supervisorView) return;
        if (!FIELD_SUPERVISOR_TABS.includes(activeTab)) {
            changeTab("list");
        }
    }, [supervisorView, activeTab]);

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            router.push("/login");
            return;
        }

        const fetchResponses = async () => {
            try {
                const profile = await fetchSurveyorProfile(token);
                if (!isResponsesAdmin(profile)) {
                    router.push("/login");
                    return;
                }
                saveCachedProfile(profile);
                setAdminProfile(profile);

            } catch (err) {
                setError("Error loading data");
            } finally {
                setLoading(false);
            }
        };

        fetchResponses();
    }, [router]);

    useEffect(() => {
        if (!TABS_NEEDING_FULL_RESPONSES.includes(activeTab)) return;
        const token = localStorage.getItem("token");
        if (!token || !adminProfile) return;

        let cancelled = false;
        setResponsesLoading(true);
        fetchAllSurveyResponses(token, undefined, { slim: true })
            .then((data) => {
                if (!cancelled) setResponses(data);
            })
            .catch(() => {
                if (!cancelled) setError("Error loading survey responses");
            })
            .finally(() => {
                if (!cancelled) setResponsesLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [activeTab, adminProfile]);

    const refreshResponses = useCallback(async () => {
        const token = localStorage.getItem("token");
        if (!token) return;
        setResponsesLoading(true);
        try {
            setResponses(await fetchAllSurveyResponses(token, undefined, { slim: true }));
        } finally {
            setResponsesLoading(false);
        }
    }, []);

    const handleLogout = () => {
        clearSurveyorSession();
        router.push("/login");
    };

    if (loading) return (
        <div className="ps-loading-screen flex min-h-screen flex-col items-center justify-center backdrop-blur-sm">
            <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="mb-4 h-12 w-12 rounded-full border-4 border-indigo-100 border-t-indigo-600"
            />
            <div className="text-lg font-medium text-gray-600">Syncing survey intelligence...</div>
        </div>
    );

    if (error) return (
        <div className="flex min-h-screen items-center justify-center bg-gray-50">
            <div className="rounded-2xl bg-white p-8 shadow-xl">
                <div className="text-center">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                        <Activity className="h-6 w-6" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900">Data Fetch Failed</h3>
                    <p className="mt-2 text-gray-600">{error}</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="mt-6 rounded-xl bg-gray-900 px-6 py-2 text-white transition-all hover:bg-gray-800"
                    >
                        Retry Connection
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen ps-admin-page text-slate-900 selection:bg-indigo-100 selection:text-indigo-900">
            <nav className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
                <div className="ps-content-area w-full">
                    <div className="flex h-12 justify-between items-center">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                                <Vote className="h-4 w-4" />
                            </div>
                            <h1 className="text-[15px] text-slate-900">
                                PulseSync <span className="text-emerald-600">Admin</span>
                            </h1>
                            <div className="flex items-center gap-1.5 ml-1 rounded-full bg-emerald-50 px-2 py-0.5 border border-emerald-100/80">
                                <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-[9px] font-semibold uppercase tracking-[0.08em] text-emerald-700">Live</span>
                            </div>
                        </div>
                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={handleLogout}
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-all hover:border-slate-300 hover:text-red-600"
                        >
                            <LogOut className="mr-1.5 h-3.5 w-3.5" />
                            Sign Out
                        </motion.button>
                    </div>
                </div>
            </nav>

            <main className="ps-content-area w-full py-3">
                {isAssemblyScopedAdmin(adminProfile) ? (
                    <div className="mb-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900">
                        Signed in for assembly: {lockedAssemblyLabel(adminProfile)}
                    </div>
                ) : null}
                <AdminDashboardProvider profile={adminProfile}>
                <div className="ps-tab-shell">
                    <div className="ps-tab-bar" role="tablist">
                        {!supervisorView ? (
                            <button
                                role="tab"
                                aria-selected={activeTab === 'analytics'}
                                onClick={() => changeTab("analytics")}
                                className={cn("ps-tab", activeTab === 'analytics' && "is-active")}
                            >
                                <LayoutDashboard className="h-3.5 w-3.5" />
                                Insights
                            </button>
                        ) : null}
                        <button
                            role="tab"
                            aria-selected={activeTab === 'list'}
                            onClick={() => changeTab("list")}
                            className={cn("ps-tab", activeTab === 'list' && "is-active")}
                        >
                            <List className="h-3.5 w-3.5" />
                            Field Records
                        </button>
                        {!supervisorView ? (
                            <>
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'questions'}
                                    onClick={() => changeTab("questions")}
                                    className={cn("ps-tab", activeTab === 'questions' && "is-active")}
                                >
                                    <Settings2 className="h-3.5 w-3.5" />
                                    Survey Flow
                                </button>
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'fields'}
                                    onClick={() => changeTab("fields")}
                                    className={cn("ps-tab", activeTab === 'fields' && "is-active")}
                                >
                                    <Settings2 className="h-3.5 w-3.5" />
                                    Form Fields
                                </button>
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'users'}
                                    onClick={() => changeTab("users")}
                                    className={cn("ps-tab", activeTab === 'users' && "is-active")}
                                >
                                    <Users className="h-3.5 w-3.5" />
                                    Users
                                </button>
                                <button
                                    role="tab"
                                    aria-selected={activeTab === 'admins'}
                                    onClick={() => changeTab("admins")}
                                    className={cn("ps-tab", activeTab === 'admins' && "is-active")}
                                >
                                    <Shield className="h-3.5 w-3.5" />
                                    Manage Admins
                                </button>
                            </>
                        ) : null}
                        <button
                            role="tab"
                            aria-selected={activeTab === 'volunteer-analysis'}
                            onClick={() => changeTab("volunteer-analysis")}
                            className={cn("ps-tab", activeTab === 'volunteer-analysis' && "is-active")}
                        >
                            <BarChart3 className="h-3.5 w-3.5" />
                            Volunteer Analysis
                        </button>
                    </div>

                    <div className="ps-tab-panel">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeTab}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.2, ease: "easeOut" }}
                            >
                                {activeTab === 'analytics' ? (
                                    responsesLoading && responses.length === 0 ? (
                                        <p className="ps-field-records-meta">Loading insights data…</p>
                                    ) : (
                                        <AnalyticsCharts data={responses} />
                                    )
                                ) : activeTab === 'list' ? (
                                    <FieldRecordsTable onRefresh={refreshResponses} />
                                ) : activeTab === 'questions' ? (
                                    <WardManagementTab />
                                ) : activeTab === 'users' ? (
                                    <UsersTab />
                                ) : activeTab === 'admins' ? (
                                    <AdminsTab />
                                ) : activeTab === 'volunteer-analysis' ? (
                                    responsesLoading && responses.length === 0 ? (
                                        <p className="ps-field-records-meta">Loading volunteer analysis…</p>
                                    ) : (
                                        <VolunteerAnalysisTab responses={responses} />
                                    )
                                ) : (
                                    <FormFieldsConfigTab />
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>
                </AdminDashboardProvider>
            </main>
        </div>
    );
}

export default function ResponsesPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50/50">
                    <div className="text-lg font-medium text-gray-600">Loading dashboard…</div>
                </div>
            }
        >
            <ResponsesPageInner />
        </Suspense>
    );
}

