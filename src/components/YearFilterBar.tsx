import React from 'react';
import { Calendar } from 'lucide-react';
import type { PeriodFilter } from '../types/data';

interface YearFilterBarProps {
  availableYears: number[];
  filter: PeriodFilter;
  onChangeFilter: (next: PeriodFilter) => void;
}

export const YearFilterBar: React.FC<YearFilterBarProps> = ({
  availableYears,
  filter,
  onChangeFilter,
}) => {
  if (availableYears.length === 0) return null;

  const isAllSelected =
    filter.selectedYears.length === 0 &&
    filter.fromYear === null &&
    filter.toYear === null;

  const toggleYear = (year: number) => {
    const nextYears = filter.selectedYears.includes(year)
      ? filter.selectedYears.filter((y) => y !== year)
      : [...filter.selectedYears, year].sort((a, b) => a - b);

    if (
      nextYears.length === availableYears.length &&
      filter.fromYear === null &&
      filter.toYear === null
    ) {
      onChangeFilter({ selectedYears: [], fromYear: null, toYear: null });
    } else {
      onChangeFilter({
        selectedYears: nextYears,
        fromYear: null,
        toYear: null,
      });
    }
  };

  const handleFromChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value ? Number(e.target.value) : null;
    onChangeFilter({
      selectedYears: [],
      fromYear: val,
      toYear: filter.toYear,
    });
  };

  const handleToChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value ? Number(e.target.value) : null;
    onChangeFilter({
      selectedYears: [],
      fromYear: filter.fromYear,
      toYear: val,
    });
  };

  const resetFilter = () => {
    onChangeFilter({ selectedYears: [], fromYear: null, toYear: null });
  };

  return (
    <div
      role="group"
      aria-label="Wspólny filtr okresu dla obu wykresów"
      className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-3.5"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0">
        <Calendar className="w-4 h-4 text-slate-500" aria-hidden="true" />
        <span>Filtr okresu</span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Quick year buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={resetFilter}
            aria-pressed={isAllSelected}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              isAllSelected
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Wszystkie lata
          </button>

          {availableYears.map((year) => {
            const active = filter.selectedYears.includes(year);
            return (
              <button
                key={year}
                type="button"
                onClick={() => toggleYear(year)}
                aria-pressed={active}
                className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {year}
              </button>
            );
          })}
        </div>

        {/* Range selects Od - Do */}
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <label htmlFor="period-from" className="whitespace-nowrap">
            Od:
          </label>
          <select
            id="period-from"
            value={filter.fromYear ?? ''}
            onChange={handleFromChange}
            className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            <option value="">początek</option>
            {availableYears.map((y) => (
              <option key={`from-${y}`} value={y}>
                {y}
              </option>
            ))}
          </select>

          <label htmlFor="period-to" className="whitespace-nowrap">
            Do:
          </label>
          <select
            id="period-to"
            value={filter.toYear ?? ''}
            onChange={handleToChange}
            className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
          >
            <option value="">koniec</option>
            {availableYears.map((y) => (
              <option key={`to-${y}`} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
