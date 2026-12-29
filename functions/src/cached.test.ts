import { cached, keepMonths } from './cached';

it('reads once for calls close together, and again when asked or when old', async () => {
  let now = 0;
  const load = jest.fn(async () => now);
  const read = cached(load, 100, () => now);
  expect(await Promise.all([read(), read()])).toEqual([0, 0]);
  expect(load).toHaveBeenCalledTimes(1);
  now = 50;
  expect(await read(true)).toBe(50);
  now = 149;
  expect(await read()).toBe(50);
  now = 150;
  expect(await read()).toBe(150);
  expect(load).toHaveBeenCalledTimes(3);
});

it('does not keep a failure', async () => {
  const load = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue('up');
  const read = cached<string>(load, 100, () => 0);
  await expect(read()).rejects.toThrow('down');
  expect(await read()).toBe('up');
});

it('keeps each month apart', async () => {
  const load = jest.fn(async (month: string) => `${month} times`);
  const get = keepMonths(load);
  expect([await get('2026-12'), await get('2027-01'), await get('2026-12')]).toEqual([
    '2026-12 times',
    '2027-01 times',
    '2026-12 times',
  ]);
  expect(load).toHaveBeenCalledTimes(2);
});
