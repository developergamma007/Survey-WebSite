import { API_BASE_URL } from "@/lib/config";
import type { SurveyFieldConfig } from "@/lib/surveyFieldConfig";

export type SurveyBootstrapWard = {
  id: number;
  ward_name_en: string | null;
  assembly_no: number | null;
};

export type SurveyBootstrapAssembly = {
  assembly_no: number;
  assembly_name_en: string | null;
};

export type SurveyBootstrapBooth = {
  id: number;
  ward_id: number;
  booth_no: string;
  booth_add_en: string;
};

export type SurveyBootstrapQuestion = {
  id: number;
  text: string;
  options: string;
};

export type SurveyBootstrapPayload = {
  ward: SurveyBootstrapWard | null;
  assembly: SurveyBootstrapAssembly | null;
  booths: SurveyBootstrapBooth[];
  form_config: SurveyFieldConfig;
  questions: SurveyBootstrapQuestion[];
};

export async function fetchSurveyBootstrap(wardLink: string): Promise<SurveyBootstrapPayload> {
  const params = new URLSearchParams({ ward: wardLink });
  const res = await fetch(`${API_BASE_URL}/api/survey-bootstrap?${params}`);
  if (!res.ok) {
    throw new Error("Failed to load survey scope");
  }
  return (await res.json()) as SurveyBootstrapPayload;
}