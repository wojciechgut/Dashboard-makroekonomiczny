import type {
  IndicatorSeries,
  ManualVerification,
  PeriodFilter,
  RawDataRow,
  YoyObservation,
} from '../types/data';
import { doesYearMatchFilter, formatPolishNumber } from './chartMath';

function findSamePeriodPreviousYear(
  points: RawDataRow[],
  target: RawDataRow
): RawDataRow | undefined {
  const prevYear = target.year - 1;

  if (target.isAnnualPoint) {
    return points.find((pt) => pt.year === prevYear);
  }

  // Exact same year-1, month, day
  const exact = points.find(
    (pt) =>
      pt.year === prevYear &&
      pt.month === target.month &&
      pt.day === target.day
  );
  if (exact) return exact;

  // Fallback for leap-year / month-end match within same month of previous year
  return points.find(
    (pt) => pt.year === prevYear && pt.month === target.month
  );
}

export function computeSeriesYoyMetrics(
  series: IndicatorSeries,
  filter: PeriodFilter
): YoyObservation[] {
  const results: YoyObservation[] = [];

  for (const current of series.points) {
    if (!doesYearMatchFilter(current.year, filter)) {
      continue;
    }

    const previous = findSamePeriodPreviousYear(series.points, current);
    const currentVal = current.value;
    const prevVal = previous?.value ?? null;

    let absoluteDelta: number | null = null;
    let relativeDeltaPct: number | null = null;
    let primaryChangeValue: number | null = null;
    const primaryChangeUnit: 'p.p.' | '%' =
      series.measureType === 'rate_pp' ? 'p.p.' : '%';

    if (currentVal !== null && prevVal !== null) {
      absoluteDelta = currentVal - prevVal;
      if (series.measureType === 'rate_pp') {
        primaryChangeValue = absoluteDelta;
      } else if (prevVal !== 0) {
        relativeDeltaPct = ((currentVal - prevVal) / prevVal) * 100;
        primaryChangeValue = relativeDeltaPct;
      }
    }

    results.push({
      indicator: series.name,
      unit: series.unit || current.unit,
      measureType: series.measureType,
      periodLabel: current.dateLabel,
      previousPeriodLabel: previous ? previous.dateLabel : String(current.year - 1),
      year: current.year,
      currentValue: currentVal,
      previousValue: prevVal,
      absoluteDelta,
      relativeDeltaPct,
      primaryChangeValue,
      primaryChangeUnit,
    });
  }

  return results;
}

export function buildManualVerifications(
  yoyRows: YoyObservation[]
): ManualVerification[] {
  const seenIndicators = new Set<string>();
  const verifications: ManualVerification[] = [];

  // Prefer rows that actually have a computed primaryChangeValue
  for (const row of yoyRows) {
    if (seenIndicators.has(row.indicator)) continue;
    if (
      row.currentValue === null ||
      row.previousValue === null ||
      row.primaryChangeValue === null
    ) {
      continue;
    }

    seenIndicators.add(row.indicator);

    if (row.measureType === 'rate_pp') {
      const manualRaw = row.currentValue - row.previousValue;
      const sign = manualRaw > 0 ? '+' : '';
      const appSign = row.primaryChangeValue > 0 ? '+' : '';
      const xCurr = formatPolishNumber(row.currentValue, 4);
      const xPrev = formatPolishNumber(row.previousValue, 4);

      verifications.push({
        indicator: row.indicator,
        periodLabel: row.periodLabel,
        previousPeriodLabel: row.previousPeriodLabel,
        formulaText: 'Δ p.p. = x(t) − x(t − 1 rok)',
        substitutionText: `${xCurr}% − ${xPrev}%`,
        manualResultText: `${sign}${formatPolishNumber(manualRaw, 2)} p.p. (dokładnie: ${sign}${formatPolishNumber(manualRaw, 4)} p.p.)`,
        appResultText: `${appSign}${formatPolishNumber(row.primaryChangeValue, 2)} p.p.`,
        matches: Math.abs(manualRaw - row.primaryChangeValue) < 1e-9,
      });
    } else {
      const diff = row.currentValue - row.previousValue;
      const manualPct = (diff / row.previousValue) * 100;
      const sign = manualPct > 0 ? '+' : '';
      const appSign = row.primaryChangeValue > 0 ? '+' : '';
      const xCurr = formatPolishNumber(row.currentValue, 2);
      const xPrev = formatPolishNumber(row.previousValue, 2);
      const diffStr = formatPolishNumber(diff, 2);

      verifications.push({
        indicator: row.indicator,
        periodLabel: row.periodLabel,
        previousPeriodLabel: row.previousPeriodLabel,
        formulaText: 'Δ% = ((x(t) − x(t − 1 rok)) / x(t − 1 rok)) × 100%',
        substitutionText: `((${xCurr} − ${xPrev}) / ${xPrev}) × 100% = (${diffStr} / ${xPrev}) × 100%`,
        manualResultText: `${sign}${formatPolishNumber(manualPct, 2)}% (dokładnie: ${sign}${formatPolishNumber(manualPct, 4)}%)`,
        appResultText: `${appSign}${formatPolishNumber(row.primaryChangeValue, 2)}%`,
        matches: Math.abs(manualPct - row.primaryChangeValue) < 1e-9,
      });
    }
  }

  return verifications;
}

export function buildDynamicInterpretation(
  displayedSeries: IndicatorSeries[],
  yoyRows: YoyObservation[]
): string[] {
  const paragraphs: string[] = [];

  for (const series of displayedSeries) {
    const validPoints = series.points.filter((p) => p.value !== null);
    if (validPoints.length === 0) continue;

    const first = validPoints[0];
    const last = validPoints[validPoints.length - 1];
    const seriesYoys = yoyRows.filter(
      (y) => y.indicator === series.name && y.primaryChangeValue !== null
    );

    if (series.measureType === 'rate_pp') {
      if (validPoints.length >= 2 && seriesYoys.length > 0) {
        const latestYoy = seriesYoys[seriesYoys.length - 1];
        const overallDelta = last.value! - first.value!;
        const trendWord =
          overallDelta < -0.1
            ? 'spadła'
            : overallDelta > 0.1
            ? 'wzrosła'
            : 'utrzymała się na zbliżonym poziomie';
        const overallSign = overallDelta > 0 ? '+' : '';
        const latestSign = latestYoy.primaryChangeValue! > 0 ? '+' : '';

        paragraphs.push(
          `${series.name}: w analizowanym okresie (${first.dateLabel}–${last.dateLabel}) wartość ${trendWord} z ${formatPolishNumber(first.value!, 2)}% do ${formatPolishNumber(last.value!, 2)}% (łącznie ${overallSign}${formatPolishNumber(overallDelta, 2)} p.p.). Ostatnia zmiana rok do roku (${latestYoy.periodLabel} vs ${latestYoy.previousPeriodLabel}) wyniosła ${latestSign}${formatPolishNumber(latestYoy.primaryChangeValue!, 2)} p.p.`
        );
      } else {
        paragraphs.push(
          `${series.name}: w wybranym okresie wartość wynosi ${formatPolishNumber(last.value!, 2)}% (${last.dateLabel}).`
        );
      }
    } else {
      if (validPoints.length >= 2 && seriesYoys.length > 0) {
        const latestYoy = seriesYoys[seriesYoys.length - 1];
        const firstYoy = seriesYoys[0];
        const totalPct =
          first.value! !== 0
            ? ((last.value! - first.value!) / first.value!) * 100
            : null;
        const unitSuffix = series.unit ? ` ${series.unit}` : '';
        const latestSign = latestYoy.primaryChangeValue! > 0 ? '+' : '';
        const totalText =
          totalPct !== null
            ? ` (wzrost o ${totalPct > 0 ? '+' : ''}${formatPolishNumber(totalPct, 2)}% w całym okresie)`
            : '';
        const paceNote =
          seriesYoys.length >= 2 &&
          latestYoy.primaryChangeValue! < firstYoy.primaryChangeValue!
            ? ` Dynamika wzrostu wyraźnie wyhamowała z ${formatPolishNumber(firstYoy.primaryChangeValue!, 2)}% r/r (${firstYoy.periodLabel}) do ${formatPolishNumber(latestYoy.primaryChangeValue!, 2)}% r/r (${latestYoy.periodLabel}).`
            : ` Ostatnia zmiana rok do roku (${latestYoy.periodLabel} vs ${latestYoy.previousPeriodLabel}) wyniosła ${latestSign}${formatPolishNumber(latestYoy.primaryChangeValue!, 2)}%.`;

        paragraphs.push(
          `${series.name}: poziom wzrósł z ${formatPolishNumber(first.value!, 2)}${unitSuffix} (${first.dateLabel}) do ${formatPolishNumber(last.value!, 2)}${unitSuffix} (${last.dateLabel})${totalText}.${paceNote}`
        );
      } else {
        const unitSuffix = series.unit ? ` ${series.unit}` : '';
        paragraphs.push(
          `${series.name}: w wybranym okresie wartość wynosi ${formatPolishNumber(last.value!, 2)}${unitSuffix} (${last.dateLabel}).`
        );
      }
    }
  }

  return paragraphs;
}
