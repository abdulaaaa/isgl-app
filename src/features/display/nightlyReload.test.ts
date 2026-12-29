import { reloadDue } from './nightlyReload.web';

it('reloads once in the night, at the masjid, and never soon after opening', () => {
  const night = Date.parse('2026-12-24T08:30:00Z'); // 3:30 AM in Lafayette
  const hours = (n: number) => n * 3_600_000;
  expect(reloadDue(night - hours(20), night)).toBe(true);
  expect(reloadDue(night - hours(1), night)).toBe(false);
  expect(reloadDue(night - hours(20), night + hours(1))).toBe(false);
  expect(reloadDue(night - hours(20), night + hours(12))).toBe(false);
});
