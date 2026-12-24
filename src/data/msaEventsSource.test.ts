import { msaEventsUrl, MSA, parseMsaEvents } from './msaEventsSource';

const raw = (over: Record<string, unknown> = {}) => ({
  id: 12671276,
  name: 'Masjid Open House',
  startsOn: '2026-09-03T22:30:00+00:00',
  endsOn: '2026-09-04T01:30:00+00:00',
  location: 'Islamic Society of Greater Lafayette',
  visibility: 'Public',
  status: 'Approved',
  description: '<p>ignored</p>',
  ...over,
});

describe('msaEventsUrl', () => {
  it('asks BoilerLink for approved MSA events overlapping the local month', () => {
    const url = new URL(msaEventsUrl('2026-10'));
    expect(url.origin + url.pathname).toBe(
      'https://boilerlink.purdue.edu/api/discovery/event/search',
    );
    expect(url.searchParams.get('organizationIds[0]')).toBe(String(MSA.organizationId));
    expect(url.searchParams.get('status')).toBe('Approved');
    // Midnight in Indiana (EDT, UTC-4) at each end of October.
    expect(url.searchParams.get('endsAfter')).toBe('2026-10-01T04:00:00.000Z');
    expect(url.searchParams.get('startsBefore')).toBe('2026-11-01T04:00:00.000Z');
  });
});

describe('parseMsaEvents', () => {
  it('keeps the fields the calendar needs, on local (Indiana) dates', () => {
    const [e] = parseMsaEvents({ value: [raw()] });
    expect(e).toEqual({
      id: '12671276',
      name: 'Masjid Open House',
      start: '2026-09-03T22:30:00.000Z',
      end: '2026-09-04T01:30:00.000Z',
      startDate: '2026-09-03',
      endDate: '2026-09-03', // 9:30 PM local, still the 3rd
      location: 'Islamic Society of Greater Lafayette',
      url: 'https://boilerlink.purdue.edu/event/12671276',
    });
  });

  it('drops events that are not public, and sorts by start', () => {
    const list = parseMsaEvents({
      value: [
        raw({ id: 2, startsOn: '2026-10-09T15:00:00+00:00', endsOn: '2026-10-09T19:00:00+00:00' }),
        raw({ id: 3, visibility: 'Institution' }),
        raw({ id: 1, startsOn: '2026-10-01T14:00:00+00:00', endsOn: '2026-10-01T19:30:00+00:00' }),
      ],
    });
    expect(list.map((e) => e.id)).toEqual(['1', '2']);
  });

  it('drops events whose visibility is missing or null', () => {
    const noField = raw({ id: 5 }) as Record<string, unknown>;
    delete noField.visibility;
    expect(parseMsaEvents({ value: [noField, raw({ id: 6, visibility: null })] })).toEqual([]);
  });

  it('tolerates a missing location and skips malformed rows', () => {
    const list = parseMsaEvents({ value: [raw({ location: null }), { id: 9, name: 'broken' }] });
    expect(list).toHaveLength(1);
    expect(list[0]?.location).toBeNull();
  });

  it('rejects a reply that is not an event list', () => {
    expect(() => parseMsaEvents({ nope: true })).toThrow();
  });
});
