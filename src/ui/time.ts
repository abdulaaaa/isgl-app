// Wall-clock times as "HH:mm", shown on the 12-hour clock.
const FIRST = 6 * 60;
const LAST = 23 * 60 + 30;
const STEP = 30;

const pad = (n: number) => String(n).padStart(2, '0');

export function timeLabel(time: string): string {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return `${hours % 12 || 12}:${pad(minutes)} ${hours < 12 ? 'AM' : 'PM'}`;
}

const ALL = Array.from({ length: (LAST - FIRST) / STEP + 1 }, (_, i) => {
  const at = FIRST + i * STEP;
  return `${pad(Math.floor(at / 60))}:${pad(at % 60)}`;
});

/** Every half hour from 06:00 to 23:30, or only those later than `after`. */
export const timeOptions = (after?: string): string[] =>
  after ? ALL.filter((time) => time > after) : ALL;
