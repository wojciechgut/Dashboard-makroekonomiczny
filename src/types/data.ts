export type MeasureType = 'rate_pp' | 'level_pct';

export type DataSourceKind = 'api' | 'file';

export interface NormalizedApiRecord {
  data: string;
  wskaznik: string;
  wartosc: number | null;
  jednostka: string;
}

export interface RawDataRow {
  rowNumber: number;
  date: Date;
  dateIso: string;
  dateLabel: string;
  year: number;
  month: number;
  day: number;
  isAnnualPoint: boolean;
  indicator: string;
  value: number | null;
  unit: string;
}

export interface IndicatorSeries {
  name: string;
  unit: string;
  measureType: MeasureType;
  sourceName: string;
  sourceDetail: string;
  sourceUrl?: string;
  points: RawDataRow[];
  missingCount: number;
  validCount: number;
}

export interface ImportSummary {
  sourceKind: DataSourceKind;
  fileName: string;
  fileType: 'api' | 'csv' | 'xls' | 'xlsx';
  totalRows: number;
  skippedInvalidDateRows: number;
  skippedEmptyIndicatorRows: number;
  years: number[];
  indicators: IndicatorSeries[];
  allRows: RawDataRow[];
  warnings: string[];
}

export type ImportOutcome =
  | {
      ok: true;
      data: ImportSummary;
    }
  | {
      ok: false;
      error: string;
      details?: string;
    };

export interface PeriodFilter {
  selectedYears: number[];
  fromYear: number | null;
  toYear: number | null;
}

export interface YoyObservation {
  indicator: string;
  unit: string;
  measureType: MeasureType;
  periodLabel: string;
  previousPeriodLabel: string;
  year: number;
  currentValue: number | null;
  previousValue: number | null;
  absoluteDelta: number | null;
  relativeDeltaPct: number | null;
  primaryChangeValue: number | null;
  primaryChangeUnit: 'p.p.' | '%';
}

export interface ManualVerification {
  indicator: string;
  periodLabel: string;
  previousPeriodLabel: string;
  formulaText: string;
  substitutionText: string;
  manualResultText: string;
  appResultText: string;
  matches: boolean;
}
