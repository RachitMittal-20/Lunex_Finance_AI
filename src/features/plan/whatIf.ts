// The what-ifs on Plan: spending another amount, or a late client paying soon. Plan.tsx uses them.
// How long the money lasts always comes from runway() in the engine. This file only decides what to
// ask it. Everything here is pure.
import { addDays, type DateString } from '../../lib/money/dates'
import { runway, type InvoiceReading, type Paise, type Runway } from '../../lib/money/engine'
import type { LunexData, Spending } from '../../lib/store/data'

/** The four sliders, in the order of the mockup. */
export const kinds = ['Food', 'Transport', 'Entertainment', 'Shopping'] as const satisfies (keyof Spending)[]

// The two quick plans from the mockup, in paise. The third one, Now, is the saved spending.
export const careful: Spending = { Food: 4_500_00, Transport: 1_200_00, Entertainment: 1_000_00, Shopping: 1_300_00 }
export const emergency: Spending = { Food: 4_000_00, Transport: 1_000_00, Entertainment: 0, Shopping: 0 }

const nothing: Spending = { Food: 0, Transport: 0, Entertainment: 0, Shopping: 0 }

/** What goes out in a month, without bills. */
export const perMonth = (spending: Spending): Paise => kinds.reduce((total, kind) => total + spending[kind], 0)

export const isSame = (a: Spending, b: Spending) => kinds.every((kind) => a[kind] === b[kind])

/** The day a late client pays when their box is ticked: 8 days from today. */
export const payDay = (today: DateString) => addDays(today, 8)

export interface Choice {
  spending: Spending
  /** Everyone who isn't late pays when they usually do. */
  clientsPay: boolean
  /** Late invoices that get paid on payDay. */
  late: readonly InvoiceReading[]
}

export const lastsWith = (data: LunexData, { spending, clientsPay, late }: Choice): Runway =>
  runway(data, {
    monthlySpending: perMonth(spending),
    clientsPay,
    extra: late.map(({ amount }) => ({ on: payDay(data.today), amount })),
  })

/**
 * The most money there can be on any day: everyone pays and nothing is spent. The chart is this
 * tall, so its scale stays the same while a slider moves.
 */
export const mostMoney = (data: LunexData, chase: readonly InvoiceReading[]): Paise =>
  Math.max(...lastsWith(data, { spending: nothing, clientsPay: true, late: chase }).points)

/** Nothing is in the bank and nothing goes out, so there is no number of days to show. */
export const isEmpty = (data: LunexData, spending: Spending) => !data.cash && !data.bills.length && !perMonth(spending)

// ---- What helps most ----
// Each way to make the money last is tried alone, against the saved spending with nobody late paying.

export interface SpendingChange {
  /** How much more goes out each month. Negative means less. */
  more: Paise
  result: Runway
  /** Spending nothing at all. When even this adds no day, no smaller cut can. */
  atBest: Runway
}

/**
 * What the sliders change. When they are where they started, this shows what the first cheaper quick
 * plan would do. Null when there is nothing cheaper.
 */
export function spendingChange(data: LunexData, spending: Spending, clientsPay: boolean): SpendingChange | null {
  const now = perMonth(data.spending)
  const other =
    perMonth(spending) === now ? [careful, emergency].find((plan) => perMonth(plan) < now) : spending
  if (!other) return null
  const lasts = (tried: Spending) => lastsWith(data, { spending: tried, clientsPay, late: [] })
  return { more: perMonth(other) - now, result: lasts(other), atBest: lasts(nothing) }
}

export interface LatePayment {
  invoices: readonly InvoiceReading[]
  result: Runway
}

/**
 * What the ticked invoices add together. With none ticked, the one late invoice that helps most.
 * Null when nobody is late.
 */
export function latePayment(
  data: LunexData,
  ticked: readonly InvoiceReading[],
  chase: readonly InvoiceReading[],
  clientsPay: boolean,
): LatePayment | null {
  const ways = ticked.length ? [ticked] : chase.map((invoice) => [invoice])
  const days = ({ result }: LatePayment) => result.lasts ?? Infinity
  return ways
    .map((invoices) => ({ invoices, result: lastsWith(data, { spending: data.spending, clientsPay, late: invoices }) }))
    .reduce<LatePayment | null>((best, way) => (best && days(best) >= days(way) ? best : way), null)
}
