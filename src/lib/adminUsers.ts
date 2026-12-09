import type { SurveyorProfile } from "@/lib/surveyorSession";

type AdminProfileRef =
  | string
  | null
  | undefined
  | SurveyorProfile
  | { username?: string | null; is_admin?: boolean; is_platform_admin?: boolean; is_field_supervisor?: boolean };

export function isResponsesAdmin(profileOrUsername: AdminProfileRef, isAdmin?: boolean): boolean {
  if (typeof profileOrUsername === "object" && profileOrUsername !== null) {
    return Boolean(profileOrUsername.is_admin);
  }
  if (isAdmin === true) return true;
  return false;
}

export function isAdminSubmitter(username: string | null | undefined): boolean {
  return isResponsesAdmin(username);
}

export function isFieldSupervisor(profile: SurveyorProfile | null | undefined): boolean {
  return Boolean(profile?.is_field_supervisor || profile?.field_record_view_mode === "supervisor");
}

export function canMutateFieldRecords(profile: SurveyorProfile | null | undefined): boolean {
  if (!profile || !isResponsesAdmin(profile)) return false;
  return !isFieldSupervisor(profile);
}

export function canDownloadVolunteerCsv(profile: SurveyorProfile | null | undefined): boolean {
  if (!profile || !isResponsesAdmin(profile)) return false;
  return !isFieldSupervisor(profile);
}

export function canExportFieldRecords(profile: SurveyorProfile | null | undefined): boolean {
  if (!profile || !isResponsesAdmin(profile)) return false;
  return !isFieldSupervisor(profile);
}

export function canViewFieldRecordAudio(profile: SurveyorProfile | null | undefined): boolean {
  if (!profile || !isResponsesAdmin(profile)) return false;
  return Boolean(profile.is_platform_admin);
}