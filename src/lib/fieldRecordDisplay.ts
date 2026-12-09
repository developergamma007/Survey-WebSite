import { hasSurveyAudio } from "@/lib/audioRecording";
import { getRecordCellValue, parseDynamicAnswers, type RecordColumn, type SurveyResponseRow } from "@/lib/surveyFieldKeys";
import type { SurveyorProfile } from "@/lib/surveyorSession";

const SUPERVISOR_VISIBLE = new Set([
  "id",
  "au_name",
  "submission_date",
  "survey_start",
  "survey_end",
  "survey_duration",
  "team_code",
  "village",
  "assembly_col",
  "polling_station",
  "name",
  "gender",
  "audio",
  "geotag",
  "mobile",
]);

export function isFieldSupervisorProfile(profile: SurveyorProfile | null | undefined): boolean {
  return Boolean(profile?.is_field_supervisor || profile?.field_record_view_mode === "supervisor");
}

export function maskMobile(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

export function audioCaptureStatusText(row: SurveyResponseRow): string {
  return hasSurveyAudio(row) ? "Captured" : "Not Captured";
}

export function supervisorCellText(row: SurveyResponseRow, col: RecordColumn): string {
  if (col.key === "audio") {
    return audioCaptureStatusText(row);
  }
  if (col.key === "geotag") {
    return row.latitude != null && row.longitude != null ? "Location Captured" : "Location Not Captured";
  }
  if (col.key === "mobile") {
    const raw = getRecordCellValue(row, col.key, col.legacyKeys);
    return maskMobile(raw);
  }
  if (col.isDynamic) {
    const dynamic = parseDynamicAnswers(row.dynamic_answers);
    const val = dynamic[col.key] ?? dynamic[col.label] ?? "";
    return val?.trim() ? "1" : "0";
  }
  if (!SUPERVISOR_VISIBLE.has(col.key)) {
    const val = getRecordCellValue(row, col.key, col.legacyKeys);
    return val?.trim() ? "1" : "0";
  }
  return getRecordCellValue(row, col.key, col.legacyKeys);
}

export function supervisorCellClass(row: SurveyResponseRow, col: RecordColumn): string {
  if (col.key === "audio" && !hasSurveyAudio(row)) return "text-red-600 font-semibold";
  if (col.key === "geotag" && (row.latitude == null || row.longitude == null)) return "text-red-600 font-semibold";
  return "";
}