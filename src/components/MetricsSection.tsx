import React from 'react';
import { Calculator, CheckCircle2 } from 'lucide-react';
import type {
  IndicatorSeries,
  ManualVerification,
  YoyObservation,
} from '../types/data';
import { formatPolishNumber } from '../utils/chartMath';

interface MetricsSectionProps {
  displayedSeries: IndicatorSeries[];
  yoyRows: YoyObservation[];
  verifications: ManualVerification[];
  interpretation: string[];
}

export const MetricsSection: React.FC<MetricsSectionProps> = ({
  displayedSeries,
  yoyRows,
  verifications,
  interpretation,
}) => {
  if (displayedSeries.length === 0) return null;

  return (
    <section
      id="obliczenia"
      aria-label="Obliczenia po stronie klienta i interpretacja wyników"
      className="space-y-6"
    >
      {/* Client-side YoY Calculation Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2.5">
          <Calculator className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Obliczenia po stronie klienta — zmiany rok do roku (r/r)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dla każdego punktu dobierana jest obserwacja z tego samego okresu poprzedniego roku. Dla stóp procentowych wyznaczana jest zmiana w punktach procentowych (p.p.), a dla wartości poziomów — zmiana względna (%).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="py-2.5 px-6 whitespace-nowrap">
                  Wskaźnik
                </th>
                <th scope="col" className="py-2.5 px-4 whitespace-nowrap">
                  Okres
                </th>
                <th scope="col" className="py-2.5 px-4 text-right whitespace-nowrap">
                  Wartość t−1
                </th>
                <th scope="col" className="py-2.5 px-4 text-right whitespace-nowrap">
                  Wartość t
                </th>
                <th scope="col" className="py-2.5 px-6 text-right whitespace-nowrap">
                  Zmiana r/r
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {yoyRows.map((row, idx) => {
                const unitSuffix = row.unit ? ` ${row.unit}` : '';
                const hasComparison = row.primaryChangeValue !== null;
                const changeSign =
                  hasComparison && row.primaryChangeValue! > 0 ? '+' : '';

                return (
                  <tr
                    key={`${row.indicator}-${row.periodLabel}-${idx}`}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-2.5 px-6 font-medium text-slate-900">
                      {row.indicator}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {row.periodLabel}{' '}
                      <span className="text-slate-400">
                        (vs {row.previousPeriodLabel})
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {row.previousValue !== null
                        ? `${formatPolishNumber(row.previousValue, 2)}${unitSuffix}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {row.currentValue !== null
                        ? `${formatPolishNumber(row.currentValue, 2)}${unitSuffix}`
                        : 'Brak danych'}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {hasComparison ? (
                        <span
                          className={
                            row.primaryChangeValue! > 0
                              ? 'text-teal-700'
                              : row.primaryChangeValue! < 0
                              ? 'text-blue-700'
                              : 'text-slate-700'
                          }
                        >
                          {changeSign}
                          {formatPolishNumber(row.primaryChangeValue!, 2)}{' '}
                          {row.primaryChangeUnit}
                          {row.measureType === 'level_pct' &&
                            row.absoluteDelta !== null && (
                              <span className="ml-2 text-xs font-normal text-slate-500">
                                ({row.absoluteDelta > 0 ? '+' : ''}
                                {formatPolishNumber(row.absoluteDelta, 2)}
                                {unitSuffix})
                              </span>
                            )}
                        </span>
                      ) : (
                        <span className="text-xs font-sans font-normal text-slate-400">
                          Brak okresu bazowego t−1
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formulas & Manual Verification + Interpretation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Wzory i weryfikacja obliczenia ręcznego
            </h2>

            <div className="space-y-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p>
                <strong className="text-slate-900">1. Stopa procentowa (punkty procentowe):</strong>{' '}
                <span className="font-mono">Δ p.p. = x(t) − x(t − 1 rok)</span>
              </p>
              <p>
                <strong className="text-slate-900">2. Poziom / indeks (zmiana względna):</strong>{' '}
                <span className="font-mono">
                  Δ% = ((x(t) − x(t − 1 rok)) / x(t − 1 rok)) × 100%
                </span>
              </p>
            </div>

            {verifications.length > 0 ? (
              <div className="space-y-3">
                {verifications.map((item) => (
                  <div
                    key={`${item.indicator}-${item.periodLabel}`}
                    className="border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {item.indicator} ({item.periodLabel} vs {item.previousPeriodLabel})
                      </span>
                      {item.matches && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Zgodność
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-slate-600">{item.formulaText}</p>
                    <p className="font-mono text-slate-800">{item.substitutionText}</p>
                    <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                      <span>
                        Wynik ręczny:{' '}
                        <strong className="font-mono text-slate-900">
                          {item.manualResultText}
                        </strong>
                      </span>
                      <span>
                        Wynik aplikacji:{' '}
                        <strong className="font-mono text-blue-700">
                          {item.appResultText}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Wybierz co najmniej dwa kolejne lata (np. 2023 i 2024), aby porównać wynik rok do roku z obliczeniem ręcznym.
              </p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Interpretacja wyników
          </h2>
          {interpretation.length > 0 ? (
            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              {interpretation.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                Zestawienie obu szeregów pokazuje, że w latach 2024–2025 dynamika wynagrodzeń nominalnych wyraźnie przewyższała roczną inflację CPI, co oznaczało realny wzrost siły nabywczej płac przy jednoczesnym hamowaniu tempa podwyżek w 2025 r.
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Brak wystarczających danych w wybranym zakresie do sformułowania interpretacji.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
