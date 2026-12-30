// The Lunex money rules: what is safe to spend, who is late, and how long the money lasts.
// The screens and the assistant get every number from here.
//
// Every function is pure. None of them read the clock, storage or the network, so the same input
// always gives the same answer. Fixtures and tests are next to this file.
//
// Three rules here are stricter than lunex-build-kit/engine/reference.mjs and replace it, because
// it could show too much as safe to spend: bills in short months (billsOn), bills due on payment
// day (billsBetween) and bills that come after the next payment (heldForLater).
import { addDays, dayOfMonth, daysBetween } from './dates'
import type { DateString } from './dates'

// ---- What goes in ----

/** Money in whole paise. ₹1 is 100. */
export type Paise = number

/** A bill that repeats every month. */
export interface Bill {
  id: string
  name: string
  amount: Paise
  /** 1 to 31. In a month without this day, the bill falls on the last day. */
  dayOfMonth: number
}

export interface Client {
  id: string
  name: string
  /** How many days late each past payment was. Early payments are negative. */
  daysLate: readonly number[]
  /** The user's own guess, used only until there is some history. */
  guessDaysLate?: number
}

export interface Invoice {
  id: string
  clientId: string
  amount: Paise
  dueOn: DateString
  paidOn: DateString | null
}

export interface MoneyState {
  today: DateString
  /** Money already in the bank. */
  cash: Paise
  /** Safety money that is never counted as safe to spend. */
  buffer: Paise
  bills: readonly Bill[]
  clients: readonly Client[]
  invoices: readonly Invoice[]
}

// ---- What comes out ----

/**
 * paid: the money has arrived.
 * notDue: the due date is still ahead.
 * wait: due, but this client usually pays about this late.
 * chase: even their usual delay has passed.
 */
export type InvoiceStatus = 'paid' | 'notDue' | 'wait' | 'chase'

export interface InvoiceReading extends Invoice {
  /** How many days late this client usually pays. */
  usual: number
  expectedOn: DateString
  /** Days since the due date, or 0 if it has not passed. */
  daysLate: number
  status: InvoiceStatus
}

/** A bill on the actual date it falls. */
export interface DueBill extends Bill {
  on: DateString
}

export interface Summary {
  /** Left to spend. Never below 0. */
  safe: Paise
  /** How much is missing when cash does not cover the bills, the buffer and `heldForLater`. Otherwise 0. */
  shortBy: Paise
  /** Everything clients have not paid yet. */
  owed: Paise
  /** The day `safe` has to last until. */
  until: DateString
  days: number
  /** `safe` shared over those days, rounded down to a whole rupee. */
  perDay: Paise
  /** Bills up to and including `until`. `due` lists them. */
  billsTotal: Paise
  due: DueBill[]
  /** Money kept back for bills after `until` that the expected payments will not cover in time. */
  heldForLater: Paise
  /** The next payment worth waiting for, or null. */
  next: InvoiceReading | null
  invoices: InvoiceReading[]
  /** The bright part of the moon, 0 to 1: safe money as a share of safe plus owed. */
  moon: number
}

export interface RunwayOptions {
  /** Everyday spending for 30 days, without bills. */
  monthlySpending: Paise
  /** Count client payments on the day each one is expected. */
  clientsPay?: boolean
  /** One-off money coming in, such as a late client paying. */
  extra?: readonly { on: DateString; amount: Paise }[]
  /** How many days to look ahead. */
  horizon?: number
}

export interface Runway {
  /** The number of days from today until the balance first goes below 0, or null if it doesn't. */
  lasts: number | null
  runsOutOn: DateString | null
  /** The balance for the chart: today first, then one for each day. Never below 0 after today. */
  points: Paise[]
}

// ---- The rules ----

const totalOf = (items: readonly { amount: Paise }[]): Paise => items.reduce((total, item) => total + item.amount, 0)

// A payment we can expect on a date. We don't guess when a client who needs chasing will pay.
const isExpected = (invoice: InvoiceReading) => invoice.status === 'wait' || invoice.status === 'notDue'

/**
 * The monthly bills that fall on `day`. In a month without a bill's day, it falls on the last day:
 * one due on the 31st falls on 30 April. summary (through billsBetween) and runway both use this.
 */
function billsOn(bills: readonly Bill[], day: DateString): Bill[] {
  const date = dayOfMonth(day)
  const isLastDay = dayOfMonth(addDays(day, 1)) === 1
  return bills.filter((bill) => bill.dayOfMonth === date || (isLastDay && bill.dayOfMonth > date))
}

/**
 * How many days late a client usually pays: the median (middle) of their past payments.
 * One very late payment barely moves it. With no history, use the user's guess, or 0 without one.
 * A client who usually pays early counts as 0, so we never expect money before its due date.
 */
export function usualDelay(client: Client): number {
  if (!client.daysLate.length) return client.guessDaysLate ?? 0
  const history = [...client.daysLate].sort((a, b) => a - b)
  // The middle payment, or the middle two when there is an even number of them.
  const middle = history.slice(Math.ceil(history.length / 2) - 1, Math.floor(history.length / 2) + 1)
  const median = middle.reduce((total, days) => total + days, 0) / middle.length
  return Math.max(0, Math.round(median))
}

/** Works out when an invoice should be paid and whether to wait or chase. */
export function readInvoice(invoice: Invoice, client: Client, today: DateString): InvoiceReading {
  const usual = usualDelay(client)
  // We expect the money on the due date plus this client's usual delay.
  const expectedOn = addDays(invoice.dueOn, usual)

  let status: InvoiceStatus
  if (invoice.paidOn) status = 'paid'
  else if (today > expectedOn) status = 'chase'
  else if (today >= invoice.dueOn) status = 'wait'
  else status = 'notDue'

  return { ...invoice, usual, expectedOn, daysLate: Math.max(0, daysBetween(invoice.dueOn, today)), status }
}

/**
 * The monthly bills that fall after `from`, up to and including `until`.
 * The last day counts because a client may pay later that day, or not at all.
 */
export function billsBetween(bills: readonly Bill[], from: DateString, until: DateString): DueBill[] {
  const due: DueBill[] = []
  for (let day = addDays(from, 1); day <= until; day = addDays(day, 1)) {
    for (const bill of billsOn(bills, day)) due.push({ ...bill, on: day })
  }
  return due
}

/** Everything the Today and Owed screens need. */
export function summary({ today, cash, buffer, bills, clients, invoices }: MoneyState): Summary {
  const all = invoices.map((invoice) => {
    const client = clients.find((c) => c.id === invoice.clientId)
    if (!client) throw new Error(`Invoice ${invoice.id} has no matching client`)
    return readInvoice(invoice, client, today)
  })
  const open = all.filter((invoice) => invoice.status !== 'paid')

  // The next payment is the earliest one expected. Clients to chase are left out, because their
  // usual day has passed and we can't tell when they will pay. Ties go to the lower id.
  const expected = open.filter(isExpected)
  const [next = null] = [...expected].sort(
    (a, b) => daysBetween(b.expectedOn, a.expectedOn) || a.id.localeCompare(b.id),
  )

  // The money has to last until that payment. One expected today still leaves 1 day, so we never
  // divide by 0. With nothing expected, look 30 days ahead.
  const in30Days = addDays(today, 30)
  let until = in30Days
  if (next) until = next.expectedOn > today ? next.expectedOn : addDays(today, 1)
  const days = daysBetween(today, until)

  const due = billsBetween(bills, today, until)
  const billsTotal = totalOf(due)

  // A small payment must not hide a big bill that comes after it. Walk on from `until` and find how
  // far the balance drops below what is left after the bills so far. Each day's bills go out before
  // that day's payments come in. Extra payments only stop a drop, so they never add to `safe`.
  const afterBills = cash - billsTotal
  let balance = afterBills + totalOf(expected.filter((invoice) => invoice.expectedOn <= until))
  let heldForLater = 0
  for (let day = addDays(until, 1); day <= in30Days; day = addDays(day, 1)) {
    balance -= totalOf(billsOn(bills, day))
    heldForLater = Math.max(heldForLater, afterBills - balance)
    balance += totalOf(expected.filter((invoice) => invoice.expectedOn === day))
  }

  // Left to spend = money in the bank, minus bills up to `until`, minus the safety buffer, minus
  // money held for later bills. Money that is owed is never counted here.
  const left = cash - billsTotal - buffer - heldForLater
  const safe = Math.max(0, left)
  const owed = totalOf(open)

  return {
    safe,
    shortBy: Math.max(0, -left),
    owed,
    until,
    days,
    perDay: Math.floor(safe / (days * 100)) * 100,
    billsTotal,
    due,
    heldForLater,
    next,
    invoices: all,
    moon: safe + owed ? safe / (safe + owed) : 0,
  }
}

/**
 * How long the money lasts. Starts from the cash in the bank and walks forward one day at a time.
 * Everyday spending leaves evenly. Bills and client money land on their own days.
 */
export function runway(
  state: MoneyState,
  { monthlySpending, clientsPay = false, extra = [], horizon = 94 }: RunwayOptions,
): Runway {
  const { today, cash, bills } = state
  const expected = clientsPay ? summary(state).invoices.filter(isExpected) : []

  // A day's spending is a 30th of the month, which is rarely a whole number of paise. Counting the
  // balance in 30ths of a paisa keeps every step a whole number, so nothing is lost on the way.
  const PARTS = 30
  let balance = cash * PARTS
  let lasts: number | null = null
  const points: Paise[] = [cash]

  for (let n = 1; n <= horizon; n++) {
    const day = addDays(today, n)
    const moneyIn = totalOf(expected.filter((i) => i.expectedOn === day)) + totalOf(extra.filter((e) => e.on === day))

    balance += (moneyIn - totalOf(billsOn(bills, day))) * PARTS - monthlySpending
    if (balance < 0 && lasts === null) lasts = n
    // Back to whole paise for the chart.
    points.push(Math.max(0, Math.round(balance / PARTS)))
  }

  return { lasts, runsOutOn: lasts === null ? null : addDays(today, lasts), points }
}
