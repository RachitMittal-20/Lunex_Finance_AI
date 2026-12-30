// Checks how dates are written on screen.
import { expect, it } from 'vitest'
import { formatDate, formatShortDate } from './formatDate'

it.each([
  ['2026-04-09', '9 April', '9 Apr'],
  ['2026-01-31', '31 January', '31 Jan'],
  ['2028-02-29', '29 February', '29 Feb'],
  ['2026-12-01', '1 December', '1 Dec'],
])('writes %s as %s and %s', (date, long, short) => {
  expect(formatDate(date)).toBe(long)
  expect(formatShortDate(date)).toBe(short)
})
