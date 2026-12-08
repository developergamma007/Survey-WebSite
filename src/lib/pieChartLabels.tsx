import type { PieLabelRenderProps } from "recharts";

const RADIAN = Math.PI / 180;

/** Outside slice % label with room for dotted leader lines (Recharts draws labelLine to this point). */
export function renderPiePercentLabel(props: PieLabelRenderProps) {
  const { cx = 0, cy = 0, midAngle = 0, outerRadius = 0, percent = 0 } = props;
  if (typeof percent !== "number" || percent < 0.055) {
    return null;
  }
  const radius = Number(outerRadius) + 14;
  const angle = -midAngle * RADIAN;
  const x = Number(cx) + radius * Math.cos(angle);
  const y = Number(cy) + radius * Math.sin(angle);
  const textAnchor = x > Number(cx) ? "start" : "end";
  return (
    <text
      x={x}
      y={y}
      fill="#475569"
      fontSize={8}
      fontWeight={600}
      textAnchor={textAnchor}
      dominantBaseline="central"
    >
      {`${Math.round(percent * 100)}%`}
    </text>
  );
}

export const PIE_LABEL_LINE_PROPS = {
  stroke: "#94a3b8",
  strokeWidth: 1,
  strokeDasharray: "3 3",
} as const;

export function legendNameWithPercent(name: string, value: number, total: number): string {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const short = name.length > 28 ? `${name.slice(0, 26).trim()}…` : name;
  return `${short} (${pct}%)`;
}