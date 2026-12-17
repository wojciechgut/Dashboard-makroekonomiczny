import React from 'react';
import type { RawDataRow } from '../types/data';
import { formatPolishNumber } from '../utils/chartMath';

interface DataTableProps {
  rows: RawDataRow[];
}

export const DataTable: React.FC<DataTableProps> = ({ rows }) => {
  const displayLimit = 250;
  const visibleRows = rows.slice(0, displayLimit);

  return (
    <section
      id="tabela-danych"
      aria-label="Podgląd wczytanych danych"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Uporządkowane dane źródłowe
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Wiersze posortowane chronologicznie według kolumny data
            {rows.length > displayLimit
              ? ` · Wyświetlono pierwsze ${displayLimit} z ${rows.length} wierszy`
              : ` · Łącznie ${rows.length} wierszy`}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-slate-500">
          Brak wierszy pasujących do wybranego filtra lat.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="py-2.5 px-6 whitespace-nowrap">
                  data
                </th>
                <th scope="col" className="py-2.5 px-4 whitespace-nowrap">
                  wskaznik
                </th>
                <th scope="col" className="py-2.5 px-4 text-right whitespace-nowrap">
                  wartosc
                </th>
                <th scope="col" className="py-2.5 px-6 whitespace-nowrap">
                  jednostka
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleRows.map((row, idx) => (
                <tr
                  key={`${row.rowNumber}-${row.dateIso}-${row.indicator}-${idx}`}
                  className="hover:bg-slate-50 transition-colors"
                >
                  <td className="py-2.5 px-6 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                    {row.dateLabel}
                  </td>
                  <td className="py-2.5 px-4 text-slate-900 font-medium">
                    {row.indicator}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {row.value !== null ? (
                      <span className="text-slate-900">
                        {formatPolishNumber(row.value, 4)}
                      </span>
                    ) : (
                      <span className="text-slate-400 font-sans text-xs">
                        Brak danych
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-6 text-xs text-slate-600 whitespace-nowrap">
                    {row.unit || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
