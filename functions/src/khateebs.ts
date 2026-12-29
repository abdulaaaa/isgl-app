/** `topic` is there only when the sheet gives one. It belongs to every Jumu'ah that day. */
export type Khateebs = { first: string | null; second: string | null; topic?: string };
export type KhateebMap = Map<string, Khateebs>;

const MAX_NAME = 80;
const MAX_TOPIC = 120;

/** Minimal RFC 4180 CSV parser: quoted fields, doubled quotes, CRLF. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  // A quote still open at the end means the download was cut off: fail, so stored names are kept.
  if (quoted) throw new Error('Khutbah sheet CSV is malformed (unterminated quoted field)');
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Month, day and year of a date written as 12/25/2026, 2026-12-25 or December 25, 2026. */
function dateParts(cell: string): [string, string, string] | null {
  const slashes = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s.*)?$/.exec(cell);
  if (slashes) return [slashes[1]!, slashes[2]!, slashes[3]!];
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s.*)?$/.exec(cell);
  if (iso) return [iso[2]!, iso[3]!, iso[1]!];
  const words =
    /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:\s.*)?$/i.exec(
      cell,
    );
  const month = words ? MONTHS.indexOf(words[1]!.toLowerCase()) + 1 : 0;
  return words && month > 0 ? [String(month), words[2]!, words[3]!] : null;
}

function parseDate(cell: string): string | null {
  const m = dateParts(cell.trim());
  if (!m) return null;
  const month = Number(m[0]);
  const day = Number(m[1]);
  const yr = m[2];
  const year = yr.length === 2 ? 2000 + Number(yr) : Number(yr);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return d.toISOString().slice(0, 10);
}

function clean(cell: string | undefined, max: number): string | null {
  const s = (cell ?? '').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max).trim() : null;
}

type Columns = { row: number; first: number; second: number; topic: number };

/**
 * Finds the columns by their headings. The sheet's own top heading row says "1st Jumu'ah" and
 * "2nd Jumu'ah" and covers every row, though old rows further down still sit under a leftover
 * "First Khutbah" / "Second Khutbah" row. That older pair counts only when the new one is absent.
 */
function findColumns(rows: string[][]): Columns | null {
  const find = (first: RegExp, second: RegExp) => {
    let found: Columns | null = null;
    rows.forEach((cells, row) => {
      const at = (heading: RegExp) => cells.findIndex((c) => heading.test(c));
      const columns = { row, first: at(first), second: at(second), topic: at(/\btopic\b/i) };
      if (columns.first >= 0 && columns.second >= 0) found = columns;
    });
    return found;
  };
  return (
    find(/\b(1st|first) jum/i, /\b(2nd|second) jum/i) ?? find(/first khutbah/i, /second khutbah/i)
  );
}

const isFriday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 5;

/** `onOtherDay` hears of dated rows that aren't on a Friday, unless they say why, such as "Eid". */
export function parseKhateebCsv(
  text: string,
  onOtherDay: (date: string) => void = () => undefined,
): KhateebMap {
  const rows = parseCsv(text);
  const columns = findColumns(rows);
  if (!columns) throw new Error("Khutbah sheet header (1st/2nd Jumu'ah) not found");

  const out: KhateebMap = new Map();
  for (const row of rows.slice(columns.row + 1)) {
    const date = parseDate(row[0] ?? '');
    if (!date) continue;
    const topic = clean(row[columns.topic], MAX_TOPIC);
    const first = clean(row[columns.first], MAX_NAME);
    const second = clean(row[columns.second], MAX_NAME);
    const blank = !first && !second && !topic;
    if (!isFriday(date)) {
      if (!blank && !/\beid\b/i.test(row.join(' '))) onOtherDay(date);
      continue;
    }
    // An empty copy of a row further down never hides the filled one.
    if (blank && out.has(date)) continue;
    out.set(date, { first, second, ...(topic ? { topic } : {}) });
  }
  return out;
}

export async function fetchKhateebs(
  url: string,
  fetchImpl: typeof fetch,
  onOtherDay?: (date: string) => void,
): Promise<KhateebMap> {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Khutbah sheet fetch failed: HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.toLowerCase().includes('text/csv')) {
    throw new Error(`Khutbah sheet is not CSV (content-type: ${type || 'none'})`);
  }
  return parseKhateebCsv(await res.text(), onOtherDay);
}
