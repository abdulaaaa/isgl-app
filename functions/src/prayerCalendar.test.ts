import { normalize } from './normalize';
import { prayerCalendarReply } from './prayerCalendar';
import { MemoryStore } from './scheduleStore.testutil';
import { loadFixture } from '../test/fixtures';

const NOW = new Date('2026-12-10T17:00:00Z');

async function storeWithDecember() {
  const store = new MemoryStore();
  const { timezone, months } = normalize(loadFixture(), NOW.toISOString(), () => {});
  for (const [month, days] of months) {
    store.months.set(month, {
      month,
      timezone,
      days,
      hash: 'fixture',
      fetchedAt: NOW.toISOString(),
      schemaVersion: 1,
    });
  }
  return store;
}

describe('prayerCalendarReply', () => {
  it('serves the stored months as a cacheable calendar', async () => {
    const getMonth = jest.spyOn(MemoryStore.prototype, 'getMonth');
    const r = await prayerCalendarReply({ p: 'fajr' }, await storeWithDecember(), NOW);
    expect(r.status).toBe(200);
    expect(r.contentType).toBe('text/calendar; charset=utf-8');
    expect(r.cacheControl).toBe('public, max-age=1800, s-maxage=3600');
    expect(r.body).toContain('UID:2026-12-15-fajr@isgl-prayer.web.app');
    expect(r.body).not.toContain('-isha@');
    // Last month, this month and next month; nothing else is read.
    expect(getMonth.mock.calls.map((c) => c[0]).sort()).toEqual(['2026-11', '2026-12', '2027-01']);
    getMonth.mockRestore();
  });

  it('leaves out a month that has only its Athan times so far', async () => {
    const store = await storeWithDecember();
    const december = store.months.get('2026-12')!;
    store.months.set('2026-12', { ...december, athanOnly: true });
    expect((await prayerCalendarReply({}, store, NOW)).status).toBe(503);
  });

  it('answers with a short-lived error when nothing is stored, so calendars keep their copy', async () => {
    const onError = jest.fn();
    const r = await prayerCalendarReply({}, new MemoryStore(), NOW, onError);
    expect(r).toMatchObject({ status: 503, cacheControl: 'no-store' });
    expect(onError).toHaveBeenCalledWith('no stored months');
  });
});
