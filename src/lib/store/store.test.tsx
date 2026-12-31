// @vitest-environment jsdom
// Checks the shared store: the sample, each action and its undo, what is kept in the browser, and
// that every component sees the same numbers.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { summary, usualDelay } from '../money/engine'
import expected from '../money/fixtures/expected.json'
import fixture from '../money/fixtures/sample-data.json'
import { DEMO_KEY, DemoStore } from './DemoStore'
import { savedSchema } from './data'
import { sample } from './sample'
import { LunexProvider, useLunex } from './useLunex'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

// ---- Helpers ----

function open() {
  const store = new DemoStore()
  store.load()
  return store
}

const dataOf = (store: DemoStore) => store.getSnapshot().data
const summaryOf = (store: DemoStore) => summary(dataOf(store))
const delayOf = (store: DemoStore, clientId: string) => {
  const client = dataOf(store).clients.find((c) => c.id === clientId)
  if (!client) throw new Error('No client')
  return usualDelay(client)
}

// Cuts a summary down to the fields stored in expected.json.
function brief(store: DemoStore) {
  const { safe, shortBy, owed, until, days, perDay, billsTotal, next, moon, invoices } = summaryOf(store)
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

describe('the sample', () => {
  it('has the same money as the engine fixture, and every bill has paidUntil', () => {
    expect(sample).toMatchObject(fixture)
    expect(sample.bills.map((bill) => bill.paidUntil)).toEqual(Array(4).fill('2026-03-27'))
  })

  it('matches the "start" case in expected.json', () => {
    expect(brief(open())).toEqual(expected.summary.start)
  })

  it('passes its own checks unchanged', () => {
    expect({ ...savedSchema.parse(sample), today: sample.today }).toStrictEqual(sample)
  })

  it('has the March totals from the Activity mockup', () => {
    const march = sample.transactions.filter((t) => t.on.startsWith('2026-03')).map((t) => t.amount)
    const total = (amounts: number[]) => amounts.reduce((sum, amount) => sum + amount, 0)
    expect(total(march.filter((amount) => amount < 0))).toBe(-24_098_00)
    expect(total(march.filter((amount) => amount > 0))).toBe(37_000_00)
  })
})

describe('an invoice being paid', () => {
  it('sets paidOn, adds the money and a transaction, and matches expected.json', () => {
    const store = open()
    store.markPaid('inv-1')
    expect(dataOf(store).invoices[0]?.paidOn).toBe('2026-03-28')
    expect(dataOf(store).cash).toBe(sample.cash + 18_000_00)
    expect(dataOf(store).transactions).toHaveLength(sample.transactions.length + 1)
    expect(dataOf(store).transactions[0]).toMatchObject({
      on: '2026-03-28',
      name: 'Northline Labs',
      category: 'Client',
      amount: 18_000_00,
    })
    expect(brief(store)).toEqual(expected.summary.northlinePaid)
  })

  it.each(['inv-1', 'inv-2', 'inv-3', 'inv-4'])('undo of %s returns exactly the starting state', (id) => {
    const store = open()
    store.markPaid(id)
    expect(dataOf(store)).not.toEqual(sample)
    store.undoPaid(id)
    expect(dataOf(store)).toStrictEqual(sample)
    // The saved copy is back to the start too.
    expect(dataOf(open())).toStrictEqual(sample)
  })

  it('undoes in any order, even when two payments were equally late', () => {
    const store = open()
    store.addInvoice({ clientId: 'northline', amount: 1_000_00, dueOn: '2026-03-15' })
    store.addInvoice({ clientId: 'northline', amount: 2_000_00, dueOn: '2026-03-25' })
    const before = dataOf(store)
    const ids = before.invoices.filter((i) => i.clientId === 'northline').map((i) => i.id)
    ids.forEach((id) => store.markPaid(id))
    expect(dataOf(store).clients[0]?.daysLate).toEqual([1, 3, 3, 6, 13, 13, 3])
    ids.forEach((id) => store.undoPaid(id))
    expect(dataOf(store)).toStrictEqual(before)
  })

  it('never adds the money twice', () => {
    const store = open()
    store.markPaid('inv-1')
    const once = dataOf(store)
    store.markPaid('inv-1')
    expect(dataOf(store)).toBe(once)
    store.undoPaid('inv-1')
    store.undoPaid('inv-1')
    expect(dataOf(store)).toStrictEqual(sample)
  })

  it("changes the client's usual delay, and undo changes it back", () => {
    const store = open()
    const clientId = store.addClient({ name: 'New client', guessDaysLate: 5 })
    store.addInvoice({ clientId, amount: 1_000_00, dueOn: '2026-03-08' })
    store.addInvoice({ clientId, amount: 1_000_00, dueOn: '2026-04-10' })
    const [late, later] = dataOf(store).invoices.slice(-2)
    if (!late || !later) throw new Error('No invoices')
    const expectedOn = () => summaryOf(store).invoices.find((i) => i.id === later.id)?.expectedOn

    expect(delayOf(store, clientId)).toBe(5)
    expect(expectedOn()).toBe('2026-04-15')
    store.markPaid(late.id)
    expect(delayOf(store, clientId)).toBe(20)
    // Their other invoice is now expected later.
    expect(expectedOn()).toBe('2026-04-30')
    store.undoPaid(late.id)
    expect(delayOf(store, clientId)).toBe(5)
  })
})

describe('bills', () => {
  it.each(['rent', 'internet', 'phone'])('paying %s lowers cash, adds a transaction and never changes safe', (id) => {
    const store = open()
    const { safe } = summaryOf(store)
    const bill = sample.bills.find((b) => b.id === id)
    if (!bill) throw new Error('No bill')
    store.payBill(id)
    expect(dataOf(store).cash).toBe(sample.cash - bill.amount)
    expect(dataOf(store).transactions[0]).toMatchObject({ on: '2026-03-28', name: bill.name, amount: -bill.amount })
    expect(summaryOf(store).due.map((b) => b.id)).not.toContain(id)
    expect(summaryOf(store).safe).toBe(safe)
    store.undoPayBill(id)
    expect(dataOf(store)).toStrictEqual(sample)
  })

  it('never changes safe, whichever bill is pressed and however often', () => {
    const store = open()
    // Check it with each next payment the engine can be waiting for, and with none (30 days).
    for (const invoiceId of [null, 'inv-2', 'inv-3', 'inv-4', 'inv-1']) {
      if (invoiceId) store.markPaid(invoiceId)
      const start = dataOf(store)
      const { safe, shortBy } = summaryOf(store)
      const ids = start.bills.map((bill) => bill.id)
      for (const id of [...ids, ...ids]) {
        store.payBill(id)
        expect(summaryOf(store)).toMatchObject({ safe, shortBy })
      }
      expect(summaryOf(store).due).toEqual([])
      ids.forEach((id) => store.undoPayBill(id))
      expect(dataOf(store)).toStrictEqual(start)
    }
  })

  it('leaves a bill that is not counted yet alone', () => {
    // Electricity is due on 22 April, after the next payment, so it is not taken off safe yet.
    const store = open()
    store.payBill('electricity')
    expect(dataOf(store)).toBe(sample)
  })

  it('pays overdue dates one at a time, oldest first, and undoes the latest first', () => {
    // Nobody has marked the rent paid since 1 February, so 1 March and 1 April are both unpaid.
    const bills = sample.bills.map((bill) => (bill.id === 'rent' ? { ...bill, paidUntil: '2026-02-01' } : bill))
    localStorage.setItem(DEMO_KEY, JSON.stringify({ ...sample, bills }))
    const store = open()
    const start = dataOf(store)
    const { safe, shortBy } = summaryOf(store)
    const paidUntil = () => dataOf(store).bills[0]?.paidUntil

    store.payBill('rent')
    expect(paidUntil()).toBe('2026-03-01')
    store.payBill('rent')
    expect(paidUntil()).toBe('2026-04-01')
    expect(summaryOf(store)).toMatchObject({ safe, shortBy })
    store.undoPayBill('rent')
    expect(paidUntil()).toBe('2026-03-01')
    store.undoPayBill('rent')
    expect(dataOf(store)).toStrictEqual(start)
  })

  it('counts a new bill as unpaid from today, and keeps it after its date passes', () => {
    const store = open()
    store.addBill({ name: 'Software', amount: 500_00, dayOfMonth: 28, category: 'Utilities' })
    expect(dataOf(store).bills.at(-1)?.paidUntil).toBe('2026-03-27')
    expect(summaryOf(store).due[0]).toMatchObject({ name: 'Software', on: '2026-03-28' })
    expect(summaryOf(store).safe).toBe(17_500_00)
    const twoDaysLater = summary({ ...dataOf(store), today: '2026-03-30' })
    expect(twoDaysLater.due[0]).toMatchObject({ name: 'Software', on: '2026-03-28' })
  })
})

describe('spending added by hand', () => {
  const coffee = { name: 'Coffee', category: 'Food', amount: -150_50 } as const

  it('add then undo returns exactly the same data, also after a reload', () => {
    const store = open()
    const id = store.addTransaction(coffee)
    expect(dataOf(store).cash).toBe(sample.cash - 150_50)
    store.undoTransaction(id)
    expect(dataOf(store)).toStrictEqual(sample)
    expect(dataOf(open())).toStrictEqual(sample)
  })

  it('removes only the one asked for, and undoing it twice does nothing', () => {
    const store = open()
    store.addTransaction(coffee)
    const before = dataOf(store)
    // The same words and amount again.
    const second = store.addTransaction(coffee)
    store.undoTransaction(second)
    expect(dataOf(store)).toStrictEqual(before)
    const once = dataOf(store)
    store.undoTransaction(second)
    expect(dataOf(store)).toBe(once)
  })

  it('never removes a client payment, a bill, money in, the sample history or an unknown id', () => {
    const store = open()
    store.markPaid('inv-1')
    store.payBill('rent')
    store.addTransaction({ name: 'Refund', category: 'Shopping', amount: 500_00 })
    const before = dataOf(store)
    for (const { id } of before.transactions) store.undoTransaction(id)
    store.undoTransaction('nothing')
    expect(dataOf(store)).toBe(before)
  })
})

describe('the other actions', () => {
  it('spending money lowers cash and safe, and matches expected.json', () => {
    const store = open()
    store.addTransaction({ name: '  Laptop repair ', category: 'Shopping', amount: -12_000_00 })
    expect(dataOf(store).transactions[0]).toMatchObject({ on: '2026-03-28', name: 'Laptop repair' })
    expect(brief(store)).toEqual(expected.summary.spent12000)
  })

  it('updates only the spending and settings that were given', () => {
    const store = open()
    store.updateSpending({ Food: 4_000_00 })
    store.updateSettings({ buffer: 10_000_00 })
    expect(dataOf(store).spending).toEqual({ ...sample.spending, Food: 4_000_00 })
    expect(dataOf(store)).toMatchObject({ cash: sample.cash, buffer: 10_000_00 })
  })

  it('refuses anything invalid and changes nothing', () => {
    const store = open()
    const invoice = { clientId: 'kavya', amount: 1_000_00, dueOn: '2026-04-01' }
    expect(() => store.addInvoice({ ...invoice, clientId: 'nobody' })).toThrow()
    expect(() => store.addInvoice({ ...invoice, amount: 10.5 })).toThrow()
    expect(() => store.addInvoice({ ...invoice, amount: 0 })).toThrow()
    expect(() => store.addInvoice({ ...invoice, dueOn: '2026-02-30' })).toThrow()
    expect(() => store.addClient({ name: '   ' })).toThrow()
    expect(() => store.updateSettings({ buffer: -1 })).toThrow()
    expect(dataOf(store)).toBe(sample)
    expect(localStorage.getItem(DEMO_KEY)).toBeNull()
  })
})

describe('keeping changes in this browser', () => {
  it('remembers changes, and Reset demo goes back to the sample', () => {
    const store = open()
    store.markPaid('inv-1')
    expect(dataOf(open())).toStrictEqual(dataOf(store))
    store.reset()
    expect(dataOf(store)).toBe(sample)
    expect(dataOf(open())).toBe(sample)
  })

  it('keeps demo "today" at 28 March 2026, whatever was saved', () => {
    localStorage.setItem(DEMO_KEY, JSON.stringify({ ...sample, today: '2030-01-01' }))
    expect(dataOf(open()).today).toBe('2026-03-28')
  })

  it.each([
    ['text that is not JSON', '{"cash":'],
    ['nothing useful', 'null'],
    ['a missing list', JSON.stringify({ ...sample, bills: undefined })],
    ['money with a fraction', JSON.stringify({ ...sample, cash: 0.5 })],
    ['a bill without paidUntil', JSON.stringify({ ...sample, bills: fixture.bills })],
    ['an invoice for an unknown client', JSON.stringify({ ...sample, clients: [] })],
    ['the same invoice twice', JSON.stringify({ ...sample, invoices: [...sample.invoices, sample.invoices[0]] })],
    [
      'a paid invoice with no transaction',
      JSON.stringify({ ...sample, invoices: sample.invoices.map((i) => ({ ...i, paidOn: '2026-03-28' })) }),
    ],
    [
      'a date that does not exist',
      JSON.stringify({ ...sample, invoices: sample.invoices.map((i) => ({ ...i, dueOn: '2026-02-30' })) }),
    ],
  ])('recovers from %s and says so', (_, damaged) => {
    localStorage.setItem(DEMO_KEY, damaged)
    const store = open()
    expect(store.getSnapshot()).toEqual({ data: sample, wasDamaged: true })
    // Still true after a reload, until the visitor has read it.
    expect(open().getSnapshot().wasDamaged).toBe(true)
    store.dismissDamaged()
    expect(store.getSnapshot().wasDamaged).toBe(false)
    expect(open().getSnapshot()).toEqual({ data: sample, wasDamaged: false })
  })

  it('still works when the browser blocks storage', () => {
    const blocked = () => {
      throw new Error('Blocked')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)
    const store = open()
    expect(store.getSnapshot()).toEqual({ data: sample, wasDamaged: false })
    store.markPaid('inv-1')
    expect(summaryOf(store).safe).toBe(36_000_00)
    store.reset()
    expect(dataOf(store)).toBe(sample)
  })
})

describe('useLunex', () => {
  function Reader({ name }: { name: string }) {
    const { data, summary: numbers } = useLunex()
    return (
      <p data-testid={name}>
        {numbers.safe} {numbers.owed} {data.transactions.length}
      </p>
    )
  }

  function PaidButton() {
    const { store } = useLunex()
    return <button onClick={() => store.markPaid('inv-1')}>They paid</button>
  }

  const read = () => ['one', 'two'].map((name) => screen.getByTestId(name).textContent)

  it('shows the same update in two components', () => {
    render(
      <LunexProvider store={open()}>
        <Reader name="one" />
        <Reader name="two" />
        <PaidButton />
      </LunexProvider>,
    )
    expect(read()).toEqual(Array(2).fill('1800000 6000000 25'))
    fireEvent.click(screen.getByRole('button'))
    expect(read()).toEqual(Array(2).fill('3600000 4200000 26'))
  })

  it('shows a change made in another tab', () => {
    render(
      <LunexProvider store={open()}>
        <Reader name="one" />
        <Reader name="two" />
      </LunexProvider>,
    )
    // Browsers send this event only to the other tabs, so the test sends it here itself.
    open().markPaid('inv-1')
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: DEMO_KEY })))
    expect(read()).toEqual(Array(2).fill('3600000 4200000 26'))
  })
})
