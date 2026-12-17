import type {
  ImportSummary,
  IndicatorSeries,
  NormalizedApiRecord,
  RawDataRow,
} from '../types/data';

export const WORLD_BANK_ENDPOINT =
  'https://api.worldbank.org/v2/country/POL/indicator/FP.CPI.TOTL.ZG?date=2023:2025&format=json&per_page=50';

export const GUS_BDL_ENDPOINT =
  'https://bdl.stat.gov.pl/api/v1/data/by-variable/64428?unit-level=0&year=2023&year=2024&year=2025&format=json&lang=pl';

interface WorldBankObservation {
  indicator?: { id?: string; value?: string };
  country?: { id?: string; value?: string };
  date?: string;
  value?: number | null;
  unit?: string;
}

interface GusBdlValue {
  year?: string;
  val?: number | null;
  attrId?: number;
}

interface GusBdlResponse {
  variableId?: number;
  measureUnitId?: number;
  results?: Array<{
    id?: string;
    name?: string;
    values?: GusBdlValue[];
  }>;
}

export type ApiFetchOutcome =
  | {
      ok: true;
      data: ImportSummary;
    }
  | {
      ok: false;
      kind: 'error' | 'empty';
      error: string;
      details?: string;
    };

function buildAnnualRow(
  record: NormalizedApiRecord,
  rowNumber: number
): RawDataRow | null {
  const yearNum = Number(record.data.trim());
  if (!Number.isInteger(yearNum) || yearNum < 1800 || yearNum > 2200) {
    return null;
  }

  const date = new Date(yearNum, 0, 1, 12, 0, 0, 0);
  const value =
    record.wartosc !== null && Number.isFinite(record.wartosc)
      ? record.wartosc
      : null;

  return {
    rowNumber,
    date,
    dateIso: `${yearNum}-01-01`,
    dateLabel: String(yearNum),
    year: yearNum,
    month: 1,
    day: 1,
    isAnnualPoint: true,
    indicator: record.wskaznik,
    value,
    unit: record.jednostka,
  };
}

export function transformWorldBankPayload(
  payload: unknown
): NormalizedApiRecord[] {
  if (!Array.isArray(payload) || payload.length < 2 || !Array.isArray(payload[1])) {
    throw new Error('Nieoczekiwana struktura odpowiedzi z World Bank API.');
  }

  const entries = payload[1] as WorldBankObservation[];
  const indicatorName = 'Inflacja CPI (ceny konsumpcyjne, r/r)';

  return entries
    .filter((entry) => entry && typeof entry.date === 'string' && entry.date.trim() !== '')
    .map((entry) => ({
      data: String(entry.date).trim(),
      wskaznik: indicatorName,
      wartosc: typeof entry.value === 'number' && Number.isFinite(entry.value) ? entry.value : null,
      jednostka: '%',
    }));
}

export function transformGusBdlPayload(payload: unknown): NormalizedApiRecord[] {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Nieoczekiwana struktura odpowiedzi z GUS BDL API.');
  }

  const data = payload as GusBdlResponse;
  const results = Array.isArray(data.results) ? data.results : [];
  const polandSeries = results[0];
  const values = polandSeries && Array.isArray(polandSeries.values) ? polandSeries.values : [];

  const indicatorName = 'Przeciętne miesięczne wynagrodzenie brutto (Polska)';
  const unitLabel = data.measureUnitId === 4 || data.measureUnitId === undefined ? 'zł' : 'j.';

  return values
    .filter((entry) => entry && typeof entry.year === 'string' && entry.year.trim() !== '')
    .map((entry) => ({
      data: String(entry.year).trim(),
      wskaznik: indicatorName,
      wartosc: typeof entry.val === 'number' && Number.isFinite(entry.val) ? entry.val : null,
      jednostka: unitLabel,
    }));
}

async function fetchJsonInBrowser(
  url: string,
  sourceLabel: string,
  signal?: AbortSignal
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      `Brak połączenia z ${sourceLabel} (sprawdź sieć lub blokadę CORS w przeglądarce).`
    );
  }

  if (!response.ok) {
    throw new Error(
      `${sourceLabel} zwróciło błąd HTTP ${response.status}.`
    );
  }

  try {
    return await response.json();
  } catch {
    throw new Error(`${sourceLabel} zwróciło niepoprawny format JSON.`);
  }
}

export async function fetchPublicApisInBrowser(
  signal?: AbortSignal
): Promise<ApiFetchOutcome> {
  try {
    const [wbPayload, bdlPayload] = await Promise.all([
      fetchJsonInBrowser(WORLD_BANK_ENDPOINT, 'World Bank API', signal),
      fetchJsonInBrowser(GUS_BDL_ENDPOINT, 'GUS BDL API', signal),
    ]);

    const wbRecords = transformWorldBankPayload(wbPayload);
    const bdlRecords = transformGusBdlPayload(bdlPayload);

    const wbRows = wbRecords
      .map((rec, idx) => buildAnnualRow(rec, idx + 1))
      .filter((r): r is RawDataRow => r !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const bdlRows = bdlRecords
      .map((rec, idx) => buildAnnualRow(rec, idx + 1))
      .filter((r): r is RawDataRow => r !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const allRows = [...wbRows, ...bdlRows].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );

    if (allRows.length === 0) {
      return {
        ok: false,
        kind: 'empty',
        error: 'Brak danych z publicznych API.',
        details:
          'Oba punkty końcowe odpowiedziały poprawnie, ale nie zwróciły żadnych obserwacji dla lat 2023–2025.',
      };
    }

    const indicators: IndicatorSeries[] = [];

    if (wbRows.length > 0) {
      const missingCount = wbRows.filter((r) => r.value === null).length;
      indicators.push({
        name: wbRows[0].indicator,
        unit: '%',
        measureType: 'rate_pp',
        sourceName: 'World Bank API',
        sourceDetail: 'Wskaźnik FP.CPI.TOTL.ZG · Kraj: Polska (POL)',
        sourceUrl: 'https://api.worldbank.org/v2/country/POL/indicator/FP.CPI.TOTL.ZG?date=2023:2025&format=json',
        points: wbRows,
        missingCount,
        validCount: wbRows.length - missingCount,
      });
    }

    if (bdlRows.length > 0) {
      const missingCount = bdlRows.filter((r) => r.value === null).length;
      indicators.push({
        name: bdlRows[0].indicator,
        unit: 'zł',
        measureType: 'level_pct',
        sourceName: 'GUS Bank Danych Lokalnych (BDL)',
        sourceDetail: 'Zmienna 64428 · Jednostka terytorialna: POLSKA (poziom 0)',
        sourceUrl: 'https://bdl.stat.gov.pl/api/v1/data/by-variable/64428?unit-level=0&year=2023&year=2024&year=2025&format=json',
        points: bdlRows,
        missingCount,
        validCount: bdlRows.length - missingCount,
      });
    }

    const years = Array.from(new Set(allRows.map((r) => r.year))).sort(
      (a, b) => a - b
    );

    const warnings: string[] = [];
    if (wbRows.length === 0) {
      warnings.push('World Bank API nie zwróciło obserwacji dla wybranego zakresu.');
    }
    if (bdlRows.length === 0) {
      warnings.push('GUS BDL API nie zwróciło obserwacji dla wybranego zakresu.');
    }

    return {
      ok: true,
      data: {
        sourceKind: 'api',
        fileName: 'Publiczne API: World Bank i GUS BDL',
        fileType: 'api',
        totalRows: allRows.length,
        skippedInvalidDateRows: 0,
        skippedEmptyIndicatorRows: 0,
        years,
        indicators,
        allRows,
        warnings,
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        kind: 'error',
        error: 'Przerwano pobieranie danych.',
      };
    }

    const message =
      err instanceof Error
        ? err.message
        : 'Wystąpił nieoczekiwany błąd podczas komunikacji z API.';

    return {
      ok: false,
      kind: 'error',
      error: 'Nie udało się pobrać danych z publicznego API.',
      details: message,
    };
  }
}
