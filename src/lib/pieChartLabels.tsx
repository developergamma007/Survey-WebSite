import type { ReactElement } from "react";
import type { PieLabelRenderProps } from "recharts";

type PieCustomLabelLineProps = PieLabelRenderProps & {
  points?: { x: number; y: number }[];
};

const RADIAN = Math.PI / 180;
const LABEL_X_GAP = 34;
const ELBOW_X_INSET = 14;

/** Default threshold; use stricter min when many slices (see pieLabelMinPercent). */
const MIN_PIE_LABEL_PERCENT = 0.025;

export function pieLabelMinPercent(sliceCount: number): number {
  if (sliceCount > 10) return 0.08;
  if (sliceCount > 6) return 0.05;
  if (sliceCount > 4) return 0.035;
  return MIN_PIE_LABEL_PERCENT;
}

/** Adjusted Y per slice index (collision-safe). */
export type PieRightLabelLayout = Map<number, number>;

/** Match Recharts Pie sector mid-angles (startAngle 0, endAngle 360). */
export function sectorMidAnglesDegrees(values: number[], paddingAngleDeg: number): number[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return values.map(() => 0);
  const notZero = values.filter((v) => v > 0).length;
  const totalPadding = notZero * paddingAngleDeg;
  const realTotalAngle = 360 - totalPadding;
  let cursor = 0;
  const mids: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    if (i > 0) cursor += paddingAngleDeg;
    const sweep = (values[i] / sum) * realTotalAngle;
    const end = cursor + sweep;
    mids.push((cursor + end) / 2);
    cursor = end;
  }
  return mids;
}

/** Precompute label Y positions with vertical de-overlap. */
export function buildPieRightLabelLayout(args: {
  values: number[];
  cx: number;
  cy: number;
  outerRadius: number;
  chartHeight: number;
  minPercent: number;
  paddingAngleDeg: number;
}): PieRightLabelLayout {
  const { values, cx, cy, outerRadius, chartHeight, minPercent, paddingAngleDeg } = args;
  const sum = values.reduce((a, b) => a + b, 0);
  const layout: PieRightLabelLayout = new Map();
  if (sum <= 0 || outerRadius <= 0) return layout;

  const mids = sectorMidAnglesDegrees(values, paddingAngleDeg);

  type Row = { index: number; labelY: number };
  const rows: Row[] = [];

  values.forEach((value, index) => {
    const percent = value / sum;
    if (percent < minPercent) return;
    const naturalY = cy + outerRadius * Math.sin(-mids[index] * RADIAN);
    rows.push({ index, labelY: naturalY });
  });

  rows.sort((a, b) => a.labelY - b.labelY);
  const minGap = rows.length > 8 ? 13 : 15;
  for (let i = 1; i < rows.length; i += 1) {
    if (rows[i].labelY - rows[i - 1].labelY < minGap) {
      rows[i].labelY = rows[i - 1].labelY + minGap;
    }
  }

  const padY = 10;
  const maxY = chartHeight - padY;
  const minY = padY;
  if (rows.length > 0) {
    const bottomOverflow = rows[rows.length - 1].labelY - maxY;
    if (bottomOverflow > 0) {
      for (const row of rows) row.labelY -= bottomOverflow;
    }
    const topOverflow = minY - rows[0].labelY;
    if (topOverflow > 0) {
      for (const row of rows) row.labelY += topOverflow;
    }
  }

  for (const row of rows) {
    layout.set(row.index, row.labelY);
  }

  return layout;
}

function elbowLinePoints(
  cx: number,
  cy: number,
  outerRadius: number,
  midAngleDeg: number,
  labelY: number,
): string {
  const angle = -midAngleDeg * RADIAN;
  const fromX = cx + outerRadius * Math.cos(angle);
  const fromY = cy + outerRadius * Math.sin(angle);
  const elbowX = cx + outerRadius + ELBOW_X_INSET;
  const labelX = cx + outerRadius + LABEL_X_GAP;
  return `${fromX},${fromY} ${elbowX},${fromY} ${elbowX},${labelY} ${labelX},${labelY}`;
}

/** % labels on the right of the donut (pie sits left in the card). */
export function renderPiePercentLabelRight(
  props: PieLabelRenderProps,
  minPercent = MIN_PIE_LABEL_PERCENT,
  layout?: PieRightLabelLayout | null,
) {
  const { cx = 0, cy = 0, midAngle = 0, outerRadius = 0, percent = 0, index = 0 } = props;
  if (typeof percent !== "number" || percent < minPercent) {
    return null;
  }

  const labelY = layout?.get(Number(index));
  if (labelY != null) {
    const centerX = Number(cx);
    const or = Number(outerRadius);
    const labelX = centerX + or + LABEL_X_GAP;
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

  const centerX = Number(cx);
  const centerY = Number(cy);
  const or = Number(outerRadius);
  const angle = -Number(midAngle) * RADIAN;
  const labelX = centerX + or + LABEL_X_GAP;
  const fallbackY = centerY + or * Math.sin(angle);
  const fontSize = percent < 0.05 ? 11 : 12;
  return (
    <text
      x={labelX}
      y={fallbackY}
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

/** Leader lines from slice edge toward right-side % labels (elbow / cross). */
export function pieLabelLineRight(
  props: PieCustomLabelLineProps,
  minPercent = MIN_PIE_LABEL_PERCENT,
  layout?: PieRightLabelLayout | null,
): ReactElement<SVGElement> {
  const percent = props.percent;
  if (typeof percent !== "number" || percent < minPercent) {
    return <g />;
  }

  const adjustedY = layout?.get(Number(props.index ?? -1));
  if (adjustedY != null && props.midAngle != null) {
    const centerX = Number(props.cx ?? 0);
    const centerY = Number(props.cy ?? 0);
    const or = Number(props.outerRadius ?? 0);
    return (
      <polyline
        points={elbowLinePoints(centerX, centerY, or, Number(props.midAngle), adjustedY)}
        fill="none"
        stroke={PIE_LABEL_LINE_PROPS.stroke}
        strokeWidth={PIE_LABEL_LINE_PROPS.strokeWidth}
        strokeDasharray={PIE_LABEL_LINE_PROPS.strokeDasharray}
      />
    );
  }

  const centerX = Number(props.cx ?? 0);
  const centerY = Number(props.cy ?? 0);
  const or = Number(props.outerRadius ?? 0);
  const angle = -Number(props.midAngle ?? 0) * RADIAN;
  const fromX = centerX + or * Math.cos(angle);
  const fromY = centerY + or * Math.sin(angle);
  const toX = centerX + or + LABEL_X_GAP;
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