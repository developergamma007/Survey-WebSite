/** Normalize text for booth dropdown search (number or name). */
export function normalizeBoothSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s\-_/.,]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Match query against booth number and/or name tokens. */
export function matchesBoothDropdownSearch(haystack: string, query: string): boolean {
  const q = normalizeBoothSearchText(query);
  if (!q) return true;
  const h = normalizeBoothSearchText(haystack);
  const qCompact = q.replace(/\s/g, "");
  const hCompact = h.replace(/\s/g, "");
  if (hCompact.includes(qCompact) || h.includes(q)) return true;
  const tokens = q.split(" ").filter(Boolean);
  if (tokens.length <= 1) return false;
  return tokens.every(
    (token) => h.includes(token) || hCompact.includes(token.replace(/\s/g, "")),
  );
}

/** Normalize booth numbers from API/Excel (e.g. "25.0" → "25"). */
export function normalizeBoothNo(raw: string | number | null | undefined): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const asNum = Number(s);
  if (Number.isFinite(asNum) && String(asNum) === s.replace(/\.0+$/, "")) {
    return String(Math.trunc(asNum));
  }
  return s.replace(/\.0+$/, "");
}

/** Votabase-style: "172 - Gramanthara High School…" */
export function formatBoothDropdownLabel(booth: {
  booth_no: string;
  booth_add_en?: string | null;
}): string {
  const no = normalizeBoothNo(booth.booth_no);
  const name = String(booth.booth_add_en ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (no && name) return `${no} - ${name}`;
  if (name) return name;
  if (no) return `Booth ${no}`;
  return "Polling station";
}

export type BoothDropdownOption = {
  id: number;
  label: string;
  subLabel?: string;
  searchText: string;
};

export function boothToDropdownOption(booth: {
  id: number;
  booth_no: string;
  booth_add_en?: string | null;
  booth_add_local?: string | null;
}): BoothDropdownOption {
  const label = formatBoothDropdownLabel(booth);
  const rawNo = String(booth.booth_no ?? "").trim();
  const no = normalizeBoothNo(booth.booth_no);
  const name = String(booth.booth_add_en ?? "").trim();
  const local = String(booth.booth_add_local ?? "").trim();
  const subLabel =
    local && local !== name ? local : no ? `Booth no. ${no}` : undefined;
  const searchText = [rawNo, no, name, local, label, subLabel]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return { id: booth.id, label, subLabel, searchText };
}