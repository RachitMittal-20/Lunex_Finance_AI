// Calendar-day maths for the money engine (engine.ts).
// Dates are 'YYYY-MM-DD' text, treated as calendar days in India. Working in UTC keeps every day
// exactly 24 hours long. Nothing here reads the clock: callers pass "today" in.

/** A calendar day written as 'YYYY-MM-DD'. Two of these can be compared with < and >. */
export type DateString = string

const MS_PER_DAY = 86_400_000

// Whole days since 1 January 1970.
const dayNumber = (date: DateString) => Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY

/** The date `days` after `date`. Handles month ends and leap years. */
export const addDays = (date: DateString, days: number): DateString =>
  new Date((dayNumber(date) + days) * MS_PER_DAY).toISOString().slice(0, 10)

/** Days from `from` to `to`. Negative when `to` is earlier. */
export const daysBetween = (from: DateString, to: DateString) => dayNumber(to) - dayNumber(from)

/** The day of the month, 1 to 31. */
export const dayOfMonth = (date: DateString) => Number(date.slice(8))
