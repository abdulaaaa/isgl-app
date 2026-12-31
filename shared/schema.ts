// Normalized schedule contract. Single owner: used by Firebase functions and the app.
// Pure TS + zod only (no React / React Native).
import { z } from 'zod';

export const SCHEMA_VERSION = 1 as const;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "HH:mm" 24h masjid-local wall time. */
const TimeString = z.string().regex(TIME_RE, 'expected HH:mm (24h)');

/** Wall time, or null when the masjid publishes "N/A". */
export const WallTimeSchema = TimeString.nullable();

export const DateStringSchema = z
  .string()
  .regex(DATE_RE, 'expected YYYY-MM-DD')
  .refine((s) => {
    const [y, m, d] = s.split('-').map(Number) as [number, number, number];
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'not a real calendar date');

export const MonthStringSchema = z.string().regex(MONTH_RE, 'expected YYYY-MM');

const IsoInstant = z.iso.datetime();

export const HijriSchema = z.object({
  day: z.number().int().min(1).max(30),
  month: z.number().int().min(1).max(12),
  monthName: z.string().min(1),
  year: z.number().int(),
});
export type Hijri = z.infer<typeof HijriSchema>;

export const DayScheduleDocSchema = z.object({
  date: DateStringSchema,
  hijri: HijriSchema.nullable(),
  athan: z.object({
    fajr: WallTimeSchema,
    sunrise: WallTimeSchema,
    dhuhr: WallTimeSchema,
    asr: WallTimeSchema,
    maghrib: WallTimeSchema,
    isha: WallTimeSchema,
  }),
  iqamah: z.object({
    fajr: WallTimeSchema,
    dhuhr: WallTimeSchema,
    asr: WallTimeSchema,
    maghrib: WallTimeSchema,
    isha: WallTimeSchema,
  }),
  /** The Dhuhr iqamah is later than usual because of Sunday School. */
  dhuhrForSchool: z.literal(true).optional(),
  /**
   * Current Jumu'ah congregations; applies on Fridays only. `khateeb` comes from ISGL's Khutbah
   * schedule sheet: a name, null when the sheet has none, or absent in docs written before it.
   * `topic` comes from the same sheet and is absent when it gives none.
   */
  jumuah: z.array(
    z.object({
      label: z.string().min(1),
      time: TimeString,
      khateeb: z.string().min(1).max(80).nullable().optional(),
      topic: z.string().min(1).max(120).optional(),
    }),
  ),
});
export type DayScheduleDoc = z.infer<typeof DayScheduleDocSchema>;

/** IANA zone name that the runtime's Intl can actually resolve (resolving times would throw otherwise). */
export const TimeZoneSchema = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Invalid IANA time zone' },
);

export const MonthScheduleDocSchema = z
  .object({
    month: MonthStringSchema,
    timezone: TimeZoneSchema,
    days: z.array(DayScheduleDocSchema),
    hash: z.string().min(1),
    fetchedAt: IsoInstant,
    /** Fetched well ahead, so its Iqamah and Jumu'ah times were left out for now. */
    athanOnly: z.literal(true).optional(),
    schemaVersion: z.literal(SCHEMA_VERSION),
  })
  .superRefine((doc, ctx) => {
    let prev: string | null = null;
    doc.days.forEach((d, i) => {
      if (!d.date.startsWith(`${doc.month}-`)) {
        ctx.addIssue({
          code: 'custom',
          path: ['days', i, 'date'],
          message: `date ${d.date} is outside month ${doc.month}`,
        });
      }
      if (prev !== null && d.date === prev) {
        ctx.addIssue({ code: 'custom', path: ['days', i, 'date'], message: 'duplicate date' });
      } else if (prev !== null && d.date < prev) {
        ctx.addIssue({ code: 'custom', path: ['days', i, 'date'], message: 'days not sorted' });
      }
      prev = d.date;
    });
  });
export type MonthScheduleDoc = z.infer<typeof MonthScheduleDocSchema>;

export const SyncMetaDocSchema = z.object({
  lastSyncedAt: IsoInstant,
  months: z.record(MonthStringSchema, z.object({ hash: z.string().min(1) })),
  schemaVersion: z.literal(SCHEMA_VERSION),
});
export type SyncMetaDoc = z.infer<typeof SyncMetaDocSchema>;
