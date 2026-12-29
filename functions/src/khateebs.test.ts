import { fetchKhateebs, parseKhateebCsv } from './khateebs';

const HDR_OLD = 'Date,Speaker,Topic';
const HDR = 'Date,First Khutbah (1:45 pm),,,,,Second Khutbah (2:30 pm),Topic';
const long = 'A'.repeat(100);

const CSV = [
  HDR_OLD,
  '1/1/2027,Old Name,x',
  '',
  HDR,
  '1/1/2027,  Sam   Example  ,,,,,Lee Sample ,Patience',
  '1/8/27,"Doe, Jan",,,,,,',
  ',,,,,,,',
  '1/9/2027,Saturday Person,,,,,,',
  '5/27/26 Eid,Eid Person,,,,,,',
  '1/15/2027,First One,,,,,Second One,',
  '1/15/2027,Later Row,,,,,,',
  '2/30/2027,Bad Date,,,,,,',
  'TBD,Nobody,,,,,,',
  `1/22/2027,${long},,,,,"Quo""te",`,
].join('\r\n');

describe('parseKhateebCsv', () => {
  const m = parseKhateebCsv(CSV);
  it('keeps Fridays only, using the last header block columns', () => {
    expect([...m.keys()]).toEqual(['2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22']);
    expect(m.get('2027-01-01')).toEqual({
      first: 'Sam Example',
      second: 'Lee Sample',
      topic: 'Patience',
    });
  });
  it('handles quoted commas, two-digit years, empty -> null', () => {
    expect(m.get('2027-01-08')).toEqual({ first: 'Doe, Jan', second: null });
  });
  it('skips non-Fridays and a Eid row on a non-Friday', () => {
    expect(m.has('2027-01-09')).toBe(false);
    expect(m.has('2026-05-27')).toBe(false);
  });
  it('accepts a Friday with trailing text after the date', () => {
    const r = parseKhateebCsv(`${HDR}\n5/29/26 Eid,Eid Person,,,,,,`);
    expect(r.get('2026-05-29')).toEqual({ first: 'Eid Person', second: null });
  });
  it.each([
    '2027-01-01',
    'January 1, 2027',
    'Fri, Jan 1st 2027',
    'Friday, January 1, 2027',
    '1-1-2027',
    '1/1/27',
  ])('reads a date written as %s', (date) => {
    const r = parseKhateebCsv(`Date,1st Jumuah,2nd Jumuah\n"${date}",A,B`);
    expect(r.get('2027-01-01')).toEqual({ first: 'A', second: 'B' });
  });
  it('an empty copy of a row never hides the filled one', () => {
    const r = parseKhateebCsv(`Date,1st Jumuah,2nd Jumuah\n1/1/2027,A,B\n1/1/2027,,`);
    expect(r.get('2027-01-01')).toEqual({ first: 'A', second: 'B' });
  });
  it('reports filled rows that fall on another day, but not Eid', () => {
    const other = jest.fn();
    parseKhateebCsv(
      'Date,1st Jumuah,2nd Jumuah\n1/9/2027,A,\n1/10/2027,,\n5/27/26 Eid,B,\n1/8/2027,C,',
      other,
    );
    expect(other.mock.calls).toEqual([['2027-01-09']]);
  });
  it('later duplicate wins', () => {
    expect(m.get('2027-01-15')).toEqual({ first: 'Later Row', second: null });
  });
  it('cuts names to 80 chars and unescapes quotes', () => {
    expect(m.get('2027-01-22')).toEqual({ first: 'A'.repeat(80), second: 'Quo"te' });
  });
  it('throws without both headers', () => {
    expect(() => parseKhateebCsv('Date,Name\n1/1/2027,x')).toThrow();
    expect(() => parseKhateebCsv('Date,First Khutbah\n1/1/2027,x')).toThrow();
    expect(() => parseKhateebCsv('Date,Second Khutbah\n1/1/2027,x')).toThrow();
  });
});

describe("the sheet's 1st / 2nd Jumu'ah layout", () => {
  // A leftover older heading row further down puts "Second Khutbah" in another column.
  const m = parseKhateebCsv(
    [
      "Date,Khutbah Topic ,1st Jumu'ah ,2nd Jumu'ah,,,,Second Khutbah (2:30 pm),Title ~~",
      '1/15/2021,,Old One,,,,,Old Two,x',
      'Date,,First Khutbah (1:45 pm),,,,,Second Khutbah (2:30 pm),Topic ',
      '1/1/2027,  Example   topic ,Sam Example,Lee Sample ',
      '1/8/2027,,Sam Example,Sam Example',
      '1/15/2027,,Sam Example',
      `1/22/2027,${'T'.repeat(200)},Sam Example,Sam Example`,
    ].join('\n'),
  );
  it('reads the second khateeb and the topic from their own columns', () => {
    expect(m.get('2027-01-01')).toEqual({
      first: 'Sam Example',
      second: 'Lee Sample',
      topic: 'Example topic',
    });
  });
  it('has no topic when the sheet gives none, and never guesses a second khateeb', () => {
    expect(m.get('2027-01-08')).toStrictEqual({ first: 'Sam Example', second: 'Sam Example' });
    expect(m.get('2027-01-15')).toStrictEqual({ first: 'Sam Example', second: null });
  });
  it('cuts a very long topic', () => {
    expect(m.get('2027-01-22')!.topic).toHaveLength(120);
  });
  it('accepts a curly apostrophe', () => {
    const r = parseKhateebCsv('Date,1st Jumu\u2019ah,2nd Jumu\u2019ah\n1/1/2027,A,B');
    expect(r.get('2027-01-01')).toEqual({ first: 'A', second: 'B' });
  });
});

describe('malformed CSV', () => {
  it('rejects a quoted field that never closes (a truncated download)', () => {
    const header = 'Date,First Khutbah,,,,,Second Khutbah\n';
    expect(() => parseKhateebCsv(`${header}12/25/2026,"Ali Exam`)).toThrow(/unterminated/i);
  });
});

describe('fetchKhateebs', () => {
  const resp = (status: number, type: string, body: string) =>
    (async () =>
      new Response(body, { status, headers: { 'content-type': type } })) as unknown as typeof fetch;
  it('parses a csv response', async () => {
    const m = await fetchKhateebs('u', resp(200, 'text/csv; charset=utf-8', CSV));
    expect(m.size).toBe(4);
  });
  it('throws on non-200', async () => {
    await expect(fetchKhateebs('u', resp(500, 'text/csv', CSV))).rejects.toThrow();
  });
  it('throws on html', async () => {
    await expect(fetchKhateebs('u', resp(200, 'text/html', '<html>'))).rejects.toThrow();
  });
});
