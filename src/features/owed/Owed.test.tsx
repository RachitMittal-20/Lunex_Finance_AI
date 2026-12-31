// @vitest-environment jsdom
// Checks the words on Owed, what its buttons do, the reminder and the form. How it looks is
// checked in a real browser by e2e/owed.spec.ts.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { summary } from '../../lib/money/engine'
import expected from '../../lib/money/fixtures/expected.json'
import { type LunexData, savedSchema } from '../../lib/store/data'
import { DEMO_KEY, DemoStore } from '../../lib/store/DemoStore'
import { sample } from '../../lib/store/sample'
import { LunexProvider } from '../../lib/store/useLunex'
import { Owed } from './Owed'
import { owedStates } from './testStates'
import { advice, openInvoices, owedLine, rowWords } from './words'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

// ---- Helpers ----

function Address() {
  return <p data-testid="address">{useLocation().search}</p>
}

function open(data: LunexData = sample, address = '/owed') {
  localStorage.setItem(DEMO_KEY, JSON.stringify(data))
  const store = new DemoStore()
  store.load()
  expect(store.getSnapshot().wasDamaged).toBe(false)
  const { container } = render(
    <LunexProvider store={store}>
      <MemoryRouter initialEntries={[address]}>
        <Owed />
        <Address />
      </MemoryRouter>
    </LunexProvider>,
  )
  return { store, container }
}

const dataOf = (store: DemoStore) => store.getSnapshot().data
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const list = () => within(screen.getByRole('region', { name: 'Who owes you' }))
const rows = () => list().queryAllByRole('button').filter((button) => button.hasAttribute('aria-pressed'))
const card = () => within(screen.getByRole('region', { name: /^Remind |paid$/ }))
const cardTitle = () => card().getByRole('heading').textContent
const box = () => screen.getByLabelText('Suggested message. Change anything.') as HTMLTextAreaElement
const write = (value: string) => fireEvent.change(box(), { target: { value } })
const link = () => screen.getByRole('link', { name: 'Open in WhatsApp' })
const linkText = () => new URL(link().getAttribute('href') ?? '').searchParams.get('text')
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const askDays = () => screen.queryByLabelText('How many days late do they usually pay?')
const message = () => screen.getByRole('status')

const statusWords = { chase: 'Chase now', wait: 'Too early to chase', notDue: 'Not due yet' }

describe('the list', () => {
  it('shows the client, habit, amount, due date, expected date and status of each invoice', () => {
    open()
    expect(rows().map((row) => row.textContent)).toEqual([
      'Northline Labs Usually 3 days late ₹18,000 Due 15 March Chase now 13 days late Expected 18 March',
      'Kavya Studio Usually 12 days late ₹24,000 Due 28 March Around 9 April Too early to chase',
      'Mehta & Co Usually on time ₹12,000 Due 10 April Around 10 April Not due yet',
      'Orbit Foods New, you said about 7 days late ₹6,000 Due 20 April Around 27 April Not due yet',
    ])
    expect(screen.getByText('4 clients owe you. Next is Kavya Studio, around 9 April.')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Owed to you ₹60,000')
  })

  it('has the same status and expected date as expected.json for every sample invoice', () => {
    const { invoices } = summary(sample)
    for (const [id, [status, expectedOn, daysLate]] of Object.entries(expected.summary.start.statuses)) {
      const invoice = invoices.find((item) => item.id === id)
      if (!invoice) throw new Error(`No ${id}`)
      expect(invoice).toMatchObject({ status, expectedOn, daysLate })
      const words = rowWords(sample, invoice)
      expect([words.main, words.detail]).toContain(statusWords[status as keyof typeof statusWords])
    }
  })

  it('puts the ones to chase first, most days late first, and then the next money in', () => {
    const order = openInvoices(summary(owedStates['12-invoices']))
    const isChase = order.map(({ status }) => status === 'chase')
    expect(isChase.lastIndexOf(true)).toBeLessThan(isChase.indexOf(false))
    expect(order.filter(({ status }) => status === 'chase').map(({ daysLate }) => daysLate)).toEqual([13, 8])
    const dates = order.filter(({ status }) => status !== 'chase').map(({ expectedOn }) => expectedOn)
    expect(dates).toEqual([...dates].sort())
    // Four clients, however many invoices they have.
    expect(owedLine(owedStates['12-invoices'], summary(owedStates['12-invoices']))).toMatch(/^4 clients owe you/)
  })

  it('says so when nobody owes anything', () => {
    open(owedStates['nobody-owes-you'])
    expect(screen.getByRole('heading', { name: 'Nobody owes you yet' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Open in WhatsApp' })).toBeNull()
    cleanup()
    open(owedStates['all-paid'])
    expect(cardTitle()).toBe('Every client has paid')
    expect(rows()).toHaveLength(0)
    expect(list().getAllByRole('button', { name: /^Undo/ })).toHaveLength(4)
  })
})

describe('They paid', () => {
  it('moves the invoice to Paid, says what changed, and Undo puts everything back', () => {
    const { store } = open()
    press('They paid: Northline Labs, ₹18,000')
    // The same numbers as Today: ₹36,000 to spend.
    expect(summary(dataOf(store)).safe).toBe(expected.summary.northlinePaid.safe)
    expect(message().textContent).toContain('Northline Labs paid. You have ₹36,000 to spend.')
    expect(document.activeElement).toBe(within(message()).getByRole('button', { name: 'Undo' }))
    expect(rows()).toHaveLength(3)
    expect(list().getByText('on 28 March', { exact: false }).textContent).toBe('₹18,000 on 28 March')
    expect(cardTitle()).toBe('Northline Labs has paid')

    fireEvent.click(within(message()).getByRole('button', { name: 'Undo' }))
    expect(dataOf(store)).toStrictEqual(sample)
    expect(message().textContent).toBe('Undone. You have ₹18,000 to spend.')
    expect(document.activeElement).toBe(message())
    expect(list().queryByText('Paid')).toBeNull()
    expect(cardTitle()).toBe('Remind Northline Labs')
  })

  it('can still be undone from the Paid list after the message is gone', () => {
    const { store } = open()
    press('They paid: Northline Labs, ₹18,000')
    press(/^Kavya Studio/)
    expect(message().textContent).toBe('')
    press('Undo: Northline Labs paid ₹18,000')
    expect(dataOf(store)).toStrictEqual(sample)
  })

  it('ignores the second press of a double click, which would land on the next client', () => {
    const { store } = open()
    const before = dataOf(store)
    const [, second] = screen.getAllByRole('button', { name: /^They paid:/ })
    fireEvent.click(second as HTMLElement, { detail: 2 })
    expect(dataOf(store)).toBe(before)
    expect(rows()).toHaveLength(4)
  })

  it('keeps the chosen reminder when another client pays', () => {
    open()
    write('My own words')
    press('They paid: Kavya Studio, ₹24,000')
    expect(cardTitle()).toBe('Remind Northline Labs')
    expect(box().value).toBe('My own words')
  })
})

describe('choosing an invoice', () => {
  it('opens it and keeps it in the address', () => {
    open()
    expect(cardTitle()).toBe('Remind Northline Labs')
    press(/^Kavya Studio/)
    expect(cardTitle()).toBe('Remind Kavya Studio')
    expect(rows().map((row) => row.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false'])
    expect(screen.getByTestId('address').textContent).toBe('?invoice=inv-2')
  })

  it.each([
    ['/owed?invoice=inv-3', 'Remind Mehta & Co'],
    ['/owed?invoice=nope', 'Remind Northline Labs'],
    ['/owed?invoice=', 'Remind Northline Labs'],
    ['/owed?invoice=__proto__', 'Remind Northline Labs'],
  ])('%s opens "%s"', (address, title) => {
    open(sample, address)
    expect(cardTitle()).toBe(title)
  })
})

describe('the reminder', () => {
  it('says when it is too early, and still lets the user write one', () => {
    open(sample, '/owed?invoice=inv-2')
    expect(card().getByText('They usually pay around 9 April. A reminder now is probably early.')).toBeTruthy()
    write('Hello Kavya')
    expect(linkText()).toBe('Hello Kavya')
  })

  it('opens WhatsApp in a new tab with exactly the text in the box', () => {
    open()
    expect(linkText()).toBe(box().value)
    expect(box().value).toContain('₹18,000 was due on 15 March')
    const odd = 'Tom & Jerry #1, 100%?\n<img src=x onerror=alert(1)> 🙂'
    write(odd)
    expect(linkText()).toBe(odd)
    expect(link().getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/)
    expect(link().getAttribute('target')).toBe('_blank')
    expect(link().getAttribute('rel')).toContain('noopener')
  })

  it('switches tone at once when nothing was changed', () => {
    open()
    press('Firm')
    expect(box().value).toContain('is now 13 days late')
    expect(message().textContent).toBe('')
    press('Friendly')
    expect(box().value).toContain("hope you're doing well")
  })

  it('asks before a new tone replaces changed words', () => {
    open()
    write('My own words')
    press('Firm')
    expect(message().textContent).toContain('Switch to firm? This replaces the message you changed.')
    expect(box().value).toBe('My own words')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep mine' }))
    press('Keep mine')
    expect(box().value).toBe('My own words')
    expect(screen.getByRole('button', { name: 'Friendly' }).getAttribute('aria-pressed')).toBe('true')

    // Going on without answering also keeps the words.
    press('Firm')
    fireEvent.focus(box())
    expect(message().textContent).toBe('')
    expect(box().value).toBe('My own words')

    press('Firm')
    press('Switch')
    expect(box().value).toContain('is now 13 days late')
  })

  it('also asks when the user deleted everything', () => {
    open()
    write('')
    press('Firm')
    expect(message().textContent).toContain('Switch to firm?')
    expect(box().value).toBe('')
  })

  it('keeps a separate draft for each invoice', () => {
    open()
    write('For Northline')
    press(/^Kavya Studio/)
    expect(box().value).toContain('₹24,000')
    press(/^Northline Labs/)
    expect(box().value).toBe('For Northline')
  })
})

describe('advice', () => {
  const only = (client: Partial<LunexData['clients'][number]>, dueOn: string) => {
    const data: LunexData = {
      ...sample,
      clients: [{ id: 'c', name: 'Acme', daysLate: [], ...client }],
      invoices: [{ id: 'i', clientId: 'c', amount: 5_000_00, dueOn, paidOn: null }],
    }
    const [invoice] = summary(data).invoices
    if (!invoice) throw new Error('No invoice')
    return advice(data, invoice)
  }

  it('fits what we know about the client', () => {
    expect(only({ daysLate: [3] }, '2026-03-15')).toBe('They usually take 3 days and it has been 13. Good time to ask.')
    expect(only({ daysLate: [0] }, '2026-03-27')).toBe('They usually pay on time and it is 1 day late. Good time to ask.')
    expect(only({ guessDaysLate: 1 }, '2026-03-15')).toBe(
      'You said they take about 1 day and it has been 13. Good time to ask.',
    )
    expect(only({}, '2026-03-15')).toBe('It is 13 days late. Good time to ask.')
    expect(only({ daysLate: [1] }, '2026-03-27')).toBe('They usually pay today. A reminder now is probably early.')
    expect(only({ guessDaysLate: 7 }, '2026-03-27')).toBe(
      'You said they take about 7 days. Expect it around 3 April. A reminder now is probably early.',
    )
    expect(only({}, '2026-03-28')).toBe('Expect it today. A reminder now is probably early.')
    expect(only({}, '2026-04-10')).toBe('Not due until 10 April. You can wait.')
  })
})

describe('adding an invoice', () => {
  it('uses a saved client without asking how late they pay', () => {
    const { store } = open()
    type('Client', 'kavya studio')
    expect(askDays()).toBeNull()
    type('Amount, ₹', '5,000.50')
    type('Due date', '2026-04-10')
    expect(screen.getByText('Due 10 April, expected around 22 April.')).toBeTruthy()
    press('Add')
    expect(dataOf(store).clients).toHaveLength(4)
    expect(dataOf(store).invoices.at(-1)).toMatchObject({ clientId: 'kavya', amount: 5_000_50, dueOn: '2026-04-10' })
    expect(rows()).toHaveLength(5)
    expect(message().textContent).toBe('Kavya Studio added. Expect it around 22 April.')
    expect((screen.getByLabelText('Client') as HTMLInputElement).value).toBe('')
  })

  it('asks how late a new client usually pays, also without crypto.randomUUID', () => {
    // As in a browser that opened the page over Wi-Fi without https.
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) })
    const { store } = open()
    type('Client', 'Acme')
    type('How many days late do they usually pay?', '7')
    type('Amount, ₹', '2000')
    press('Add')
    const { clients, invoices } = dataOf(store)
    expect(clients.at(-1)).toMatchObject({ name: 'Acme', guessDaysLate: 7, daysLate: [] })
    expect(clients.at(-1)?.id).toMatch(/^[0-9a-f]{32}$/)
    expect(invoices.at(-1)).toMatchObject({ clientId: clients.at(-1)?.id, amount: 2_000_00, dueOn: '2026-03-28' })
    expect(savedSchema.safeParse(dataOf(store)).success).toBe(true)
  })

  it('shows an error beside each wrong field, adds nothing, and goes to the first one', () => {
    const { store } = open()
    type('Due date', '')
    expect(screen.queryByText('Enter a client name.')).toBeNull()
    press('Add')
    for (const [label, error] of [
      ['Client', 'Enter a client name.'],
      ['Amount, ₹', 'Enter an amount above zero.'],
      ['Due date', 'Choose a due date.'],
    ] as const) {
      const field = screen.getByLabelText(label)
      expect(document.getElementById(field.getAttribute('aria-describedby') ?? '')?.textContent).toBe(error)
      expect(field.getAttribute('aria-invalid')).toBe('true')
    }
    expect(document.activeElement).toBe(screen.getByLabelText('Client'))
    expect(dataOf(store)).toStrictEqual(sample)
    // Each error goes as soon as its field is right.
    type('Amount, ₹', '100')
    expect(screen.queryByText('Enter an amount above zero.')).toBeNull()
    expect(screen.getByText('Enter a client name.')).toBeTruthy()
  })
})

describe('untrusted names', () => {
  it('shows a name with HTML in it as plain text everywhere', () => {
    const name = '<img src=x onerror=alert(1)>'
    const { container } = open()
    type('Client', name)
    type('Amount, ₹', '2000')
    press('Add')
    expect(message().textContent).toContain(`${name} added.`)
    press(new RegExp(`^${name.replace(/[()]/g, '\\$&')}`))
    expect(cardTitle()).toBe(`Remind ${name}`)
    press(`They paid: ${name}, ₹2,000`)
    expect(cardTitle()).toBe(`${name} has paid`)
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('changes from somewhere else', () => {
  it('drops the message when the data changes', () => {
    const { store } = open()
    press('They paid: Northline Labs, ₹18,000')
    act(() => store.addTransaction({ name: 'Coffee', category: 'Food', amount: -100_00 }))
    expect(message().textContent).toBe('')
  })
})
