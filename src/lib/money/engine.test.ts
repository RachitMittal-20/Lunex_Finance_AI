// Checks the money rules in engine.ts.
// The first two groups compare them with fixtures/expected.json, the source of truth for every
// number. The rest cover cases the sample data does not reach.
import { describe, expect, it } from 'vitest'
import { readInvoice, runway, summary, unpaidBills, usualDelay } from './engine'
import type { Bill, Client, Invoice, MoneyState, RunwayOptions } from './engine'
import expected from './fixtures/expected.json'
import sample from './fixtures/sample-data.json'

const start: MoneyState = sample

// The tests with 5,000 cases may take this long, so they can't fail only because a computer is slow.
const THIRTY_SECONDS = 30_000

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

// Paying a bill takes its amount out of the bank and marks it paid up to that date.
function payBill(state: MoneyState, paid: Bill, on: string): MoneyState {
  return {
    ...state,
    cash: state.cash - paid.amount,
    bills: state.bills.map((b) => (b === paid ? { ...b, paidUntil: on } : b)),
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

const bill = (dayOfMonth: number, amount = 100_000, changes: Partial<Bill> = {}): Bill => ({
  id: `bill-${dayOfMonth}`,
  name: 'Test bill',
  amount,
  dayOfMonth,
  ...changes,
})

// ₹14,000 of rent, due on the 1st.
const rent = (changes: Partial<Bill> = {}) => bill(1, 1_400_000, changes)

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

// ---- Random cases ----

const dateOf = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)

// The dates a bill still has to be paid on, up to and including `last`. Goes month by month and
// does not use the engine, so a mistake there can't hide here.
function unpaidDates({ dayOfMonth, paidUntil }: Bill, today: string, last: string): string[] {
  const [year = 0, month = 0] = (paidUntil ?? today).split('-').map(Number)
  const dates: string[] = []
  for (let m = month - 1; dateOf(year, m, 1) <= last; m++) {
    const lastDay = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
    const on = dateOf(year, m, Math.min(dayOfMonth, lastDay))
    if ((paidUntil ? on > paidUntil : on >= today) && on <= last) dates.push(on)
  }
  return dates
}

const unpaidTotal = (bills: readonly Bill[], today: string, last: string) =>
  bills.reduce((total, b) => total + b.amount * unpaidDates(b, today, last).length, 0)

// Makes `count` random states. The fixed seed gives the same ones on every run.
function* randomStates(count: number, seed: number): Generator<MoneyState> {
  const random = (min: number, max: number) => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return min + (((t ^ (t >>> 14)) >>> 0) % (max - min + 1))
  }
  const listOf = <T>(length: number, make: (index: number) => T) => Array.from({ length }, (_, index) => make(index))

  for (let n = 0; n < count; n++) {
    const day = random(0, 1_095) // Any day from 2026 to 2028, so 2028's leap day is included.
    const today = dateOf(2026, 0, 1 + day)
    yield state({
      today,
      cash: random(0, 10_000_000),
      buffer: random(0, 1_000_000),
      // A third of the bills were never marked paid. The rest are up to 70 days behind or 40 ahead.
      bills: listOf(random(0, 5), (i) =>
        bill(random(1, 31), random(1, 2_000_000), {
          id: `b${i}`,
          paidUntil: random(0, 2) ? dateOf(2026, 0, 1 + day + random(-70, 40)) : null,
        }),
      ),
      clients: listOf(3, (i) => ({ ...client(listOf(random(0, 4), () => random(-5, 30)), random(0, 10)), id: `c${i}` })),
      invoices: listOf(random(0, 5), (i) =>
        invoice(dateOf(2026, 0, 1 + day + random(-40, 50)), {
          id: `i${i}`,
          clientId: `c${random(0, 2)}`,
          amount: random(1, 3_000_000),
          paidOn: random(0, 4) ? null : today,
        }),
      ),
    })
  }
}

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
    // Today's and tomorrow's bills both count, because the client may pay after them or not at all.
    expect(result).toMatchObject({ until: '2026-03-11', days: 1, billsTotal: 200_000, safe: 800_000, perDay: 800_000 })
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

// ---- A bill counts until it is marked paid ----

describe('unpaid bills', () => {
  it('counts rent due today, and holds money for the next one', () => {
    expect(summary(state({ today: '2026-01-01', cash: 4_000_000, bills: [rent()] }))).toMatchObject({
      until: '2026-01-31',
      billsTotal: 1_400_000,
      heldForLater: 1_400_000, // 1 February is day 31.
      safe: 1_200_000,
      shortBy: 0,
    })
  })

  it('says how much is missing when cash does not cover both', () => {
    expect(summary(state({ today: '2026-01-01', cash: 2_000_000, bills: [rent()] }))).toMatchObject({
      safe: 0,
      shortBy: 800_000,
    })
  })

  it('does not count rent due today once it is paid', () => {
    const bills = [rent({ paidUntil: '2026-01-01' })]
    expect(summary(state({ today: '2026-01-01', cash: 2_000_000, bills }))).toMatchObject({
      billsTotal: 0,
      heldForLater: 1_400_000,
      safe: 600_000,
    })
  })

  it('counts overdue rent, and safe stays the same when it is paid', () => {
    const unpaid = state({ today: '2026-01-03', cash: 4_000_000, bills: [rent({ paidUntil: '2025-12-31' })] })
    const before = summary(unpaid)
    expect(before).toMatchObject({ billsTotal: 2_800_000, safe: 1_200_000 })
    expect(before.due.map((b) => b.on)).toEqual(['2026-01-01', '2026-02-01'])

    const paid = state({ today: '2026-01-03', cash: 2_600_000, bills: [rent({ paidUntil: '2026-01-01' })] })
    expect(summary(paid)).toMatchObject({ billsTotal: 1_400_000, safe: 1_200_000 })
  })

  it('counts every overdue month, not only the last one', () => {
    const bills = [rent({ paidUntil: '2025-10-31' })]
    expect(summary(state({ today: '2026-01-03', cash: 9_000_000, bills })).due.map((b) => b.on)).toEqual([
      '2025-11-01',
      '2025-12-01',
      '2026-01-01',
      '2026-02-01',
    ])
  })

  it('never counts rent that was paid early', () => {
    const early = state({ today: '2026-01-20', cash: 4_000_000, bills: [rent({ paidUntil: '2026-02-01' })] })
    expect(summary(early)).toMatchObject({ billsTotal: 0, heldForLater: 0, safe: 4_000_000 })
  })

  it('never holds money for a later bill that was paid early', () => {
    const early = state({
      today: '2026-01-20',
      cash: 4_000_000,
      bills: [rent({ paidUntil: '2026-02-01' })],
      clients: [client([])],
      invoices: [invoice('2026-01-25')],
    })
    expect(summary(early)).toMatchObject({ until: '2026-01-25', heldForLater: 0, safe: 4_000_000 })
  })

  it.each([
    ['missing', {}],
    ['null', { paidUntil: null }],
  ])('counts from today when paidUntil is %s, because older bills may already be paid', (_name, changes) => {
    expect(unpaidBills([rent(changes)], '2026-01-03', '2026-02-02').map((b) => b.on)).toEqual(['2026-02-01'])
    expect(unpaidBills([rent(changes)], '2026-02-01', '2026-02-02').map((b) => b.on)).toEqual(['2026-02-01'])
  })

  it('lists bills by date, oldest first', () => {
    const bills = [bill(12), bill(5, 100_000, { paidUntil: '2026-02-28' }), bill(11)]
    expect(unpaidBills(bills, '2026-03-10', '2026-03-31').map((b) => b.on)).toEqual(['2026-03-05', '2026-03-11', '2026-03-12'])
  })

  it('never changes safe or shortBy when a bill is paid, in 5,000 random cases', () => {
    const paid = { overdue: 0, today: 0, upcoming: 0 }
    let n = 0
    for (const example of randomStates(5_000, 20_260_101)) {
      const label = `case ${n++}: ${JSON.stringify(example)}`
      const before = summary(example)
      for (const b of example.bills) {
        const [earliest] = unpaidDates(b, example.today, before.until)
        if (!earliest) continue
        const { safe, shortBy } = summary(payBill(example, b, earliest))
        expect({ safe, shortBy }, `paying ${b.id} in ${label}`).toEqual({ safe: before.safe, shortBy: before.shortBy })
        paid[earliest < example.today ? 'overdue' : earliest === example.today ? 'today' : 'upcoming']++
      }
    }
    expect(n).toBe(5_000)
    // Makes sure the random cases really do pay late, on the day and early.
    expect(Math.min(paid.overdue, paid.today, paid.upcoming)).toBeGreaterThan(50)
  }, THIRTY_SECONDS)
})

// ---- Never show money needed for upcoming bills as safe ----

describe('upcoming bills', () => {
  // ₹20,000 in the bank, rent of ₹14,000, and one client who always pays on time.
  const withRent = (rentDay: number, invoices: Invoice[], today = '2026-03-28', changes: Partial<Bill> = {}) =>
    summary(state({ today, cash: 2_000_000, bills: [bill(rentDay, 1_400_000, changes)], clients: [client([0, 0, 0])], invoices }))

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

  it('looks for later bills up to 31 days after today and no further', () => {
    const invoices = [invoice('2026-03-30', { amount: 50_000 })]
    // March's bill is already paid in both, so only April's is left.
    expect(withRent(28, invoices, '2026-03-28', { paidUntil: '2026-03-28' }).heldForLater).toBe(1_350_000) // 28 April is day 31.
    expect(withRent(29, invoices, '2026-03-28', { paidUntil: '2026-03-29' }).heldForLater).toBe(0)
  })

  it('includes money held for later bills in the amount missing', () => {
    const result = summary(
      state({ cash: 100_000, bills: [bill(15, 400_000)], clients: [client([])], invoices: [invoice('2026-03-12', { amount: 50_000 })] }),
    )
    expect(result).toMatchObject({ safe: 0, shortBy: 250_000, heldForLater: 350_000 })
  })

  it('never shows too much in 5,000 random cases', () => {
    let casesHeld = 0
    let n = 0
    for (const example of randomStates(5_000, 20_260_328)) {
      const { today, cash, buffer, bills } = example
      const { safe, until, billsTotal, heldForLater, invoices } = summary(example)
      const label = `case ${n++}: ${JSON.stringify(example)}`

      expect(billsTotal, label).toBe(unpaidTotal(bills, today, until))
      // When the bills and buffer cost more than the cash, the most that can be safe is 0.
      expect(safe, label).toBeGreaterThanOrEqual(0)
      expect(safe, label).toBeLessThanOrEqual(Math.max(0, cash - buffer - billsTotal))

      // Spend all of it today. If clients pay as expected, every later bill is still covered and
      // the buffer is untouched. Money expected on a bill's own day does not count towards it.
      if (safe > 0) {
        const [year = 0, month = 0, date = 0] = today.split('-').map(Number)
        for (let ahead = 1; ahead <= 31; ahead++) {
          const day = dateOf(year, month - 1, date + ahead)
          if (day <= until) continue
          const paid = invoices.filter((i) => (i.status === 'wait' || i.status === 'notDue') && i.expectedOn < day)
          const balance = cash - safe - unpaidTotal(bills, today, day) + paid.reduce((t, i) => t + i.amount, 0)
          if (balance < buffer) expect.fail(`${day} is not covered in ${label}`)
        }
        if (heldForLater > 0) casesHeld++
      }
    }
    expect(n).toBe(5_000)
    // Makes sure the random cases really do reach the rule for later bills.
    expect(casesHeld).toBeGreaterThan(100)
  }, THIRTY_SECONDS)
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

  it('counts bills due today and on the last day, and leaves out those just outside', () => {
    const due = unpaidBills([bill(9), bill(10), bill(11), bill(15), bill(16)], '2026-03-10', '2026-03-15')
    expect(due.map((b) => b.on)).toEqual(['2026-03-10', '2026-03-11', '2026-03-15'])
  })

  it('counts a bill once for each month in the range', () => {
    expect(unpaidBills([bill(1)], '2026-01-31', '2026-03-02').map((b) => b.on)).toEqual(['2026-02-01', '2026-03-01'])
  })

  it('finds a bill due on the 29th in a leap February', () => {
    expect(unpaidBills([bill(29)], '2028-02-20', '2028-03-10').map((b) => b.on)).toEqual(['2028-02-29'])
  })

  it.each([
    ['31st', 31, '2026-04-10', '2026-05-10', ['2026-04-30']],
    ['31st', 31, '2026-02-10', '2026-03-31', ['2026-02-28', '2026-03-31']],
    ['31st', 31, '2028-02-10', '2028-03-10', ['2028-02-29']],
    ['30th', 30, '2026-02-10', '2026-03-10', ['2026-02-28']],
    ['29th', 29, '2026-02-10', '2026-03-10', ['2026-02-28']],
    // April has a 30th, so the bill stays on it and is not counted again.
    ['30th', 30, '2026-04-10', '2026-05-10', ['2026-04-30']],
  ])('moves a bill due on the %s to the last day of a shorter month (%i, from %s)', (_name, day, today, until, dates) => {
    expect(unpaidBills([bill(day)], today, until).map((b) => b.on)).toEqual(dates)
  })

  it('knows a bill due on the 31st is paid when it was paid on 28 February', () => {
    const bills = [bill(31, 100_000, { paidUntil: '2026-02-28' })]
    expect(unpaidBills(bills, '2026-02-28', '2026-03-31').map((b) => b.on)).toEqual(['2026-03-31'])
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
    const dueOnThe1st = { cash: 100_000, bills: [bill(1, 100_000)] }
    expect(runway(state({ ...dueOnThe1st, today: '2026-02-27' }), { monthlySpending: 0, horizon: 3 }).points).toEqual([
      100_000, 100_000, 0, 0,
    ])
    expect(runway(state({ ...dueOnThe1st, today: '2028-02-27' }), { monthlySpending: 0, horizon: 3 }).points).toEqual([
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

  it("takes unpaid rent due today out on day 1, and starts from today's cash", () => {
    const { points } = runway(state({ today: '2026-01-01', cash: 4_000_000, bills: [rent()] }), { monthlySpending: 0, horizon: 31 })
    expect(points.slice(0, 3)).toEqual([4_000_000, 2_600_000, 2_600_000])
    expect(points.slice(30)).toEqual([2_600_000, 1_200_000]) // The next rent leaves on 1 February, day 31.
  })

  it("takes every overdue bill out on day 1, along with that day's own bills", () => {
    const bills = [rent({ paidUntil: '2025-11-30' }), bill(4, 200_000)]
    const { points } = runway(state({ today: '2026-01-03', cash: 4_000_000, bills }), { monthlySpending: 0, horizon: 2 })
    // Two months of rent and the bill due on 4 January.
    expect(points).toEqual([4_000_000, 1_000_000, 1_000_000])
  })

  it('runs out on day 1 when cash does not cover an overdue bill', () => {
    const late = state({ today: '2026-01-03', cash: 1_000_000, bills: [rent({ paidUntil: '2025-12-31' })] })
    expect(runway(late, { monthlySpending: 0 })).toMatchObject({ lasts: 1, runsOutOn: '2026-01-04' })
  })

  it('leaves out bills that are already paid, even ones still to come', () => {
    const paid = state({ today: '2026-01-31', cash: 4_000_000, bills: [rent({ paidUntil: '2026-02-01' })] })
    const { points } = runway(paid, { monthlySpending: 0, horizon: 29 })
    expect(points[28]).toBe(4_000_000) // 28 February.
    expect(points[29]).toBe(2_600_000) // 1 March.
  })
})
