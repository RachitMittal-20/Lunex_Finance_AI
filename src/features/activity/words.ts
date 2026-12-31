// The months, filters and sentences on Activity. Activity.tsx shows them.
// Pure: every function gets the saved transactions and returns what to show. Money stays whole paise.
import { addDays, type DateString } from '../../lib/money/dates'
import type { Paise, Summary } from '../../lib/money/engine'
import { formatDate, formatShortDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import type { Transaction } from '../../lib/store/data'

/** A calendar month written as 'YYYY-MM'. */
export type Month = string

export const monthOf = (date: DateString): Month => date.slice(0, 7)

/** The month of `today` and the two before it, oldest first. These are the three month buttons. */
export function recentMonths(today: DateString): Month[] {
  let month = monthOf(today)
  const months = [month]
  while (months.length < 3) {
    // The day before the 1st is in the month before.
    month = monthOf(addDays(`${month}-01`, -1))
    months.unshift(month)
  }
  return months
}

/** The months before the three buttons that have something in them, newest first. */
export function olderMonths(transactions: readonly Transaction[], today: DateString): Month[] {
  const [oldestButton = ''] = recentMonths(today)
  const months = transactions.map(({ on }) => monthOf(on)).filter((month) => month < oldestButton)
  return [...new Set(months)].sort().reverse()
}

// The dates of the 1st, without their "1 ": "March" and "Mar".
export const monthName = (month: Month) => formatDate(`${month}-01`).slice(2)
export const shortMonthName = (month: Month) => formatShortDate(`${month}-01`).slice(2)

/** An older month needs its year: "December 2025", and "Dec 2025" in the list of older months. */
export const monthNameAndYear = (month: Month) => `${monthName(month)} ${month.slice(0, 4)}`
export const shortMonthNameAndYear = (month: Month) => `${shortMonthName(month)} ${month.slice(0, 4)}`

export const inMonth = (transactions: readonly Transaction[], month: Month) =>
  transactions.filter(({ on }) => monthOf(on) === month)

/** What went out, what came in, and what is left of it. `kept` is negative when more went out. */
export function monthTotals(transactions: readonly Transaction[]): Record<'spent' | 'came' | 'kept', Paise> {
  let spent = 0
  let came = 0
  for (const { amount } of transactions) {
    if (amount > 0) came += amount
    else spent -= amount
  }
  return { spent, came, kept: came - spent }
}

export type Kind = 'all' | 'in' | 'out'

export const kinds = [
  ['all', 'All'],
  ['in', 'Money in'],
  ['out', 'Money out'],
] as const

/** The chosen kind of money, with the searched words in the name or category. */
export function matching(transactions: readonly Transaction[], kind: Kind, search: string) {
  const wanted = search.trim().toLowerCase()
  return transactions.filter(
    ({ name, category, amount }) =>
      (kind === 'all' || (kind === 'in') === (amount > 0)) && `${name} ${category}`.toLowerCase().includes(wanted),
  )
}

const toSpend = ({ safe, shortBy }: Summary) =>
  shortBy ? `You are ${formatRupees(shortBy)} short.` : `You have ${formatRupees(safe)} to spend.`

/** The short lines after adding spending and after Undo. Also read out to screen readers. */
export const addedLine = (name: string, summary: Summary) => `${name} added. ${toSpend(summary)}`
export const removedLine = (name: string, summary: Summary) => `${name} removed. ${toSpend(summary)}`
