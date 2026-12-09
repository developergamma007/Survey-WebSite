import type { ReactElement } from "react";
import type { PieLabelRenderProps } from "recharts";

type PieCustomLabelLineProps = PieLabelRenderProps & {
  points?: { x: number; y: number }[];
};

const RADIAN = Math.PI / 180;

/** Default threshold; use stricter min when many slices (see pieLabelMinPercent). */
const MIN_PIE_LABEL_PERCENT = 0.025;

export function pieLabelMinPercent(sliceCount: number): number {
  if (sliceCount > 10) return 0.08;
  if (sliceCount > 6) return 0.05;
  if (sliceCount > 4) return 0.035;
  return MIN_PIE_LABEL_PERCENT;
}

/** % labels on the right of the donut (pie sits left in the card). */
export function renderPiePercentLabelRight(
  props: PieLabelRenderProps,
  minPercent = MIN_PIE_LABEL_PERCENT,
) {
  const { cx = 0, cy = 0, midAngle = 0, outerRadius = 0, percent = 0 } = props;
  if (typeof percent !== "number" || percent < minPercent) {
    return null;
  }
  const centerX = Number(cx);
  const centerY = Number(cy);
  const or = Number(outerRadius);
  const angle = -Number(midAngle) * RADIAN;
  const labelX = centerX + or + 34;
  const labelY = centerY + or * Math.sin(angle);
  const fontSize = percent < 0.05 ? 11 : 12;
  return (
    <text
      x={labelX}
      y={labelY}
      fill="#334155"
      fontSize={fontSize}
      fontWeight={600}
      textAnchor="start"
      dominantBaseline="central"
    >
      {`${Math.round(percent * 100)}%`}
    </text>
  );
}

/** @deprecated prefer renderPiePercentLabelRight in Insights layout */
export function renderPiePercentLabel(props: PieLabelRenderProps) {
  return renderPiePercentLabelRight(props);
}

export const PIE_LABEL_LINE_PROPS = {
  stroke: "#94a3b8",
  strokeWidth: 1,
  strokeDasharray: "3 3",
} as const;

/** Leader lines from slice edge toward right-side % labels. */
export function pieLabelLineRight(
  props: PieCustomLabelLineProps,
  minPercent = MIN_PIE_LABEL_PERCENT,
): ReactElement<SVGElement> {
  const percent = props.percent;
  if (typeof percent !== "number" || percent < minPercent) {
    return <g />;
  }
  const centerX = Number(props.cx ?? 0);
  const centerY = Number(props.cy ?? 0);
  const or = Number(props.outerRadius ?? 0);
  const angle = -Number(props.midAngle ?? 0) * RADIAN;
  const fromX = centerX + or * Math.cos(angle);
  const fromY = centerY + or * Math.sin(angle);
  const toX = centerX + or + 34;
  const toY = centerY + or * Math.sin(angle);
  return (
    <polyline
      points={`${fromX},${fromY} ${toX},${toY}`}
      fill="none"
      stroke={PIE_LABEL_LINE_PROPS.stroke}
      strokeWidth={PIE_LABEL_LINE_PROPS.strokeWidth}
      strokeDasharray={PIE_LABEL_LINE_PROPS.strokeDasharray}
    />
  );
}

export function pieLabelLine(props: PieCustomLabelLineProps): ReactElement<SVGElement> {
  return pieLabelLineRight(props);
}

export function legendNameWithPercent(
  name: string,
  value: number,
  total: number,
  options?: { truncate?: boolean },
): string {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const label =
    options?.truncate === false
      ? name.trim()
      : name.length > 28
        ? `${name.slice(0, 26).trim()}…`
        : name;
  return `${label} (${pct}%)`;
}