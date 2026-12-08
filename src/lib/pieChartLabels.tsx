import type { ReactElement } from "react";
import type { PieLabelRenderProps } from "recharts";

type PieCustomLabelLineProps = PieLabelRenderProps & {
  points?: { x: number; y: number }[];
};

const RADIAN = Math.PI / 180;

/** Show % on slice when large enough to label without overlapping the chart title area. */
const MIN_PIE_LABEL_PERCENT = 0.025;

/** Outside slice % label with room for dotted leader lines (Recharts draws labelLine to this point). */
export function renderPiePercentLabel(props: PieLabelRenderProps) {
  const { cx = 0, cy = 0, midAngle = 0, outerRadius = 0, percent = 0 } = props;
  if (typeof percent !== "number" || percent < MIN_PIE_LABEL_PERCENT) {
    return null;
  }
  const radius = Number(outerRadius) + 20;
  const angle = -midAngle * RADIAN;
  const x = Number(cx) + radius * Math.cos(angle);
  const y = Number(cy) + radius * Math.sin(angle);
  const textAnchor = x > Number(cx) ? "start" : "end";
  const fontSize = percent < 0.05 ? 10 : 11;
  return (
    <text
      x={x}
      y={y}
      fill="#334155"
      fontSize={fontSize}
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

/** Only draw leader lines when the matching % label is shown (avoids orphan lines). */
export function pieLabelLine(props: PieCustomLabelLineProps): ReactElement<SVGElement> {
  const percent = props.percent;
  if (typeof percent !== "number" || percent < MIN_PIE_LABEL_PERCENT) {
    return <g />;
  }
  const [from, to] = props.points ?? [];
  if (!from || !to) {
    return <g />;
  }
  return (
    <polyline
      points={`${from.x},${from.y} ${to.x},${to.y}`}
      fill="none"
      stroke={PIE_LABEL_LINE_PROPS.stroke}
      strokeWidth={PIE_LABEL_LINE_PROPS.strokeWidth}
      strokeDasharray={PIE_LABEL_LINE_PROPS.strokeDasharray}
    />
  );
}

export function legendNameWithPercent(name: string, value: number, total: number): string {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const short = name.length > 28 ? `${name.slice(0, 26).trim()}…` : name;
  return `${short} (${pct}%)`;
}