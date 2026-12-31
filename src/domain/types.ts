export type PrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type EventKind =
  'athan' | 'iqamah' | 'sunrise' | 'jumuah' | 'duha' | 'midnight' | 'lastThird';

export interface PrayerEvent {
  id: string;
  kind: EventKind;
  prayer?: PrayerName;
  label: string;
  /** Absolute instant. */
  at: Date;
  /** Masjid-local date, YYYY-MM-DD. */
  localDate: string;
  source: 'masjid' | 'calculated';
}

export interface ResolvedHijri {
  day: number;
  month: number;
  monthName: string;
  year: number;
}

export interface ResolvedDay {
  date: string;
  /** 0 = Sunday .. 6 = Saturday, masjid-local. */
  weekday: number;
  isFriday: boolean;
  hijri: ResolvedHijri | null;
  athan: Record<'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', Date | null>;
  iqamah: Record<PrayerName, Date | null>;
  /** The Dhuhr iqamah is later than usual because of Sunday School. */
  dhuhrForSchool?: true;
  /** Empty unless the date is a Friday. */
  jumuah: { label: string; at: Date; khateeb: string | null; topic?: string }[];
}
