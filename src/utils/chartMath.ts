import type { IndicatorSeries, PeriodFilter, RawDataRow } from '../types/data';

export interface ChartPoint {
  index: number;
  timestamp: number;
  dateLabel: string;
  dateIso: string;
  value: number | null;
  unit: string;
  x: number;
  y: number | null;
}

export interface ChartTick {
  value: number;
  label: string;
  position: number;
}

export interface XAxisTick {
  timestamp: number;
  label: string;
  position: number;
}

export interface PreparedChartGeometry {
  points: ChartPoint[];
  segments: ChartPoint[][];
  isolatedPoints: ChartPoint[];
  yTicks: ChartTick[];
  xTicks: XAxisTick[];
  yMin: number;
  yMax: number;
  minTimestamp: number;
  maxTimestamp: number;
  plotWidth: number;
  plotHeight: number;
  numericMin: number | null;
  numericMax: number | null;
  validCount: number;
  missingCount: number;
}

export function doesYearMatchFilter(year: number, filter: PeriodFilter): boolean {
  if (filter.fromYear !== null && year < filter.fromYear) {
    return false;
  }
  if (filter.toYear !== null && year > filter.toYear) {
    return false;
  }
  if (filter.selectedYears.length > 0 && !filter.selectedYears.includes(year)) {
    return false;
  }
  return true;
}

export function filterSeriesByPeriod(
  series: IndicatorSeries,
  filter: PeriodFilter
): IndicatorSeries {
  const filteredPoints = series.points.filter((pt) =>
    doesYearMatchFilter(pt.year, filter)
  );
  const missingCount = filteredPoints.filter((pt) => pt.value === null).length;

  return {
    ...series,
    points: filteredPoints,
    missingCount,
    validCount: filteredPoints.length - missingCount,
  };
}

export function filterRowsByPeriod(
  rows: RawDataRow[],
  filter: PeriodFilter
): RawDataRow[] {
  return rows.filter((row) => doesYearMatchFilter(row.year, filter));
}

export function formatPolishNumber(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat('pl-PL', {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

function niceStep(range: number, targetTicks: number): number {
  if (range <= 0 || !Number.isFinite(range)) return 1;
  const roughStep = range / Math.max(1, targetTicks);
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const fraction = roughStep / magnitude;

  let niceFraction = 1;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;

  return niceFraction * magnitude;
}

function computeNiceYAxis(
  values: number[],
  targetTickCount = 5
): { min: number; max: number; ticks: number[] } {
  if (values.length === 0) {
    return { min: 0, max: 10, ticks: [0, 2.5, 5, 7.5, 10] };
  }

  let dataMin = Math.min(...values);
  let dataMax = Math.max(...values);

  if (dataMin === dataMax) {
    const pad = dataMin === 0 ? 1 : Math.abs(dataMin) * 0.1;
    dataMin -= pad;
    dataMax += pad;
  }

  const range = dataMax - dataMin;
  const paddedMin = dataMin - range * 0.06;
  const paddedMax = dataMax + range * 0.06;

  const step = niceStep(paddedMax - paddedMin, targetTickCount);
  const niceMin = Math.floor(paddedMin / step) * step;
  const niceMax = Math.ceil(paddedMax / step) * step;

  const ticks: number[] = [];
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 2);
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    const rounded = Number(v.toFixed(Math.min(10, decimals)));
    ticks.push(rounded);
  }

  return { min: niceMin, max: niceMax, ticks };
}

function formatXAxisDate(timestamp: number, spanDays: number): string {
  const date = new Date(timestamp);
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();

  if (spanDays > 540) {
    return `${m}.${y}`;
  }
  if (spanDays > 90) {
    return `${d}.${m}.${String(y).slice(-2)}`;
  }
  return `${d}.${m}.${y}`;
}

export function prepareChartGeometry(
  points: RawDataRow[],
  plotWidth: number,
  plotHeight: number,
  sharedTimeDomain?: { minTimestamp: number; maxTimestamp: number }
): PreparedChartGeometry {
  const numericValues = points
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const validCount = numericValues.length;
  const missingCount = points.length - validCount;
  const numericMin = validCount > 0 ? Math.min(...numericValues) : null;
  const numericMax = validCount > 0 ? Math.max(...numericValues) : null;

  const { min: yMin, max: yMax, ticks: rawYTicks } = computeNiceYAxis(numericValues, 5);

  const timestamps = points.map((p) => p.date.getTime());
  const minTimestamp =
    sharedTimeDomain?.minTimestamp ?? (timestamps.length > 0 ? Math.min(...timestamps) : 0);
  const maxTimestamp =
    sharedTimeDomain?.maxTimestamp ?? (timestamps.length > 0 ? Math.max(...timestamps) : 1);

  const timeSpan = maxTimestamp - minTimestamp;
  const ySpan = yMax - yMin || 1;

  const chartPoints: ChartPoint[] = points.map((pt, index) => {
    const ts = pt.date.getTime();
    const xRatio = timeSpan > 0 ? (ts - minTimestamp) / timeSpan : 0.5;
    const x = Math.max(0, Math.min(plotWidth, xRatio * plotWidth));

    let y: number | null = null;
    if (pt.value !== null && Number.isFinite(pt.value)) {
      const yRatio = (pt.value - yMin) / ySpan;
      y = plotHeight - yRatio * plotHeight;
    }

    return {
      index,
      timestamp: ts,
      dateLabel: pt.dateLabel,
      dateIso: pt.dateIso,
      value: pt.value,
      unit: pt.unit,
      x,
      y,
    };
  });

  // Split into contiguous non-null segments so empty values remain visible gaps
  const segments: ChartPoint[][] = [];
  let currentSegment: ChartPoint[] = [];

  for (const pt of chartPoints) {
    if (pt.value !== null && pt.y !== null) {
      currentSegment.push(pt);
    } else if (currentSegment.length > 0) {
      segments.push(currentSegment);
      currentSegment = [];
    }
  }
  if (currentSegment.length > 0) {
    segments.push(currentSegment);
  }

  // Isolated non-null points (segment length === 1) must be drawn as dots
  const isolatedPoints: ChartPoint[] = [];
  for (const seg of segments) {
    if (seg.length === 1) {
      isolatedPoints.push(seg[0]);
    }
  }

  const yTicks: ChartTick[] = rawYTicks.map((val) => ({
    value: val,
    label: formatPolishNumber(val, 2),
    position: plotHeight - ((val - yMin) / ySpan) * plotHeight,
  }));

  const xTicks: XAxisTick[] = [];
  const allAnnual = points.length > 0 && points.every((p) => p.isAnnualPoint);

  if (points.length > 0 && plotWidth > 0) {
    if (allAnnual && points.length <= 12) {
      // Exact ticks at each annual observation
      for (const pt of chartPoints) {
        xTicks.push({
          timestamp: pt.timestamp,
          label: pt.dateLabel,
          position: pt.x,
        });
      }
    } else {
      const desiredTicks = Math.max(2, Math.min(7, Math.floor(plotWidth / 120)));
      const spanDays = timeSpan / (1000 * 60 * 60 * 24);

      if (timeSpan <= 0) {
        xTicks.push({
          timestamp: minTimestamp,
          label: formatXAxisDate(minTimestamp, 0),
          position: plotWidth / 2,
        });
      } else {
        for (let i = 0; i < desiredTicks; i++) {
          const ratio = i / (desiredTicks - 1);
          const ts = minTimestamp + ratio * timeSpan;
          xTicks.push({
            timestamp: ts,
            label: formatXAxisDate(ts, spanDays),
            position: ratio * plotWidth,
          });
        }
      }
    }
  }

  return {
    points: chartPoints,
    segments,
    isolatedPoints,
    yTicks,
    xTicks,
    yMin,
    yMax,
    minTimestamp,
    maxTimestamp,
    plotWidth,
    plotHeight,
    numericMin,
    numericMax,
    validCount,
    missingCount,
  };
}
