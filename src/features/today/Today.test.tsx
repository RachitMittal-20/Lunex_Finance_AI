// @vitest-environment jsdom
// Checks the words and numbers on Today in every state, and what its buttons do. How it looks is
// checked in a real browser by e2e/today.spec.ts.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { summary } from '../../lib/money/engine'
import type { LunexData } from '../../lib/store/data'
import { savedSchema } from '../../lib/store/data'
import { DEMO_KEY, DemoStore } from '../../lib/store/DemoStore'
import { sample } from '../../lib/store/sample'
import { LunexProvider } from '../../lib/store/useLunex'
import { testStates, type TestState } from './testStates'
import { Today } from './Today'
import { changedLine, chaseCard, mostOverdue, nextLine, perDayLine, working } from './words'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

function open(data: LunexData = sample) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(data))
  const store = new DemoStore()
  store.load()
  expect(store.getSnapshot().wasDamaged).toBe(false)
  const { container } = render(
    <LunexProvider store={store}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </LunexProvider>,
  )
  return { store, container }
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const chase = () => within(screen.getAllByRole('region')[0] as HTMLElement)
// Wait for the big number to finish moving.
const settle = () => act(() => new Promise((done) => setTimeout(done, 700)))

/** The rows of "How is this worked out?" as [words, amount]. */
function maths(container: HTMLElement) {
  press('How is this worked out?')
  return [...container.querySelectorAll('dl > div')].map((row) => [
    row.querySelector('dt')?.textContent,
    row.querySelector('dd')?.textContent,
  ])
}

const all = Object.entries(testStates) as [TestState, LunexData][]
const read = (name: TestState) => [testStates[name], summary(testStates[name])] as const

describe('every state', () => {
  it.each(all)('%s is data the store accepts', (_, data) => {
    expect({ ...savedSchema.parse(data), today: data.today }).toStrictEqual(data)
  })

  it.each(all)('%s: the lines add up to the amount shown', (_, data) => {
    const numbers = summary(data)
    const { lines, total } = working(data, numbers)
    const sum = lines.reduce((so, { amount }) => so + amount, 0)
    expect(sum).toBe(numbers.safe - numbers.shortBy)
    expect(total.amount).toBe(Math.abs(sum))
    expect(lines.some(({ key }) => key === 'held')).toBe(numbers.heldForLater > 0)
  })

  it.each([
    ['sample', 'Left to spend until 9 April ₹18,000', 'About ₹1,500 a day', 'Northline Labs is 13 days late'],
    ['northline-paid', 'Left to spend until 9 April ₹36,000', 'About ₹3,000 a day', 'Nobody is late'],
    ['everyone-paid', 'Left to spend, with nothing owed ₹76,800', 'About ₹2,560 a day for 30 days', 'Every client has paid'],
    ['money-short', 'Left to spend until 9 April ₹0', 'You are ₹4,300 short for bills and buffer.', 'Northline Labs is 13 days late'],
    ['kept-for-later', 'Left to spend until 30 March ₹20,000', 'About ₹10,000 a day', 'Northline Labs is 13 days late'],
    ['nobody-owes', 'Left to spend, with nothing owed ₹16,800', 'About ₹560 a day for 30 days', 'Nobody owes you yet'],
    ['new-account', 'Left to spend ₹0', 'Add a client to get started.', 'Nobody owes you yet'],
  ] as const)('%s says the right thing', (name, title, line, card) => {
    open(testStates[name])
    expect(heading()).toBe(title)
    expect(screen.getByText(line)).toBeTruthy()
    expect(screen.getByRole('heading', { name: card })).toBeTruthy()
  })
})

describe('how it is worked out', () => {
  it('lists cash, each unpaid bill with its date, and the buffer', () => {
    const { container } = open()
    expect(maths(container)).toEqual([
      ['In the bank', '₹42,300'],
      ['Rent, 1 April', '−₹14,000'],
      ['Internet, 3 April', '−₹900'],
      ['Phone, 5 April', '−₹400'],
      ['Safety buffer', '−₹9,000'],
      ['Left to spend', '₹18,000'],
    ])
    press('Hide the maths')
    expect(screen.getByRole('button', { name: 'How is this worked out?' }).getAttribute('aria-expanded')).toBe('false')
  })

  it('shows the shortfall when money is short', () => {
    expect(maths(open(testStates['money-short']).container).at(-1)).toEqual(['Short by', '₹4,300'])
  })

  it('shows money kept for later bills only when there is some', () => {
    expect(maths(open(testStates['kept-for-later']).container)).toEqual([
      ['In the bank', '₹42,300'],
      ['Safety buffer', '−₹9,000'],
      ['Kept for later bills', '−₹13,300'],
      ['Left to spend', '₹20,000'],
    ])
  })

  it('shows both dates of a bill that is overdue and due again', () => {
    const rows = maths(open(testStates['overdue-bill']).container)
    expect(rows.slice(1, 3)).toEqual([
      ['Rent, 1 March', '−₹14,000'],
      ['Rent, 1 April', '−₹14,000'],
    ])
  })
})

describe('a client paying', () => {
  it('says what changed, gives an Undo with the keyboard on it, and goes back exactly', async () => {
    const { store, container } = open()
    press('They paid')
    const line = screen.getByText('Northline Labs paid. You have ₹36,000 to spend.')
    expect(line.closest('[aria-live="polite"]')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }))
    await settle()
    expect(heading()).toBe('Left to spend until 9 April ₹36,000')
    expect(container.textContent).toContain('₹36,000 ready₹42,000 owed')

    press('Undo')
    expect(store.getSnapshot().data).toStrictEqual(sample)
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(screen.getByText('Undone. You have ₹18,000 to spend.').closest('[aria-live="polite"]')).toBeTruthy()
    await settle()
    expect(heading()).toBe('Left to spend until 9 April ₹18,000')
  })

  it('keeps Undo while nothing else changes, and drops it at the next change', () => {
    const { store } = open()
    press('They paid')
    press('How is this worked out?')
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
    act(() => store.addTransaction({ name: 'Coffee', category: 'Food', amount: -100_00 }))
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('moves the number straight to the end with reduced motion', async () => {
    const seen: (string | null)[] = []
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)
    open()
    const watch = new MutationObserver(() => seen.push(heading()))
    watch.observe(screen.getByRole('heading', { level: 1 }), { subtree: true, childList: true, characterData: true })
    press('They paid')
    await settle()
    watch.disconnect()
    expect([...new Set(seen)]).toEqual(['Left to spend until 9 April ₹36,000'])
  })
})

describe('a bill that is due', () => {
  it('is not asked about before its day', () => {
    open()
    expect(screen.queryByText(/left your account/)).toBeNull()
  })

  it.each([
    ['bill-due-today', '₹14,000, due today'],
    ['overdue-bill', '₹14,000, due on 1 March'],
  ] as const)('%s: asks, pays it and can undo', (name, detail) => {
    const { store } = open(testStates[name])
    const before = store.getSnapshot().data
    const { safe } = summary(before)
    expect(screen.getByText(/Has Rent left your account\?/).textContent).toContain(detail)
    press('Yes, it’s paid')
    expect(store.getSnapshot().data.cash).toBe(before.cash - 14_000_00)
    expect(summary(store.getSnapshot().data).safe).toBe(safe)
    expect(screen.queryByText(/left your account/)).toBeNull()
    expect(screen.getByText(/^Rent is paid\. You still have ₹[\d,]+ to spend\.$/)).toBeTruthy()
    press('Undo')
    expect(store.getSnapshot().data).toStrictEqual(before)
    expect(screen.getByText(/Has Rent left your account\?/)).toBeTruthy()
  })
})

describe('who to chase', () => {
  it('opens Owed at the right invoice', () => {
    open()
    expect(screen.getByRole('link', { name: 'Draft reminder' }).getAttribute('href')).toBe('/owed?invoice=inv-1')
    expect(chase().getByText('They usually take 3 days. This is a good time to ask.')).toBeTruthy()
  })

  it('comes before "Next money in" on the page, so phones show its buttons first', () => {
    open()
    const [card] = screen.getAllByText('Next money in')
    const button = screen.getByRole('button', { name: 'They paid' })
    expect(card && button.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('puts the most overdue client first, and those who are only as late as usual last', () => {
    const invoices = [
      { id: 'a', clientId: 'kavya', amount: 1_000_00, dueOn: '2026-03-18', paidOn: null }, // 10 late, usual 12
      { id: 'b', clientId: 'mehta', amount: 1_000_00, dueOn: '2026-03-23', paidOn: null }, // 5 late, usual 0
      { id: 'c', clientId: 'northline', amount: 1_000_00, dueOn: '2026-03-20', paidOn: null }, // 8 late, usual 3
    ]
    const order = []
    for (let left = invoices; left.length; ) {
      const first = mostOverdue(summary({ ...sample, invoices: left }))
      order.push(first?.id)
      left = left.filter(({ id }) => id !== first?.id)
    }
    expect(order).toEqual(['c', 'b', 'a'])
    const [early] = invoices
    const data = { ...sample, invoices: early ? [early] : [] }
    expect(chaseCard(data, summary(data))).toMatchObject({
      label: 'Too early to chase',
      title: 'Kavya Studio is 10 days late',
      body: 'They usually take 12 days. Expect it around 30 March.',
    })
  })

  it('shows a client name as plain text, never as HTML', () => {
    const name = '<img src=x onerror=alert(1)>'
    const { container } = open({ ...sample, clients: sample.clients.map((client) => ({ ...client, name })) })
    expect(chase().getByRole('heading').textContent).toBe(`${name} is 13 days late`)
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('sentences', () => {
  const only = (client: Partial<LunexData['clients'][number]>, dueOn: string) => {
    const data = {
      ...sample,
      clients: [{ id: 'c', name: 'Acme', daysLate: [], ...client }],
      invoices: [{ id: 'i', clientId: 'c', amount: 5_000_00, dueOn, paidOn: null }],
    }
    return [data, summary(data)] as const
  }

  it('says when the next payment should come, whatever we know about the client', () => {
    expect(nextLine(...read('sample'))).toBe(
      'Kavya Studio usually pays about 12 days late, so ₹24,000 should arrive around 9 April.',
    )
    expect(nextLine(...only({ daysLate: [0] }, '2026-04-10'))).toBe(
      'Acme usually pays on time, so ₹5,000 should arrive around 10 April.',
    )
    expect(nextLine(...only({ daysLate: [1] }, '2026-03-27'))).toBe(
      'Acme usually pays about 1 day late, so ₹5,000 should arrive today.',
    )
    expect(nextLine(...only({ guessDaysLate: 7 }, '2026-04-10'))).toBe(
      'You said Acme pays about 7 days late, so ₹5,000 should arrive around 17 April.',
    )
    expect(nextLine(...only({}, '2026-04-10'))).toBe('Acme is new, so we expect ₹5,000 on the due date, 10 April.')
    expect(nextLine(...only({}, '2026-03-01'))).toBe(
      'There is no clear date. Everyone who owes you is later than usual.',
    )
    expect(nextLine(...read('everyone-paid'))).toBe('Every client has paid.')
    expect(nextLine(...read('new-account'))).toBe('Nobody owes you yet.')
  })

  it('still says how much is short after someone pays', () => {
    expect(changedLine({ kind: 'client', id: 'x', name: 'Acme' }, false, summary(testStates['money-short']))).toBe(
      'Acme paid. You are still ₹4,300 short.',
    )
  })

  it('does not say ₹0 a day when there is a little left, or nothing', () => {
    const left = (cash: number) => {
      const data = { ...sample, cash }
      return perDayLine(data, summary(data))
    }
    expect(left(24_305_00)).toBe('Less than ₹1 a day')
    expect(left(24_300_00)).toBe('All of it is set aside for bills and buffer.')
  })
})

describe('the end of the page', () => {
  it('asks before it resets the demo', () => {
    const { store } = open()
    press('They paid')
    press('Reset demo')
    press('Cancel')
    expect(summary(store.getSnapshot().data).safe).toBe(36_000_00)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reset demo' }))
    press('Reset demo')
    expect(screen.getByText('Start again from the sample? Your changes will be lost.')).toBeTruthy()
    press('Yes, reset')
    expect(store.getSnapshot().data).toBe(sample)
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(screen.getByText('This is sample data. The demo was reset.')).toBeTruthy()
  })
})
