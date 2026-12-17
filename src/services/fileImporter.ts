import * as XLSX from 'xlsx';
import type { ImportOutcome, IndicatorSeries, RawDataRow } from '../types/data';

const REQUIRED_COLUMNS = ['data', 'wskaznik', 'wartosc', 'jednostka'] as const;
type RequiredColumn = (typeof REQUIRED_COLUMNS)[number];

const POLISH_DIACRITICS_MAP: Record<string, string> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
};

function normalizeHeaderName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => POLISH_DIACRITICS_MAP[ch] ?? ch)
    .replace(/\s+/g, '');
}

function decodeCsvText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  try {
    const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
    return utf8Decoder.decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    const win1250Decoder = new TextDecoder('windows-1250');
    return win1250Decoder.decode(bytes).replace(/^\uFEFF/, '');
  }
}

function detectCsvDelimiter(text: string): ',' | ';' {
  const lines = text.split(/\r?\n/);
  const sampleLine = lines.find((line) => line.trim().length > 0) ?? '';

  let inQuotes = false;
  let commaCount = 0;
  let semicolonCount = 0;

  for (let i = 0; i < sampleLine.length; i++) {
    const ch = sampleLine[i];
    if (ch === '"') {
      if (inQuotes && sampleLine[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ',') commaCount++;
      if (ch === ';') semicolonCount++;
    }
  }

  return semicolonCount >= commaCount && semicolonCount > 0 ? ';' : ',';
}

function parseCsvMatrix(text: string, delimiter: ',' | ';'): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function createSafeLocalDate(year: number, month: number, day: number): Date | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1800 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function parseDateValue(raw: unknown): Date | null {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return createSafeLocalDate(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    if (raw >= 1900 && raw <= 2100 && Number.isInteger(raw)) {
      return createSafeLocalDate(raw, 1, 1);
    }
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return createSafeLocalDate(parsed.y, parsed.m, parsed.d);
    }
    return null;
  }

  const str = String(raw).trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return createSafeLocalDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // DD.MM.YYYY or DD-MM-YYYY or DD/MM/YYYY (with optional time)
  const euMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s.*)?$/);
  if (euMatch) {
    return createSafeLocalDate(
      Number(euMatch[3]),
      Number(euMatch[2]),
      Number(euMatch[1])
    );
  }

  // YYYY-MM or YYYY.MM
  const yearMonthMatch = str.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (yearMonthMatch) {
    return createSafeLocalDate(Number(yearMonthMatch[1]), Number(yearMonthMatch[2]), 1);
  }

  // MM.YYYY or MM-YYYY
  const monthYearMatch = str.match(/^(\d{1,2})[./-](\d{4})$/);
  if (monthYearMatch) {
    return createSafeLocalDate(Number(monthYearMatch[2]), Number(monthYearMatch[1]), 1);
  }

  // YYYY only
  const yearOnlyMatch = str.match(/^(\d{4})$/);
  if (yearOnlyMatch) {
    return createSafeLocalDate(Number(yearOnlyMatch[1]), 1, 1);
  }

  const fallback = new Date(str);
  if (!Number.isNaN(fallback.getTime())) {
    return createSafeLocalDate(
      fallback.getFullYear(),
      fallback.getMonth() + 1,
      fallback.getDate()
    );
  }

  return null;
}

function formatDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDatePolish(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${d}.${m}.${y}`;
}

function parseNumericValue(raw: unknown): { value: number | null; isInvalidText: boolean } {
  if (raw === null || raw === undefined) {
    return { value: null, isInvalidText: false };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { value: null, isInvalidText: true };
    }
    return { value: raw, isInvalidText: false };
  }

  const str = String(raw).trim();
  if (str === '') {
    // Pusta wartość pozostaje brakiem danych
    return { value: null, isInvalidText: false };
  }

  const cleaned = str.replace(/[\s\u00A0]/g, '');
  let normalized = cleaned;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { value: null, isInvalidText: true };
  }

  return { value: num, isInvalidText: false };
}

function readMatrixFromExcel(buffer: ArrayBuffer): unknown[][] {
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    raw: true,
  });

  if (workbook.SheetNames.length === 0) {
    throw new Error('EMPTY_WORKBOOK');
  }

  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) {
    throw new Error('EMPTY_WORKBOOK');
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: true,
    blankrows: false,
  });

  return matrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => cell !== null && String(cell).trim() !== '')
  );
}

export async function importDataFile(file: File): Promise<ImportOutcome> {
  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv');
  const isXls = lowerName.endsWith('.xls');
  const isXlsx = lowerName.endsWith('.xlsx');

  if (!isCsv && !isXls && !isXlsx) {
    return {
      ok: false,
      error: 'Nieobsługiwany format pliku.',
      details: `Wybrany plik „${file.name}” nie ma rozszerzenia .csv, .xls ani .xlsx.`,
    };
  }

  let matrix: unknown[][] = [];

  try {
    const buffer = await file.arrayBuffer();

    if (isCsv) {
      const text = decodeCsvText(buffer);
      if (!text.trim()) {
        return {
          ok: false,
          error: 'Wybrany plik CSV jest pusty.',
          details: 'Plik nie zawiera żadnych wierszy ani nagłówków.',
        };
      }
      const delimiter = detectCsvDelimiter(text);
      matrix = parseCsvMatrix(text, delimiter);
    } else {
      matrix = readMatrixFromExcel(buffer);
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'EMPTY_WORKBOOK') {
      return {
        ok: false,
        error: 'Plik Excel nie zawiera żadnych danych w pierwszym arkuszu.',
      };
    }
    return {
      ok: false,
      error: 'Nie udało się odczytać zawartości pliku.',
      details: 'Sprawdź, czy plik nie jest uszkodzony lub zabezpieczony hasłem.',
    };
  }

  if (matrix.length === 0) {
    return {
      ok: false,
      error: 'Plik nie zawiera żadnych danych.',
      details: 'Pierwszy arkusz lub plik CSV jest pusty.',
    };
  }

  const rawHeaders = matrix[0].map((cell) => String(cell ?? '').trim());
  const normalizedHeaders = matrix[0].map(normalizeHeaderName);

  const columnIndices = new Map<RequiredColumn, number>();
  for (const requiredCol of REQUIRED_COLUMNS) {
    const idx = normalizedHeaders.indexOf(requiredCol);
    if (idx !== -1) {
      columnIndices.set(requiredCol, idx);
    }
  }

  const missingColumns = REQUIRED_COLUMNS.filter((col) => !columnIndices.has(col));
  if (missingColumns.length > 0) {
    const colLabel =
      missingColumns.length === 1
        ? `Brak wymaganej kolumny: ${missingColumns[0]}.`
        : `Brak wymaganych kolumn: ${missingColumns.join(', ')}.`;

    const foundHeadersText = rawHeaders.filter(Boolean).join(', ') || '(brak nagłówków)';
    return {
      ok: false,
      error: colLabel,
      details: `Wymagane nagłówki to: data, wskaznik, wartosc, jednostka. Znalezione nagłówki w pliku: ${foundHeadersText}.`,
    };
  }

  const dataIdx = columnIndices.get('data')!;
  const indicatorIdx = columnIndices.get('wskaznik')!;
  const valueIdx = columnIndices.get('wartosc')!;
  const unitIdx = columnIndices.get('jednostka')!;

  const parsedRows: RawDataRow[] = [];
  let skippedInvalidDateRows = 0;
  let skippedEmptyIndicatorRows = 0;
  let invalidNumericTextCount = 0;

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const rowNumber = i + 1;

    const rawIndicator = row[indicatorIdx];
    const indicator = rawIndicator === null || rawIndicator === undefined ? '' : String(rawIndicator).trim();
    if (!indicator) {
      skippedEmptyIndicatorRows++;
      continue;
    }

    const parsedDate = parseDateValue(row[dataIdx]);
    if (!parsedDate) {
      skippedInvalidDateRows++;
      continue;
    }

    const { value, isInvalidText } = parseNumericValue(row[valueIdx]);
    if (isInvalidText) {
      invalidNumericTextCount++;
    }

    const rawUnit = row[unitIdx];
    const unit = rawUnit === null || rawUnit === undefined ? '' : String(rawUnit).trim();

    parsedRows.push({
      rowNumber,
      date: parsedDate,
      dateIso: formatDateIso(parsedDate),
      dateLabel: formatDatePolish(parsedDate),
      year: parsedDate.getFullYear(),
      month: parsedDate.getMonth() + 1,
      day: parsedDate.getDate(),
      isAnnualPoint: false,
      indicator,
      value,
      unit,
    });
  }

  if (parsedRows.length === 0) {
    return {
      ok: false,
      error: 'Brak poprawnych wierszy z danymi do wyświetlenia.',
      details:
        skippedInvalidDateRows > 0
          ? 'Wszystkie wiersze zawierały nieprawidłową lub pustą datę.'
          : 'Sprawdź, czy pod wierszem nagłówków znajdują się dane.',
    };
  }

  // Chronological sort by date
  parsedRows.sort((a, b) => a.date.getTime() - b.date.getTime());

  // Group into indicator series preserving chronological order
  const seriesMap = new Map<string, RawDataRow[]>();
  const yearSet = new Set<number>();

  for (const row of parsedRows) {
    yearSet.add(row.year);
    const existing = seriesMap.get(row.indicator);
    if (existing) {
      existing.push(row);
    } else {
      seriesMap.set(row.indicator, [row]);
    }
  }

  const indicators: IndicatorSeries[] = [];
  for (const [name, points] of seriesMap.entries()) {
    const firstNonEmptyUnit = points.find((p) => p.unit !== '')?.unit ?? '';
    const missingCount = points.filter((p) => p.value === null).length;
    const validCount = points.length - missingCount;
    const isRate =
      firstNonEmptyUnit.includes('%') ||
      firstNonEmptyUnit.toLowerCase().includes('p.p');
    indicators.push({
      name,
      unit: firstNonEmptyUnit,
      measureType: isRate ? 'rate_pp' : 'level_pct',
      sourceName: 'Plik lokalny',
      sourceDetail: file.name,
      points,
      missingCount,
      validCount,
    });
  }

  const warnings: string[] = [];
  if (skippedInvalidDateRows > 0) {
    warnings.push(`Pominięto wiersze z nierozpoznaną datą: ${skippedInvalidDateRows}.`);
  }
  if (skippedEmptyIndicatorRows > 0) {
    warnings.push(`Pominięto wiersze bez nazwy wskaźnika: ${skippedEmptyIndicatorRows}.`);
  }
  if (invalidNumericTextCount > 0) {
    warnings.push(
      `Niektóre wartości nie były liczbami (${invalidNumericTextCount}) — potraktowano je jako brak danych.`
    );
  }
  if (indicators.length > 2) {
    warnings.push(
      `W pliku znaleziono ${indicators.length} wskaźników. Wyświetlono wykresy dla dwóch pierwszych: „${indicators[0].name}” oraz „${indicators[1].name}”.`
    );
  }

  const years = Array.from(yearSet).sort((a, b) => a - b);

  return {
    ok: true,
    data: {
      sourceKind: 'file',
      fileName: file.name,
      fileType: isCsv ? 'csv' : isXls ? 'xls' : 'xlsx',
      totalRows: parsedRows.length,
      skippedInvalidDateRows,
      skippedEmptyIndicatorRows,
      years,
      indicators,
      allRows: parsedRows,
      warnings,
    },
  };
}
