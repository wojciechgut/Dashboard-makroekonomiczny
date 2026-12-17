import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Database,
  FilterX,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { DataTable } from './components/DataTable';
import { LineChart } from './components/LineChart';
import { MetricsSection } from './components/MetricsSection';
import { YearFilterBar } from './components/YearFilterBar';
import {
  fetchPublicApisInBrowser,
  GUS_BDL_ENDPOINT,
  WORLD_BANK_ENDPOINT,
} from './services/apiClient';
import { importDataFile } from './services/fileImporter';
import type { ImportSummary, PeriodFilter } from './types/data';
import {
  filterRowsByPeriod,
  filterSeriesByPeriod,
} from './utils/chartMath';
import {
  buildDynamicInterpretation,
  buildManualVerifications,
  computeSeriesYoyMetrics,
} from './utils/metricsCalculator';

const CHART_COLORS = ['#1D4ED8', '#0F766E'] as const;

const INITIAL_FILTER: PeriodFilter = {
  selectedYears: [],
  fromYear: null,
  toYear: null,
};

type ViewStatus = 'loading' | 'ready' | 'empty_api' | 'error';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<ViewStatus>('loading');
  const [dataset, setDataset] = useState<ImportSummary | null>(null);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>(INITIAL_FILTER);
  const [errorState, setErrorState] = useState<{
    message: string;
    details?: string;
  } | null>(null);

  const loadFromPublicApis = useCallback(async (signal?: AbortSignal) => {
    setStatus('loading');
    setErrorState(null);

    const outcome = await fetchPublicApisInBrowser(signal);
    if (signal?.aborted) return;

    if (!outcome.ok) {
      setDataset(null);
      setPeriodFilter(INITIAL_FILTER);
      setErrorState({
        message: outcome.error,
        details: outcome.details,
      });
      setStatus(outcome.kind === 'empty' ? 'empty_api' : 'error');
      return;
    }

    setDataset(outcome.data);
    setPeriodFilter(INITIAL_FILTER);
    setStatus('ready');
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadFromPublicApis(controller.signal);
    return () => controller.abort();
  }, [loadFromPublicApis]);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatus('loading');
    setErrorState(null);

    const outcome = await importDataFile(file);
    if (!outcome.ok) {
      setDataset(null);
      setPeriodFilter(INITIAL_FILTER);
      setErrorState({
        message: outcome.error,
        details: outcome.details,
      });
      setStatus('error');
      return;
    }

    setDataset(outcome.data);
    setPeriodFilter(INITIAL_FILTER);
    setStatus('ready');
  };

  const scrollToSection = (id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const baseIndicators = useMemo(() => {
    if (!dataset) return [];
    return dataset.indicators.slice(0, 2);
  }, [dataset]);

  const displayedSeries = useMemo(() => {
    return baseIndicators.map((series) =>
      filterSeriesByPeriod(series, periodFilter)
    );
  }, [baseIndicators, periodFilter]);

  const isPeriodFilterEmpty = useMemo(() => {
    if (status !== 'ready' || !dataset) return false;
    return displayedSeries.every((series) => series.points.length === 0);
  }, [status, dataset, displayedSeries]);

  const sharedTimeDomain = useMemo(() => {
    const allTimestamps = displayedSeries.flatMap((series) =>
      series.points.map((pt) => pt.date.getTime())
    );
    if (allTimestamps.length === 0) return undefined;
    return {
      minTimestamp: Math.min(...allTimestamps),
      maxTimestamp: Math.max(...allTimestamps),
    };
  }, [displayedSeries]);

  const yoyRows = useMemo(() => {
    return baseIndicators.flatMap((series) =>
      computeSeriesYoyMetrics(series, periodFilter)
    );
  }, [baseIndicators, periodFilter]);

  const verifications = useMemo(
    () => buildManualVerifications(yoyRows),
    [yoyRows]
  );

  const interpretation = useMemo(
    () => buildDynamicInterpretation(displayedSeries, yoyRows),
    [displayedSeries, yoyRows]
  );

  const filteredTableRows = useMemo(() => {
    if (!dataset) return [];
    return filterRowsByPeriod(dataset.allRows, periodFilter);
  }, [dataset, periodFilter]);

  const dateRangeLabel = useMemo(() => {
    if (!dataset || dataset.allRows.length === 0) return '';
    const first = dataset.allRows[0].dateLabel;
    const last = dataset.allRows[dataset.allRows.length - 1].dateLabel;
    return first === last ? first : `${first} – ${last}`;
  }, [dataset]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xls,.xlsx"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Wybierz plik CSV, XLS lub XLSX"
      />

      {/* Top Navigation Bar (3 zones) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Analiza Wskaźników
          </a>

          <nav
            aria-label="Nawigacja sekcji"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => scrollToSection('wykresy')}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Wykresy
            </button>
            {status === 'ready' && !isPeriodFilterEmpty && (
              <>
                <button
                  type="button"
                  onClick={() => scrollToSection('obliczenia')}
                  className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Obliczenia
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('tabela-danych')}
                  className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Tabela danych
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('zrodla-danych')}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Źródła i opis
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={openFilePicker}
              disabled={status === 'loading'}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Wybierz plik</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 space-y-6">
        {/* 1. LOADING STATE */}
        {status === 'loading' && (
          <section
            id="wykresy"
            aria-live="polite"
            aria-busy="true"
            className="space-y-6"
          >
            <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center text-center">
              <Loader2
                className="w-7 h-7 text-blue-700 animate-spin"
                aria-hidden="true"
              />
              <h1 className="mt-4 text-lg font-semibold text-slate-900">
                Ładowanie danych z publicznych API...
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Przeglądarka pobiera aktualne obserwacje z World Bank API oraz GUS Bank Danych Lokalnych.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="h-5 w-64 bg-slate-200 rounded animate-pulse" />
              <div className="h-[260px] w-full bg-slate-100 rounded-lg animate-pulse" />
            </div>
          </section>
        )}

        {/* 2. API / CONNECTION ERROR STATE */}
        {status === 'error' && errorState && (
          <section
            id="wykresy"
            role="alert"
            className="bg-red-50 border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"
          >
            <div className="flex items-start gap-3.5">
              <AlertCircle
                className="w-5 h-5 text-red-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h1 className="text-base font-semibold text-red-900">
                  {errorState.message}
                </h1>
                {errorState.details && (
                  <p className="text-sm text-red-800 leading-relaxed">
                    {errorState.details}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => void loadFromPublicApis()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Ponów</span>
              </button>
            </div>
          </section>
        )}

        {/* 3. API EMPTY DATA STATE */}
        {status === 'empty_api' && (
          <section
            id="wykresy"
            className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4"
          >
            <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
              <Database className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h1 className="text-lg font-semibold text-slate-900">
                {errorState?.message ?? 'Brak danych z API'}
              </h1>
              <p className="text-sm text-slate-600">
                {errorState?.details ??
                  'Publiczne API odpowiedziało poprawnie, ale nie zawiera obserwacji do wyświetlenia.'}
              </p>
            </div>
            <div className="pt-1 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void loadFromPublicApis()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Ponów</span>
              </button>
            </div>
          </section>
        )}

        {/* 4. POPULATED DASHBOARD */}
        {status === 'ready' && dataset && (
          <div id="wykresy" className="space-y-6">
            {/* Dataset Header Summary */}
            <section
              aria-label="Podsumowanie źródła danych"
              className="bg-white border border-slate-200 rounded-xl px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            >
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  {dataset.fileName}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>
                    Źródło:{' '}
                    {dataset.sourceKind === 'api'
                      ? 'Żądanie w przeglądarce (API)'
                      : `Plik ${dataset.fileType.toUpperCase()}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Obserwacje: {dataset.totalRows}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Okres: {dateRangeLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Wskaźniki: {dataset.indicators.length}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadFromPublicApis()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>
                    {dataset.sourceKind === 'api'
                      ? 'Odśwież dane z API'
                      : 'Wróć do danych z API'}
                  </span>
                </button>
              </div>
            </section>

            {/* Non-fatal warnings */}
            {dataset.warnings.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 text-xs text-amber-900 space-y-1">
                {dataset.warnings.map((warning, idx) => (
                  <p key={idx}>{warning}</p>
                ))}
              </div>
            )}

            {/* Shared Period Filter */}
            <YearFilterBar
              availableYears={dataset.years}
              filter={periodFilter}
              onChangeFilter={setPeriodFilter}
            />

            {/* EMPTY FILTER RANGE STATE */}
            {isPeriodFilterEmpty ? (
              <section
                role="status"
                className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4"
              >
                <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
                  <FilterX className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Pusty zakres — brak obserwacji w wybranym okresie
                  </h2>
                  <p className="text-sm text-slate-600">
                    Wybrany filtr lat nie zawiera żadnych punktów pomiarowych. Przywróć pełny zakres, aby zobaczyć wykresy i obliczenia.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setPeriodFilter(INITIAL_FILTER)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Przywróć pełny okres
                  </button>
                </div>
              </section>
            ) : (
              <>
                {/* Two Line Charts */}
                <div className="space-y-6">
                  {displayedSeries.map((series, index) => (
                    <LineChart
                      key={series.name}
                      series={series}
                      accentColor={CHART_COLORS[index % CHART_COLORS.length]}
                      sharedTimeDomain={sharedTimeDomain}
                    />
                  ))}
                </div>

                {/* Client-side YoY Calculations, Formulas & Interpretation */}
                <MetricsSection
                  displayedSeries={displayedSeries}
                  yoyRows={yoyRows}
                  verifications={verifications}
                  interpretation={interpretation}
                />

                {/* Chronologically Sorted Data Table */}
                <DataTable rows={filteredTableRows} />
              </>
            )}
          </div>
        )}

        {/* Data Sources & Schema Reference */}
        <section
          id="zrodla-danych"
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Źródła danych i transformacja do wspólnego schematu
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Dashboard pobiera dane bezpośrednio w przeglądarce i mapuje odpowiedzi obu API do wspólnych pól{' '}
              <span className="font-mono text-xs text-slate-800">
                data, wskaznik, wartosc, jednostka
              </span>{' '}
              używanych także przy imporcie lokalnych plików CSV, XLS i XLSX.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-4">Źródło</th>
                  <th className="py-2 px-4">Wskaźnik i jednostka</th>
                  <th className="py-2 pl-4">Adres API</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                    World Bank API
                  </td>
                  <td className="py-2.5 px-4 text-xs sm:text-sm">
                    Inflacja CPI (roczna, %) — <span className="font-mono">FP.CPI.TOTL.ZG</span>
                  </td>
                  <td className="py-2.5 pl-4 font-mono text-xs text-slate-500 break-all">
                    {WORLD_BANK_ENDPOINT}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                    GUS Bank Danych Lokalnych (BDL)
                  </td>
                  <td className="py-2.5 px-4 text-xs sm:text-sm">
                    Przeciętne miesięczne wynagrodzenie brutto (zł) — zmienna{' '}
                    <span className="font-mono">64428</span>
                  </td>
                  <td className="py-2.5 pl-4 font-mono text-xs text-slate-500 break-all">
                    {GUS_BDL_ENDPOINT}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
