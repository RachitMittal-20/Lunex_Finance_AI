// Checks the money rules in engine.ts.
// The first two groups compare them with fixtures/expected.json, the source of truth for every
// number. The rest cover cases the sample data does not reach.
import { describe, expect, it } from 'vitest'
import { billsBetween, readInvoice, runway, summary, usualDelay } from './engine'
import type { Bill, Client, Invoice, MoneyState, RunwayOptions } from './engine'
import expected from './fixtures/expected.json'
import sample from './fixtures/sample-data.json'

const start: MoneyState = sample

// ---- Helpers ----

// Marking an invoice paid also moves its amount into the bank.
function pay(state: MoneyState, ...ids: string[]): MoneyState {
  const paid = state.invoices.filter((invoice) => ids.includes(invoice.id))
  return {
    ...state,
    cash: state.cash + paid.reduce((total, invoice) => total + invoice.amount, 0),
    invoices: state.invoices.map((invoice) => (ids.includes(invoice.id) ? { ...invoice, paidOn: state.today } : invoice)),
  }
}

// Cuts a summary down to the fields stored in expected.json.
function brief(state: MoneyState) {
  const { safe, shortBy, owed, until, days, perDay, billsTotal, next, moon, invoices } = summary(state)
  return {
    safe,
    shortBy,
    owed,
    until,
    days,
    perDay,
    billsTotal,
    next: next?.id ?? null,
    moon: Number(moon.toFixed(4)),
    statuses: Object.fromEntries(invoices.map((i) => [i.id, [i.status, i.expectedOn, i.daysLate]])),
  }
}

const client = (daysLate: number[], guessDaysLate?: number): Client => ({
  id: 'c1',
  name: 'Test client',
  daysLate,
  ...(guessDaysLate === undefined ? {} : { guessDaysLate }),
})

const invoice = (dueOn: string, changes: Partial<Invoice> = {}): Invoice => ({
  id: 'i1',
  clientId: 'c1',
  amount: 500_000,
  dueOn,
  paidOn: null,
  ...changes,
})

const bill = (dayOfMonth: number, amount = 100_000): Bill => ({ id: `bill-${dayOfMonth}`, name: 'Test bill', amount, dayOfMonth })

// A small state with nothing in it. Each test adds only what it needs.
const state = (changes: Partial<MoneyState>): MoneyState => ({
  today: '2026-03-10',
  cash: 0,
  buffer: 0,
  bills: [],
  clients: [],
  invoices: [],
  ...changes,
})

// ---- Every case in expected.json ----

const summaryCases: Record<keyof typeof expected.summary, MoneyState> = {
  start,
  northlinePaid: pay(start, 'inv-1'),
  kavyaPaid: pay(start, 'inv-2'),
  everyonePaid: pay(start, 'inv-1', 'inv-2', 'inv-3', 'inv-4'),
  spent12000: { ...start, cash: start.cash - 1_200_000 },
  lowCash: { ...start, cash: 2_000_000 },
}

const usualSpending = Object.values(sample.spending).reduce((total, amount) => total + amount, 0)

const runwayCases: Record<keyof typeof expected.runway, RunwayOptions> = {
  nobodyPays: { monthlySpending: usualSpending },
  clientsPayAsUsual: { monthlySpending: usualSpending, clientsPay: true },
  careful: { monthlySpending: 800_000 },
  emergency: { monthlySpending: 500_000 },
  onlyNorthlinePays: { monthlySpending: usualSpending, extra: [{ on: '2026-04-05', amount: 1_800_000 }] },
}

describe('expected.json', () => {
  it('has a test for every case in the file', () => {
    expect(Object.keys(summaryCases).sort()).toEqual(Object.keys(expected.summary).sort())
    expect(Object.keys(runwayCases).sort()).toEqual(Object.keys(expected.runway).sort())
  })

  it.each(Object.keys(summaryCases) as (keyof typeof summaryCases)[])('summary: %s', (name) => {
    expect(brief(summaryCases[name])).toStrictEqual(expected.summary[name])
  })

  it.each(Object.keys(runwayCases) as (keyof typeof runwayCases)[])('runway: %s', (name) => {
    const { lasts, runsOutOn } = runway(start, runwayCases[name])
    expect({ lasts, runsOutOn }).toStrictEqual(expected.runway[name])
  })
})

// ---- How late a client usually pays ----

describe('usualDelay', () => {
  it("uses the user's guess when there is no payment history", () => {
    expect(usualDelay(client([], 7))).toBe(7)
  })

  it('uses 0 when there is no history and no guess', () => {
    expect(usualDelay(client([]))).toBe(0)
  })

  it('ignores the guess once there is history', () => {
    expect(usualDelay(client([3], 20))).toBe(3)
  })

  it('takes the middle payment, so one very late payment changes little', () => {
    expect(usualDelay(client([90, 2, 4]))).toBe(4)
  })

  it('takes the halfway point of the middle two, rounded up at a half', () => {
    expect(usualDelay(client([5, 2]))).toBe(4)
  })

  it('counts an early payer as 0 days late, never negative', () => {
    expect(usualDelay(client([-5, -3, -1]))).toBe(0)
    expect(usualDelay(client([-5, -2]))).toBe(0)
  })

  it('finds the middle payment before raising it to 0', () => {
    // The middle of -10 and 4 is -3, which becomes 0. Raising -10 to 0 first would give 2.
    expect(usualDelay(client([-10, 4]))).toBe(0)
  })

  it('leaves the history in its original order', () => {
    const history = [9, 1, 5]
    usualDelay(client(history))
    expect(history).toEqual([9, 1, 5])
  })
})

// ---- Where an invoice stands today ----

describe('readInvoice', () => {
  const usuallyFiveLate = client([5])

  it.each([
    ['the day before it is due', '2026-03-09', 'notDue', 0],
    ['the day it is due', '2026-03-10', 'wait', 0],
    ['the day the money is expected', '2026-03-15', 'wait', 5],
    ['the day after that', '2026-03-16', 'chase', 6],
  ])('%s', (_when, today, status, daysLate) => {
    expect(readInvoice(invoice('2026-03-10'), usuallyFiveLate, today)).toMatchObject({
      status,
      daysLate,
      usual: 5,
      expectedOn: '2026-03-15',
    })
  })

  it('is paid once it has a payment date, however late it was', () => {
    expect(readInvoice(invoice('2026-01-01', { paidOn: '2026-03-01' }), usuallyFiveLate, '2026-03-10').status).toBe('paid')
  })

  it('expects an early payer on the due date, not before it', () => {
    expect(readInvoice(invoice('2026-03-20'), client([-4]), '2026-03-10').expectedOn).toBe('2026-03-20')
  })
})

// ---- Left to spend ----

describe('summary', () => {
  it('leaves 1 day when the next payment is expected today', () => {
    const result = summary(
      state({ cash: 1_000_000, bills: [bill(10), bill(11)], clients: [client([])], invoices: [invoice('2026-03-10')] }),
    )
    expect(result.next?.id).toBe('i1')
    // Tomorrow's bill counts, because the client may still pay after it or not at all.
    expect(result).toMatchObject({ until: '2026-03-11', days: 1, billsTotal: 100_000, safe: 900_000, perDay: 900_000 })
  })

  it('looks 30 days ahead when there are no invoices', () => {
    expect(summary(state({ cash: 3_000_000, buffer: 300_000, bills: [bill(1)] }))).toMatchObject({
      next: null,
      until: '2026-04-09',
      days: 30,
      owed: 0,
      billsTotal: 100_000,
      safe: 2_600_000,
      moon: 1,
    })
  })

  it('is all zeros with no money, bills or invoices', () => {
    expect(summary(state({}))).toMatchObject({ safe: 0, shortBy: 0, owed: 0, perDay: 0, moon: 0 })
  })

  it('has 0 safe and says how much is missing when cash does not cover the bills', () => {
    expect(summary(state({ cash: 250_000, buffer: 100_000, bills: [bill(15, 400_000)] }))).toMatchObject({
      safe: 0,
      shortBy: 250_000,
      perDay: 0,
    })
  })

  it('does not wait for a client who needs chasing, but still counts what they owe', () => {
    const result = summary(state({ clients: [client([])], invoices: [invoice('2026-03-01')] }))
    expect(result).toMatchObject({ next: null, days: 30, owed: 500_000, safe: 0 })
  })

  it('picks the lower id when two payments are expected on the same day', () => {
    const invoices = [invoice('2026-03-20', { id: 'b' }), invoice('2026-03-20', { id: 'a' })]
    expect(summary(state({ clients: [client([])], invoices })).next?.id).toBe('a')
  })

  it('rounds the daily amount down to a whole rupee', () => {
    // ₹100 over 30 days is ₹3.33 a day.
    expect(summary(state({ cash: 10_000 })).perDay).toBe(300)
  })

  it('stops with a clear error when an invoice has no client', () => {
    expect(() => summary(state({ invoices: [invoice('2026-03-20')] }))).toThrow('Invoice i1 has no matching client')
  })
})

// ---- Never show money needed for upcoming bills as safe ----

describe('upcoming bills', () => {
  // ₹20,000 in the bank, rent of ₹14,000, and one client who always pays on time.
  const withRent = (rentDay: number, invoices: Invoice[], today = '2026-03-28') =>
    summary(state({ today, cash: 2_000_000, bills: [bill(rentDay, 1_400_000)], clients: [client([0, 0, 0])], invoices }))

  it('holds money for rent that a small payment before it cannot cover', () => {
    expect(withRent(1, [invoice('2026-03-30', { amount: 50_000 })])).toMatchObject({
      until: '2026-03-30',
      billsTotal: 0,
      safe: 650_000,
      heldForLater: 1_350_000,
    })
  })

  it('holds nothing when the payment before the rent covers it, and does not add the rest to safe', () => {
    expect(withRent(1, [invoice('2026-03-30', { amount: 2_000_000 })])).toMatchObject({ safe: 2_000_000, heldForLater: 0 })
  })

  it('counts rent due on the day the client should pay', () => {
    expect(withRent(1, [invoice('2026-04-01', { amount: 2_000_000 })])).toMatchObject({
      until: '2026-04-01',
      safe: 600_000,
      billsTotal: 1_400_000,
      heldForLater: 0,
    })
  })

  it('counts rent due on the 31st on 30 April', () => {
    const result = withRent(31, [], '2026-04-10')
    expect(result).toMatchObject({ safe: 600_000, heldForLater: 0 })
    expect(result.due.map((b) => b.on)).toEqual(['2026-04-30'])
  })

  it('takes a later bill out before adding a payment expected on the same day', () => {
    const invoices = [invoice('2026-03-30', { amount: 50_000 }), invoice('2026-04-01', { id: 'i2', amount: 2_000_000 })]
    expect(withRent(1, invoices)).toMatchObject({ safe: 650_000, heldForLater: 1_350_000 })
  })

  it('never counts on a client who needs chasing to cover a later bill', () => {
    const invoices = [invoice('2026-03-01', { id: 'late', amount: 9_000_000 }), invoice('2026-03-30', { amount: 50_000 })]
    expect(withRent(1, invoices)).toMatchObject({ safe: 650_000, heldForLater: 1_350_000 })
  })

  it('holds the biggest drop, not the last one', () => {
    const result = summary(
      state({
        cash: 1_000_000,
        bills: [bill(14, 200_000), bill(16, 300_000), bill(20, 50_000)],
        clients: [client([])],
        // ₹1,000 by the 12th, then ₹9,000 on the 18th, after the first two bills.
        invoices: [invoice('2026-03-12', { amount: 100_000 }), invoice('2026-03-18', { id: 'i2', amount: 900_000 })],
      }),
    )
    expect(result).toMatchObject({ safe: 600_000, heldForLater: 400_000 })
  })

  it('looks for later bills up to 30 days after today and no further', () => {
    const invoices = [invoice('2026-03-30', { amount: 50_000 })]
    expect(withRent(27, invoices).heldForLater).toBe(1_350_000) // 27 April is day 30.
    expect(withRent(28, invoices).heldForLater).toBe(0)
  })

  it('includes money held for later bills in the amount missing', () => {
    const result = summary(
      state({ cash: 100_000, bills: [bill(15, 400_000)], clients: [client([])], invoices: [invoice('2026-03-12', { amount: 50_000 })] }),
    )
    expect(result).toMatchObject({ safe: 0, shortBy: 250_000, heldForLater: 350_000 })
  })

  it('never shows too much in 5,000 random cases', () => {
    // A small random number generator. The fixed seed gives the same 5,000 cases on every run.
    let seed = 20_260_328
    const random = (min: number, max: number) => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return min + (((t ^ (t >>> 14)) >>> 0) % (max - min + 1))
    }
    const listOf = <T>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, index) => make(index))
    const dateOf = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)

    // Adds up bills month by month, without using the engine, so a mistake there can't hide here.
    const billsUpTo = (bills: readonly Bill[], today: string, last: string) => {
      const [year = 0, month = 0] = today.split('-').map(Number)
      let total = 0
      for (let m = month - 1; dateOf(year, m, 1) <= last; m++) {
        const lastDay = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
        for (const b of bills) {
          const on = dateOf(year, m, Math.min(b.dayOfMonth, lastDay))
          if (on > today && on <= last) total += b.amount
        }
      }
      return total
    }

    let casesHeld = 0
    for (let n = 0; n < 5_000; n++) {
      const start = random(0, 1_095) // Any day from 2026 to 2028, so 2028's leap day is included.
      const today = dateOf(2026, 0, 1 + start)
      const example = state({
        today,
        cash: random(0, 10_000_000),
        buffer: random(0, 1_000_000),
        bills: listOf(random(0, 5), () => bill(random(1, 31), random(1, 2_000_000))),
        clients: listOf(3, (i) => ({ ...client(listOf(random(0, 4), () => random(-5, 30)), random(0, 10)), id: `c${i}` })),
        invoices: listOf(random(0, 5), (i) =>
          invoice(dateOf(2026, 0, 1 + start + random(-40, 50)), {
            id: `i${i}`,
            clientId: `c${random(0, 2)}`,
            amount: random(1, 3_000_000),
            paidOn: random(0, 4) ? null : today,
          }),
        ),
      })
      const { safe, until, heldForLater, invoices } = summary(example)
      const label = `case ${n}: ${JSON.stringify(example)}`

      // When the bills and buffer cost more than the cash, the most that can be safe is 0.
      const most = Math.max(0, example.cash - example.buffer - billsUpTo(example.bills, today, until))
      expect(safe, label).toBeGreaterThanOrEqual(0)
      expect(safe, label).toBeLessThanOrEqual(most)

      // Spend all of it today. If clients pay as expected, every later bill is still covered and
      // the buffer is untouched. Money expected on a bill's own day does not count towards it.
      if (safe > 0) {
        for (let ahead = 1; ahead <= 30; ahead++) {
          const day = dateOf(2026, 0, 1 + start + ahead)
          if (day <= until) continue
          const paid = invoices.filter((i) => (i.status === 'wait' || i.status === 'notDue') && i.expectedOn < day)
          const balance = example.cash - safe - billsUpTo(example.bills, today, day) + paid.reduce((t, i) => t + i.amount, 0)
          if (balance < example.buffer) expect.fail(`${day} is not covered in ${label}`)
        }
        if (heldForLater > 0) casesHeld++
      }
    }
    // Makes sure the random cases really do reach the rule for later bills.
    expect(casesHeld).toBeGreaterThan(100)
  })
})

// ---- February, leap years and month ends ----

describe('calendar edges', () => {
  it.each([
    ['ordinary February', '2026-02-25', '2026-03-02'],
    ['leap February', '2028-02-25', '2028-03-01'],
    ['30-day month', '2026-04-28', '2026-05-03'],
    ['end of the year', '2026-12-30', '2027-01-04'],
  ])('adds 5 days across an %s', (_name, dueOn, expectedOn) => {
    expect(readInvoice(invoice(dueOn), client([5]), '2026-01-01').expectedOn).toBe(expectedOn)
  })

  it('counts 29 February when working out days late', () => {
    expect(readInvoice(invoice('2026-02-28'), client([]), '2026-03-01').daysLate).toBe(1)
    expect(readInvoice(invoice('2028-02-28'), client([]), '2028-03-01').daysLate).toBe(2)
  })

  it('looks 30 real days ahead from 31 January', () => {
    expect(summary(state({ today: '2026-01-31' })).until).toBe('2026-03-02')
    expect(summary(state({ today: '2028-01-31' })).until).toBe('2028-03-01')
  })

  it('leaves out bills due on the first day of the range and counts those due on the last', () => {
    const due = billsBetween([bill(10), bill(11), bill(15), bill(16)], '2026-03-10', '2026-03-15')
    expect(due.map((b) => b.on)).toEqual(['2026-03-11', '2026-03-15'])
  })

  it('counts a bill once for each month in the range', () => {
    expect(billsBetween([bill(1)], '2026-01-31', '2026-03-02').map((b) => b.on)).toEqual(['2026-02-01', '2026-03-01'])
  })

  it('finds a bill due on the 29th in a leap February', () => {
    expect(billsBetween([bill(29)], '2028-02-20', '2028-03-10').map((b) => b.on)).toEqual(['2028-02-29'])
  })

  it.each([
    ['31st', 31, '2026-04-10', '2026-05-10', ['2026-04-30']],
    ['31st', 31, '2026-02-10', '2026-03-31', ['2026-02-28', '2026-03-31']],
    ['31st', 31, '2028-02-10', '2028-03-10', ['2028-02-29']],
    ['30th', 30, '2026-02-10', '2026-03-10', ['2026-02-28']],
    ['29th', 29, '2026-02-10', '2026-03-10', ['2026-02-28']],
    // April has a 30th, so the bill stays on it and is not counted again.
    ['30th', 30, '2026-04-10', '2026-05-10', ['2026-04-30']],
  ])('moves a bill due on the %s to the last day of a shorter month (%i, after %s)', (_name, day, from, until, dates) => {
    expect(billsBetween([bill(day)], from, until).map((b) => b.on)).toEqual(dates)
  })

  it.each([
    ['30 April', '2026-04-29'],
    ['28 February', '2026-02-27'],
    ['29 February in a leap year', '2028-02-28'],
  ])('takes a bill due on the 31st out of the runway on %s', (_name, today) => {
    const result = runway(state({ today, cash: 100_000, bills: [bill(31)] }), { monthlySpending: 0, horizon: 2 })
    expect(result.points).toEqual([100_000, 0, 0])
  })

  it('takes bills on the right day of a runway that crosses February', () => {
    const rent = { cash: 100_000, bills: [bill(1, 100_000)] }
    expect(runway(state({ ...rent, today: '2026-02-27' }), { monthlySpending: 0, horizon: 3 }).points).toEqual([
      100_000, 100_000, 0, 0,
    ])
    expect(runway(state({ ...rent, today: '2028-02-27' }), { monthlySpending: 0, horizon: 3 }).points).toEqual([
      100_000, 100_000, 100_000, 0,
    ])
  })
})

// ---- How long the money lasts ----

describe('runway', () => {
  it('says null when the money outlasts the days checked', () => {
    const result = runway(state({ cash: 3_000 }), { monthlySpending: 300 })
    expect(result).toMatchObject({ lasts: null, runsOutOn: null })
    expect(result.points).toHaveLength(95) // Today, then 94 more days.
  })

  it('does not run out on the day the balance is exactly 0', () => {
    // ₹10,000 a month for 30 days uses exactly ₹10,000. Fractions of a paisa must not add up to an error.
    const result = runway(state({ cash: 1_000_000 }), { monthlySpending: 1_000_000 })
    expect(result.points[30]).toBe(0)
    expect(result).toMatchObject({ lasts: 31, runsOutOn: '2026-04-10' })
  })

  it('gives whole paise that never go below 0', () => {
    const { points } = runway(start, { monthlySpending: usualSpending })
    expect(points.every((p) => Number.isInteger(p) && p >= 0)).toBe(true)
    expect(points[1]).toBe(4_191_667) // ₹42,300 minus a 30th of ₹11,500.
  })

  it('keeps the first day the money ran out, even if a payment arrives later', () => {
    const extra = [{ on: '2026-03-15', amount: 500_000 }]
    expect(runway(state({ cash: 100 }), { monthlySpending: 3_000, extra }).lasts).toBe(2)
  })

  it('never counts money from a client who needs chasing', () => {
    const late = state({ clients: [client([])], invoices: [invoice('2026-03-01')] })
    expect(runway(late, { monthlySpending: 0, clientsPay: true, horizon: 2 }).points).toEqual([0, 0, 0])
  })
})
