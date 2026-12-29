import { msaEventsReply } from './msaEvents';

const row = (over: Record<string, unknown> = {}) => ({
  id: '12546828',
  name: 'Meet a Muslim',
  startsOn: '2027-02-03T16:00:00+00:00',
  endsOn: '2027-02-03T21:30:00+00:00',
  location: 'CL50',
  visibility: 'Public',
  description: 'not needed',
  ...over,
});
const NOW = new Date('2027-01-15T12:00:00Z');
const reply = (month: unknown, fetch: Parameters<typeof msaEventsReply>[1]) =>
  msaEventsReply(month, fetch, undefined, NOW);
const ok = (json: unknown) => jest.fn(async () => new Response(JSON.stringify(json)));

describe('msaEventsReply', () => {
  it('returns only public events and only the fields the calendar uses, cacheable', async () => {
    const fetch = ok({ value: [row(), row({ id: '2', visibility: 'Institution' })] });
    const r = await reply('2027-02', fetch);
    const { description: _drop, ...kept } = row();
    expect(r).toEqual({
      status: 200,
      cacheControl: 'public, max-age=60, s-maxage=300',
      body: { value: [kept] },
    });
    const url = new URL((fetch.mock.calls[0] as unknown as [string])[0]);
    expect(url.hostname).toBe('boilerlink.purdue.edu');
    expect(url.searchParams.get('organizationIds[0]')).toBe('24456');
    expect(url.searchParams.get('endsAfter')).toBe('2027-02-01T05:00:00.000Z');
  });

  it.each([undefined, '', '2027-13', '2027-02&take=9', ['2027-02', '2027-03']])(
    'rejects month %p without calling BoilerLink',
    async (month) => {
      const fetch = ok({ value: [] });
      const r = await reply(month, fetch);
      expect(r).toMatchObject({ status: 400, cacheControl: 'no-store' });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it.each(['2028-02', '9999-12', '2020-01'])(
    'lists nothing for %s, without asking',
    async (month) => {
      const fetch = ok({ value: [row()] });
      expect(await reply(month, fetch)).toMatchObject({ status: 200, body: { value: [] } });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['an error status', async () => new Response('no', { status: 503 })],
    ['a changed reply shape', async () => new Response('{"nope":1}')],
    [
      'a network failure',
      async () => {
        throw new Error('offline');
      },
    ],
  ])('answers 502, uncached, on %s', async (_n, fetch) => {
    expect(await reply('2027-02', fetch)).toMatchObject({
      status: 502,
      cacheControl: 'no-store',
    });
  });
});
