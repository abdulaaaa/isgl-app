export type Khateebs = { first: string | null; second: string | null };
export type KhateebMap = Map<string, Khateebs>;

const MAX_NAME = 80;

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

function parseDate(cell: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\s.*)?$/.exec(cell.trim());
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const yr = m[3] ?? '';
  const year = yr.length === 2 ? 2000 + Number(yr) : Number(yr);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  if (d.getUTCDay() !== 5) return null;
  return d.toISOString().slice(0, 10);
}

function cleanName(cell: string | undefined): string | null {
  const s = (cell ?? '').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, MAX_NAME) : null;
}

export function parseKhateebCsv(text: string): KhateebMap {
  const rows = parseCsv(text);
  let headerAt = -1;
  let firstCol = -1;
  let secondCol = -1;
  rows.forEach((row, i) => {
    const lower = row.map((c) => c.toLowerCase());
    const f = lower.findIndex((c) => c.includes('first khutbah'));
    const s = lower.findIndex((c) => c.includes('second khutbah'));
    if (f >= 0 && s >= 0) {
      headerAt = i;
      firstCol = f;
      secondCol = s;
    }
  });
  if (headerAt < 0) throw new Error('Khutbah sheet header (First/Second Khutbah) not found');

  const out: KhateebMap = new Map();
  for (const row of rows.slice(headerAt + 1)) {
    const date = parseDate(row[0] ?? '');
    if (!date) continue;
    out.set(date, { first: cleanName(row[firstCol]), second: cleanName(row[secondCol]) });
  }
  return out;
}

export async function fetchKhateebs(url: string, fetchImpl: typeof fetch): Promise<KhateebMap> {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Khutbah sheet fetch failed: HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.toLowerCase().includes('text/csv')) {
    throw new Error(`Khutbah sheet is not CSV (content-type: ${type || 'none'})`);
  }
  return parseKhateebCsv(await res.text());
}
