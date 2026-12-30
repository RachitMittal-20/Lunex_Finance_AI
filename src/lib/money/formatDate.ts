// Turns a calendar day into the text shown on screen. Used wherever the app shows a date.
import { dayOfMonth, type DateString } from './dates'

const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** '2026-04-09' is 9 April. */
export const formatDate = (date: DateString) => `${dayOfMonth(date)} ${months[Number(date.slice(5, 7)) - 1]}`

/** '2026-04-09' is 9 Apr. For tables. */
export const formatShortDate = (date: DateString) =>
  `${dayOfMonth(date)} ${months[Number(date.slice(5, 7)) - 1]?.slice(0, 3)}`
