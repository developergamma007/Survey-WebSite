import type { SurveyorProfile } from "@/lib/surveyorSession";

export type AssemblyPick = { assembly_no: number; assembly_name_en?: string | null };

export function allowedAssemblyNos(profile: SurveyorProfile | null | undefined): number[] | null {
  if (!profile?.is_admin || profile.is_platform_admin) return null;
  if (profile.assembly_scope_nos?.length) {
    return Array.from(
      new Set(profile.assembly_scope_nos.map((n) => Number(n)).filter((n) => Number.isFinite(n))),
    );
  }
  if (profile.assembly_scope_no != null) return [profile.assembly_scope_no];
  return [];
}

export function isAssemblyScopedAdmin(profile: SurveyorProfile | null | undefined): boolean {
  if (!profile?.is_admin) return false;
  if (profile.is_platform_admin) return false;
  const allowed = allowedAssemblyNos(profile);
  return Array.isArray(allowed) && allowed.length > 0;
}

export function lockedAssemblyNo(profile: SurveyorProfile | null | undefined): number | null {
  if (!isAssemblyScopedAdmin(profile)) return null;
  return profile!.assembly_scope_no ?? null;
}

export function lockedAssemblyLabel(profile: SurveyorProfile | null | undefined): string | null {
  if (!isAssemblyScopedAdmin(profile)) return null;
  return (
    profile?.assembly_scope_name?.trim() ||
    (profile?.assembly_scope_no != null ? `Assembly ${profile.assembly_scope_no}` : null)
  );
}

export function filterAssembliesForAdmin<T extends AssemblyPick>(
  items: T[],
  profile: SurveyorProfile | null | undefined,
): T[] {
  const allowed = allowedAssemblyNos(profile);
  if (allowed === null) return items;
  if (allowed.length === 0) return [];
  const allowSet = new Set(allowed);
  return items.filter((row) => allowSet.has(Number(row.assembly_no)));
}

export function filterWardsForAdmin<T extends { assembly_no?: number | null }>(
  items: T[],
  profile: SurveyorProfile | null | undefined,
): T[] {
  const allowed = allowedAssemblyNos(profile);
  if (allowed === null) return items;
  if (allowed.length === 0) return [];
  const allowSet = new Set(allowed);
  return items.filter((row) => row.assembly_no != null && allowSet.has(Number(row.assembly_no)));
}

export function assemblyNameMatchesAllowedScope(
  assemblyLabel: string,
  profile: SurveyorProfile | null | undefined,
  catalog: AssemblyPick[] = [],
): boolean {
  const allowed = allowedAssemblyNos(profile);
  if (allowed === null) return true;
  const value = assemblyLabel.trim().toLowerCase();
  if (!value) return false;
  for (const asmNo of allowed) {
    const pick = catalog.find((row) => row.assembly_no === asmNo);
    const name = (pick?.assembly_name_en || `Assembly ${asmNo}`).trim().toLowerCase();
    if (value === name || value.includes(name) || value.includes(`(${asmNo})`) || value.includes(` ${asmNo}`)) {
      return true;
    }
  }
  return false;
}

export function matchesLockedAssemblyName(
  assemblyLabel: string,
  profile: SurveyorProfile | null | undefined,
): boolean {
  const lockNo = lockedAssemblyNo(profile);
  const lockName = lockedAssemblyLabel(profile)?.toLowerCase() ?? "";
  if (lockNo == null) return true;
  const value = assemblyLabel.trim().toLowerCase();
  if (!value) return false;
  if (lockName && (value === lockName || value.includes(lockName))) return true;
  return value.includes(`(${lockNo})`) || value.includes(` ${lockNo}`);
}