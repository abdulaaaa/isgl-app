import { makeMonth } from '../../data/testUtils';
import { printSheet } from './printSheet';
import { buildMonthRows } from './table';

const days = Array.from({ length: 31 }, (_, i) => i + 1);
type Doc = ReturnType<typeof makeMonth>;
const sheet = (doc: Doc) =>
  printSheet(
    doc.month,
    buildMonthRows(doc, { todayDate: '2027-01-05', hijriOffset: 0 }),
    '2027-01-05',
  );
const withJumuah = (time: (date: string) => string): Doc => {
  const doc = makeMonth('2027-01', days);
  doc.days = doc.days.map((d) => ({ ...d, jumuah: [{ label: '1st', time: time(d.date) }] }));
  return doc;
};

describe('printSheet', () => {
  it('has a row for every day, with Athan and Iqamah', () => {
    const html = sheet(makeMonth('2027-01', days));
    expect(html).toContain('ISGL prayer times, January 2027');
    expect(html).toContain('Printed January 5, 2027.');
    expect(html.match(/<tr[^>]*><td>/g)).toHaveLength(31);
    expect(html.match(/<th>Iqamah<\/th>/g)).toHaveLength(5);
    expect(html.match(/class="friday"/g)).toHaveLength(5);
  });

  it('leaves the Iqamah columns out until they are published', () => {
    const doc = makeMonth('2027-01', days);
    const none = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };
    doc.days = doc.days.map((d) => ({ ...d, iqamah: none }));
    const html = sheet(doc);
    expect(html).not.toContain('<th>Iqamah</th>');
    expect(html).toContain('aren\u2019t out yet');
  });

  it('gives Jumu\u2019ah once when it is the same every Friday, by date when not', () => {
    expect(sheet(withJumuah(() => '12:45'))).toContain('<p>Jumu\u2019ah: 12:45</p>');
    expect(sheet(withJumuah((d) => (d < '2027-01-08' ? '12:45' : '13:00')))).toContain(
      'Jumu\u2019ah by date: 1: 12:45; 8: 1:00; 15: 1:00',
    );
  });

  it('marks and explains a Dhuhr moved for Sunday School', () => {
    const doc = makeMonth('2027-01', days);
    doc.days = doc.days.map((d) =>
      d.date === '2027-01-17'
        ? { ...d, iqamah: { ...d.iqamah, dhuhr: '14:10' }, dhuhrForSchool: true as const }
        : d,
    );
    const html = sheet(doc);
    expect(html).toContain('2:10*');
    expect(html).toContain('* Dhuhr iqamah due to Sunday School');
  });
});
