export type WardLike = {
  id: number;
  ward_name_en: string | null;
  assembly_no?: number | null;
};

export type AssemblyLike = {
  assembly_no: number;
  assembly_name_en: string | null;
};

/** Decode ?ward= query values (handles accidental double-encoding). */
export function normalizeWardQueryParam(raw: string | null | undefined): string {
  let value = String(raw ?? "").trim();
  for (let i = 0; i < 3; i += 1) {
    try {
      const decoded = decodeURIComponent(value);
      if (decoded === value) break;
      value = decoded.trim();
    } catch {
      break;
    }
  }
  return value.replace(/\s+/g, " ").trim();
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function findWardByLinkedName(wards: WardLike[], linkedName: string): WardLike | undefined {
  const target = normalizeName(normalizeWardQueryParam(linkedName));
  if (!target) return undefined;

  return wards.find((ward) => normalizeName(ward.ward_name_en || "") === target);
}

export function assemblyLabelForWard(
  ward: WardLike | undefined,
  assemblies: AssemblyLike[]
): { assemblyNo: number; assemblyName: string } {
  const assemblyNo = ward?.assembly_no ?? 0;
  if (!assemblyNo) {
    return { assemblyNo: 0, assemblyName: "" };
  }
  const row = assemblies.find((item) => item.assembly_no === assemblyNo);
  const name = row?.assembly_name_en?.trim() || `Assembly ${assemblyNo}`;
  return { assemblyNo, assemblyName: name };
}

/** Block submit when ward/assembly UI is empty or ward was not resolved from the catalog. */
export function validateSurveyorWardScope(
  form: { assembly: string; assemblyNo?: number; gbaWard: string; gbaWardId: number },
  options?: { wardFieldEnabled?: boolean },
): string | null {
  const wardEnabled = options?.wardFieldEnabled ?? true;
  if (!wardEnabled) return null;
  const assemblyNo = form.assemblyNo ?? 0;
  const assembly = form.assembly.trim();
  if (assemblyNo <= 0 || !assembly) {
    return "Assembly is missing. Open your survey link from Survey Flow or wait for the form to finish loading.";
  }
  const ward = form.gbaWard.trim();
  if (!ward || form.gbaWardId <= 0) {
    return "Ward is missing or could not be matched. Open your survey link from Survey Flow or refresh and try again.";
  }
  return null;
}

/** Require a booth from the imported list when booths exist for the ward. */
export function validateSurveyorBoothScope(
  form: { pollingStationId: number; pollingStationName?: string },
  options: {
    pollingStationEnabled?: boolean;
    boothsAvailable: number;
    allowManualWhenNoBooths?: boolean;
    boothsLoading?: boolean;
  },
): string | null {
  const enabled = options.pollingStationEnabled ?? true;
  if (!enabled) return null;
  if (options.boothsLoading) {
    return "Loading polling stations for this ward…";
  }
  const count = options.boothsAvailable;
  if (count > 0) {
    if (!form.pollingStationId || form.pollingStationId <= 0) {
      return "Select a polling station (booth) from the list for this ward.";
    }
    return null;
  }
  if (options.allowManualWhenNoBooths) {
    const name = String(form.pollingStationName ?? "").trim();
    if (!name) {
      return "No booths are imported for this ward yet. Enter a polling station name, or ask admin to import booths from Excel in Survey Flow.";
    }
    return null;
  }
  return "No polling stations are loaded for this ward. Ask admin to import booths from Excel in Survey Flow (column A: PART NO, column B: BOOTH_NAME), then refresh.";
}
