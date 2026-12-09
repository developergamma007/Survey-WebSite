"use client";

import { useMemo } from "react";
import {
  FIELD_RECORDS_UNASSIGNED_ASSEMBLY,
  FIELD_RECORDS_UNASSIGNED_WARD,
  singleFieldRecordsRealWardFromValue,
} from "@/lib/fieldRecordsFilter";
import MultiFilterSelect, { type MultiFilterOption } from "./MultiFilterSelect";
import type { MultiFilterValue } from "@/lib/multiScopeFilter";

type Ward = { id: number; ward_name_en: string };

type Props = {
  wards: Ward[];
  value: MultiFilterValue;
  onChange: (value: MultiFilterValue) => void;
  unassignedAssemblyCount?: number;
  unassignedWardCount?: number;
  totalCount?: number;
  className?: string;
};

export { singleFieldRecordsRealWardFromValue };

export default function WardFilterSelect({
  wards,
  value,
  onChange,
  unassignedAssemblyCount = 0,
  unassignedWardCount = 0,
  totalCount,
  className,
}: Props) {
  const options = useMemo((): MultiFilterOption[] => {
    const items: MultiFilterOption[] = [];
    if (unassignedAssemblyCount > 0) {
      items.push({
        value: FIELD_RECORDS_UNASSIGNED_ASSEMBLY,
        label: `Unassigned assembly (${unassignedAssemblyCount})`,
      });
    }
    if (unassignedWardCount > 0) {
      items.push({
        value: FIELD_RECORDS_UNASSIGNED_WARD,
        label: `Unassigned ward (${unassignedWardCount})`,
      });
    }
    for (const ward of wards) {
      items.push({ value: ward.ward_name_en, label: ward.ward_name_en });
    }
    return items;
  }, [wards, unassignedAssemblyCount, unassignedWardCount]);

  const allLabel = totalCount != null ? `All Wards/Assembly (${totalCount})` : "All Wards/Assembly";

  return (
    <MultiFilterSelect
      options={options}
      value={value}
      onChange={onChange}
      allLabel={allLabel}
      searchPlaceholder="Search wards…"
      className={className}
    />
  );
}