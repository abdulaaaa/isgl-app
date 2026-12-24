/**
 * Purdue University's official academic calendar, copied from the Office of the Registrar.
 * Purdue publishes no feed, so these rows are updated by hand: check the source page each
 * term ("Dates are subject to change"). Rows apply to West Lafayette, Indianapolis and
 * Purdue Polytechnic Statewide locations. Copied 2026-12-23 (page last modified 2026-11-24).
 */
export interface AcademicEvent {
  name: string;
  /** First day, YYYY-MM-DD. */
  start: string;
  /** Last day, YYYY-MM-DD; equal to start for a single day. */
  end: string;
}

const day = (date: string, name: string): AcademicEvent => ({ name, start: date, end: date });
const span = (start: string, end: string, name: string): AcademicEvent => ({ name, start, end });

export const PURDUE_CALENDAR = {
  name: 'Purdue academic calendar',
  sourceUrl: 'https://www.purdue.edu/registrar/calendars/academic/',
  note: 'Official dates from the Purdue Registrar. Dates are subject to change.',
  events: [
    // 2026-27 (published Feb. 9, 2026)
    day('2026-08-24', 'Fall term classes begin'),
    day('2026-09-07', 'Labor Day (university closed)'),
    day('2026-09-18', 'Last day to apply to graduate for winter'),
    span('2026-10-12', '2026-10-13', 'Fall break'),
    span('2026-11-25', '2026-11-28', 'Thanksgiving break'),
    day('2026-12-12', 'Fall term classes end'),
    span('2026-12-14', '2026-12-19', 'Fall term final exams'),
    day('2026-12-19', 'Fall term ends'),
    day('2026-12-20', 'Winter commencement'),
    day('2026-12-21', 'Winter term classes begin'),
    span('2026-12-24', '2026-12-25', 'Christmas holiday (university closed)'),
    span('2026-12-28', '2026-12-30', 'Winter recess (university closed)'),
    day('2026-12-31', "President's Designated Holiday (university closed)"),
    day('2027-01-01', "New Year's Day (university closed)"),
    day('2027-01-08', 'Winter term ends'),
    day('2027-01-11', 'Spring term classes begin'),
    day('2027-01-18', 'Martin Luther King Jr. Day (university closed)'),
    day('2027-02-05', 'Last day to apply to graduate for spring'),
    span('2027-03-15', '2027-03-20', 'Spring break'),
    day('2027-05-01', 'Spring term classes end'),
    span('2027-05-03', '2027-05-08', 'Spring term final exams'),
    day('2027-05-08', 'Spring term ends'),
    day('2027-05-10', 'Summer term classes begin'),
    span('2027-05-13', '2027-05-15', 'Spring commencement'),
    day('2027-05-31', 'Memorial Day (university closed)'),
    day('2027-06-11', 'Last day to apply to graduate for summer'),
    day('2027-06-19', 'Juneteenth (classes in session)'),
    day('2027-07-05', 'Independence Day observed (university closed)'),
    day('2027-08-13', 'Summer term ends'),
    // 2027-28 (published March 17, 2025)
    day('2027-08-23', 'Fall term classes begin'),
    day('2027-09-06', 'Labor Day (university closed)'),
    day('2027-09-17', 'Last day to apply to graduate for winter'),
    span('2027-10-11', '2027-10-12', 'Fall break'),
    span('2027-11-24', '2027-11-27', 'Thanksgiving break'),
    day('2027-12-11', 'Fall term classes end'),
    span('2027-12-13', '2027-12-18', 'Fall term final exams'),
    day('2027-12-18', 'Fall term ends'),
    day('2027-12-19', 'Winter commencement'),
    day('2027-12-20', 'Winter term classes begin'),
    span('2027-12-23', '2027-12-24', 'Christmas holiday (university closed)'),
    day('2027-12-30', "President's Designated Holiday (university closed)"),
    day('2027-12-31', "New Year's Day (university closed)"),
    day('2028-01-07', 'Winter term ends'),
    day('2028-01-10', 'Spring term classes begin'),
    day('2028-01-17', 'Martin Luther King Jr. Day (university closed)'),
    day('2028-02-04', 'Last day to apply to graduate for spring'),
    span('2028-03-13', '2028-03-18', 'Spring break'),
    day('2028-04-29', 'Spring term classes end'),
    span('2028-05-01', '2028-05-06', 'Spring term final exams'),
    day('2028-05-06', 'Spring term ends'),
    span('2028-05-13', '2028-05-15', 'Spring commencement'),
    day('2028-05-15', 'Summer term classes begin'),
    day('2028-05-29', 'Memorial Day (university closed)'),
    day('2028-06-09', 'Last day to apply to graduate for summer'),
    day('2028-06-19', 'Juneteenth (classes in session)'),
    day('2028-07-04', 'Independence Day (university closed)'),
    day('2028-08-04', 'Summer term ends'),
  ] as readonly AcademicEvent[],
};

/** Events that touch any day from start to end (inclusive), ordered by start date. */
export function purdueEventsBetween(start: string, end: string): AcademicEvent[] {
  return PURDUE_CALENDAR.events
    .filter((e) => e.start <= end && e.end >= start)
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function purdueEventsOn(date: string): AcademicEvent[] {
  return purdueEventsBetween(date, date);
}
