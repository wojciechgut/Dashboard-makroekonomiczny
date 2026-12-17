import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { IndicatorSeries } from '../types/data';
import {
  formatPolishNumber,
  prepareChartGeometry,
  type ChartPoint,
} from '../utils/chartMath';

interface LineChartProps {
  series: IndicatorSeries;
  accentColor: string;
  sharedTimeDomain?: { minTimestamp: number; maxTimestamp: number };
  xAxisLabel?: string;
}

const CHART_HEIGHT = 310;
const MARGIN = { top: 18, right: 32, bottom: 58, left: 78 };

export const LineChart: React.FC<LineChartProps> = ({
  series,
  accentColor,
  sharedTimeDomain,
  xAxisLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(720);
  const [hoveredPoint, setHoveredPoint] = useState<ChartPoint | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const plotWidth = Math.max(200, containerWidth - MARGIN.left - MARGIN.right);
  const plotHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;

  const geometry = useMemo(
    () =>
      prepareChartGeometry(
        series.points,
        plotWidth,
        plotHeight,
        sharedTimeDomain
      ),
    [series.points, plotWidth, plotHeight, sharedTimeDomain]
  );

  const resolvedXAxisLabel =
    xAxisLabel ??
    (series.points.length > 0 && series.points.every((p) => p.isAnnualPoint)
      ? 'Rok (okres)'
      : 'Data');

  const yAxisTitle = series.unit
    ? `Wartość [${series.unit}]`
    : 'Wartość';

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (geometry.points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left - MARGIN.left;

    if (mouseX < -12 || mouseX > plotWidth + 12) {
      setHoveredPoint(null);
      return;
    }

    let nearest = geometry.points[0];
    let minDistance = Math.abs(nearest.x - mouseX);

    for (let i = 1; i < geometry.points.length; i++) {
      const pt = geometry.points[i];
      const dist = Math.abs(pt.x - mouseX);
      if (dist < minDistance) {
        minDistance = dist;
        nearest = pt;
      }
    }

    setHoveredPoint(nearest);
  };

  const handleMouseLeave = () => {
    setHoveredPoint(null);
  };

  const showAllMarkers = geometry.points.length <= 42;

  const tooltipLeft = hoveredPoint
    ? Math.min(
        Math.max(MARGIN.left + hoveredPoint.x, 96),
        containerWidth - 110
      )
    : 0;

  return (
    <section
      aria-label={`Wykres liniowy dla wskaźnika ${series.name}`}
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            {series.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span>
              Jednostka:{' '}
              <strong className="font-medium text-slate-700">
                {series.unit || 'brak'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Pomiary: {geometry.validCount}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Braki danych: {geometry.missingCount}
            </span>
          </div>
        </div>

        {geometry.numericMin !== null && geometry.numericMax !== null && (
          <div className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
            Min: {formatPolishNumber(geometry.numericMin)}
            {series.unit ? ` ${series.unit}` : ''}
            <span className="mx-2 text-slate-300" aria-hidden="true">
              |
            </span>
            Maks: {formatPolishNumber(geometry.numericMax)}
            {series.unit ? ` ${series.unit}` : ''}
          </div>
        )}
      </div>

      {series.points.length === 0 ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-slate-700">
            Brak obserwacji dla tego wskaźnika w wybranym zakresie okresu.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Zmień ustawienia filtra okresu powyżej, aby wyświetlić punkty na wykresie.
          </p>
        </div>
      ) : (
        <div ref={containerRef} className="relative mt-4 w-full select-none">
          <svg
            width={containerWidth}
            height={CHART_HEIGHT}
            viewBox={`0 0 ${containerWidth} ${CHART_HEIGHT}`}
            className="block overflow-visible"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            role="img"
            aria-label={`Wykres liniowy: ${series.name}, oś X: ${resolvedXAxisLabel}, oś Y: ${yAxisTitle}`}
          >
            <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
              {/* Horizontal gridlines & Y ticks */}
              {geometry.yTicks.map((tick, idx) => (
                <g key={`y-${idx}`} transform={`translate(0, ${tick.position})`}>
                  <line
                    x1={0}
                    x2={plotWidth}
                    y1={0}
                    y2={0}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                    strokeDasharray={idx === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={-10}
                    y={0}
                    dy="0.32em"
                    textAnchor="end"
                    className="fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* Y axis baseline */}
              <line
                x1={0}
                x2={0}
                y1={0}
                y2={plotHeight}
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {/* X axis baseline */}
              <line
                x1={0}
                x2={plotWidth}
                y1={plotHeight}
                y2={plotHeight}
                stroke="#CBD5E1"
                strokeWidth={1}
              />

              {/* X ticks */}
              {geometry.xTicks.map((tick, idx) => (
                <g
                  key={`x-${idx}`}
                  transform={`translate(${tick.position}, ${plotHeight})`}
                >
                  <line y1={0} y2={5} stroke="#CBD5E1" strokeWidth={1} />
                  <text
                    y={18}
                    textAnchor="middle"
                    className="fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* Subtle baseline indicators for missing data points */}
              {geometry.points
                .filter((pt) => pt.value === null)
                .map((pt) => (
                  <g key={`missing-${pt.index}`} transform={`translate(${pt.x}, ${plotHeight})`}>
                    <line
                      y1={-5}
                      y2={0}
                      stroke="#94A3B8"
                      strokeWidth={1.5}
                    />
                  </g>
                ))}

              {/* Line segments broken at null gaps */}
              {geometry.segments.map((segment, segIdx) => {
                if (segment.length < 2) return null;
                const d = segment
                  .map(
                    (pt, idx) =>
                      `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y!.toFixed(2)}`
                  )
                  .join(' ');
                return (
                  <path
                    key={`seg-${segIdx}`}
                    d={d}
                    fill="none"
                    stroke={accentColor}
                    strokeWidth={2.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

              {/* Point markers for isolated values or sparse series */}
              {(showAllMarkers
                ? geometry.points.filter((pt) => pt.y !== null)
                : geometry.isolatedPoints
              ).map((pt) => (
                <circle
                  key={`dot-${pt.index}`}
                  cx={pt.x}
                  cy={pt.y!}
                  r={showAllMarkers ? 3.5 : 4}
                  fill="#FFFFFF"
                  stroke={accentColor}
                  strokeWidth={2}
                />
              ))}

              {/* Hover crosshair */}
              {hoveredPoint && (
                <g>
                  <line
                    x1={hoveredPoint.x}
                    x2={hoveredPoint.x}
                    y1={0}
                    y2={plotHeight}
                    stroke="#64748B"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  {hoveredPoint.y !== null ? (
                    <circle
                      cx={hoveredPoint.x}
                      cy={hoveredPoint.y}
                      r={5}
                      fill={accentColor}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                  ) : (
                    <circle
                      cx={hoveredPoint.x}
                      cy={plotHeight}
                      r={4.5}
                      fill="#FFFFFF"
                      stroke="#64748B"
                      strokeWidth={2}
                    />
                  )}
                </g>
              )}

              {/* Y axis label */}
              <text
                transform={`translate(${-MARGIN.left + 16}, ${plotHeight / 2}) rotate(-90)`}
                textAnchor="middle"
                className="fill-slate-600 text-xs font-medium"
              >
                {yAxisTitle}
              </text>

              {/* X axis label */}
              <text
                x={plotWidth / 2}
                y={plotHeight + 44}
                textAnchor="middle"
                className="fill-slate-600 text-xs font-medium"
              >
                {resolvedXAxisLabel}
              </text>
            </g>
          </svg>

          {/* Interactive Tooltip */}
          {hoveredPoint && (
            <div
              style={{
                left: `${tooltipLeft}px`,
                top: '6px',
                transform: 'translateX(-50%)',
              }}
              className="pointer-events-none absolute z-10 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs text-white shadow-sm"
            >
              <div className="font-mono tabular-nums text-slate-300">
                {hoveredPoint.dateLabel}
              </div>
              <div className="mt-0.5 font-mono tabular-nums font-medium">
                {hoveredPoint.value !== null ? (
                  <>
                    {formatPolishNumber(hoveredPoint.value, 2)}
                    {hoveredPoint.unit || series.unit
                      ? ` ${hoveredPoint.unit || series.unit}`
                      : ''}
                  </>
                ) : (
                  <span className="text-amber-300 font-sans font-normal">
                    Brak danych (pusta wartość)
                  </span>
                )}
              </div>
            </div>
          )}

          {geometry.validCount === 0 && (
            <p className="mt-2 text-xs text-slate-500">
              Wszystkie wiersze w tym zakresie lat mają puste wartości (brak danych).
            </p>
          )}
        </div>
      )}

      {/* Explicit Axis & Source Metadata Footer */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Źródło: <strong className="font-medium text-slate-700">{series.sourceName}</strong>
          <span aria-hidden="true"> · </span>
          {series.sourceDetail}
        </span>
        <span>
          Oś X: {resolvedXAxisLabel} · Oś Y: {yAxisTitle}
        </span>
      </div>
    </section>
  );
};
