// @vitest-environment jsdom
// Checks the sums on Activity, its filters, its empty states and the form, and that adding spending
// changes Today. How it looks is checked in a real browser by e2e/activity.spec.ts.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../app/AppRoutes'
import expected from '../../lib/money/fixtures/expected.json'
import type { LunexData } from '../../lib/store/data'
import { DEMO_KEY, DemoStore } from '../../lib/store/DemoStore'
import { sample } from '../../lib/store/sample'
import { LunexProvider } from '../../lib/store/useLunex'
import { testStates } from '../today/testStates'
import { readSpending, spendingCategories } from './form'
import { activityStates } from './testStates'
import { matching, monthTotals, olderMonths, recentMonths } from './words'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

// ---- Helpers ----

function open(data: LunexData = sample) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(data))
  const store = new DemoStore()
  store.load()
  expect(store.getSnapshot().wasDamaged).toBe(false)
  render(
    <LunexProvider store={store}>
      <MemoryRouter initialEntries={['/activity']}>
        <AppRoutes />
      </MemoryRouter>
    </LunexProvider>,
  )
  return store
}

const title = () => screen.getByRole('heading', { level: 1 }).textContent
// The floating message's words, without its Undo button.
const said = () => screen.getByRole('status').querySelector('p')?.textContent
const list = () => within(screen.getByRole('region', { name: 'Transactions' }))
const names = () => list().queryAllByRole('rowheader').map((cell) => cell.textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

function add(name: string, amount: string) {
  type('What was it?', name)
  type('Amount, ₹', amount)
  press('Add to March')
}

// ---- The screen ----

describe('Activity', () => {
  it('shows what was spent in March, what came in and what was kept', () => {
    open()
    expect(title()).toBe('Spent in March ₹24,098')
    expect(screen.getByText('₹37,000 came in, ₹12,902 kept')).toBeTruthy()
    expect(names()).toHaveLength(11)
    expect(names().slice(0, 3)).toEqual(['Groceries', 'Streaming Bundle', 'Mehta & Co'])
  })

  it('switches between the last three months', () => {
    open()
    press('Feb')
    expect(title()).toBe('Spent in February ₹21,220')
    expect(screen.getByText('₹38,000 came in, ₹16,780 kept')).toBeTruthy()
    expect(names()).toHaveLength(7)
    press('Jan')
    expect(title()).toBe('Spent in January ₹21,500')
    expect(names()).toHaveLength(7)
  })

  it('filters money in and money out without changing the month totals', () => {
    open()
    press('Money in')
    expect(names()).toEqual(['Mehta & Co', 'Kavya Studio'])
    expect(list().getByText('+₹15,000')).toBeTruthy()
    press('Money out')
    expect(names()).toHaveLength(9)
    expect(title()).toBe('Spent in March ₹24,098')
    press('All')
    expect(names()).toHaveLength(11)
  })

  it('searches names and categories', () => {
    open()
    type('Search transactions', '  RENT ')
    expect(names()).toEqual(['Rent'])
    type('Search transactions', 'utilities')
    expect(names()).toEqual(['Electricity', 'Internet'])
  })

  it('says when nothing matches', () => {
    open()
    type('Search transactions', 'zebra')
    expect(names()).toEqual([])
    expect(list().getByText('Nothing matches.').textContent).toBe('Nothing matches. Try another word or month.')
  })

  it('says when a month has nothing in it', () => {
    open({ ...sample, transactions: sample.transactions.filter(({ on }) => !on.startsWith('2026-02')) })
    press('Feb')
    expect(title()).toBe('Spent in February ₹0')
    expect(list().getByText('Nothing in February yet.')).toBeTruthy()
  })

  it('says when there is nothing at all', () => {
    open(testStates['new-account'])
    expect(title()).toBe('Spent in March ₹0')
    expect(screen.getByText('₹0 came in, ₹0 kept')).toBeTruthy()
    expect(list().getByText('Nothing has come in or gone out yet.')).toBeTruthy()
  })
})

describe('adding spending', () => {
  it('takes the money from the bank, so Today and the moon change', () => {
    const store = open()
    add('Laptop repair', '12,000')

    expect(store.getSnapshot().data.cash).toBe(sample.cash - 12_000_00)
    expect(store.getSnapshot().data.transactions[0]).toMatchObject({
      on: sample.today,
      name: 'Laptop repair',
      category: 'Food',
      amount: -12_000_00,
    })
    expect(title()).toBe('Spent in March ₹36,098')
    expect(names()[0]).toBe('Laptop repair')
    expect(said()).toBe('Laptop repair added. You have ₹6,000 to spend.')

    fireEvent.click(screen.getAllByRole('link', { name: 'Today' })[0] as HTMLElement)
    expect(title()).toBe('Left to spend until 9 April ₹6,000')
    expect(expected.summary.spent12000.safe).toBe(6_000_00)
    const moon = screen.getByRole('img').getAttribute('aria-label')
    expect(moon).toContain('Moon 9% bright. The bright part is ₹6,000 you can spend')
  })

  it('shows the new row whatever month, filter and search were chosen', () => {
    open()
    press('Jan')
    press('Money in')
    type('Search transactions', 'zebra')
    add('Coffee', '150.50')
    expect(title()).toBe('Spent in March ₹24,248.50')
    expect(names()[0]).toBe('Coffee')
    expect(screen.getByLabelText('Search transactions')).toHaveProperty('value', '')
    expect(screen.getByLabelText('What was it?')).toHaveProperty('value', '')
  })

  it('says when more is spent than the bank has', () => {
    open()
    add('Car', '40000')
    expect(said()).toBe('Car added. You are ₹22,000 short.')
  })

  it('saves nothing until there is a name and an amount, and points at what is wrong', () => {
    const store = open()
    const before = store.getSnapshot().data
    expect(screen.getByText('Enter a name and an amount above zero.')).toBeTruthy()

    press('Add to March')
    expect(document.activeElement).toBe(screen.getByLabelText('What was it?'))
    type('What was it?', 'Coffee')
    press('Add to March')
    expect(document.activeElement).toBe(screen.getByLabelText('Amount, ₹'))
    expect(screen.getByLabelText('Amount, ₹').getAttribute('aria-invalid')).toBe('true')
    type('Amount, ₹', 'ten')
    expect(screen.getByText('Use numbers, such as 12000.')).toBeTruthy()
    press('Add to March')
    expect(store.getSnapshot().data).toBe(before)
  })
})

describe('undoing spending', () => {
  const undoButton = () => screen.queryByRole('button', { name: 'Undo' })

  it('offers Undo after adding, and puts everything back', () => {
    const store = open()
    const before = store.getSnapshot().data
    add('Laptop repair', '12,000')
    expect(document.activeElement).toBe(undoButton())

    press('Undo')
    expect(store.getSnapshot().data).toStrictEqual(before)
    expect(title()).toBe('Spent in March ₹24,098')
    expect(names()).toHaveLength(11)
    expect(screen.getByRole('status').textContent).toBe('Laptop repair removed. You have ₹18,000 to spend.')
    expect(document.activeElement).toBe(screen.getByRole('status'))
    expect(undoButton()).toBeNull()
  })

  it('takes back only the latest, and drops Undo when the user goes on', () => {
    open()
    add('Coffee', '150')
    add('Tea', '50')
    press('Undo')
    expect(names()[0]).toBe('Coffee')
    add('Juice', '80')
    press('Jan')
    expect(undoButton()).toBeNull()
  })

  it('ignores the second press of a double click', () => {
    open()
    add('Coffee', '150')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }), { detail: 2 })
    expect(names()[0]).toBe('Coffee')
  })
})

describe('older months', () => {
  const older = () => screen.queryByRole('combobox', { name: 'Older months' })
  const choose = (month: string) => fireEvent.change(older() as HTMLElement, { target: { value: month } })
  const pressed = () =>
    within(screen.getByRole('group', { name: 'Month' }))
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-pressed') === 'true')

  it('has no list for the sample, which fits in the three buttons', () => {
    open()
    expect(older()).toBeNull()
  })

  it('lists the older months in the data, newest first, and shows the one chosen', () => {
    open(activityStates['older-months'])
    const options = [...(older() as HTMLSelectElement).options].map((option) => option.textContent)
    expect(options).toEqual(['Older', 'Dec 2025', 'Sep 2025'])
    expect(title()).toBe('Spent in March ₹24,098')

    choose('2025-12')
    expect(title()).toBe('Spent in December 2025 ₹7,650')
    expect(names()).toEqual(['Desk lamp', 'Chair'])
    expect(pressed()).toEqual([])
    choose('2025-09')
    expect(names()).toEqual(['Monitor'])

    press('Feb')
    expect(title()).toBe('Spent in February ₹21,220')
    expect(older()).toHaveProperty('value', '')
  })

  it('goes back to this month after adding spending', () => {
    open(activityStates['older-months'])
    choose('2025-12')
    add('Coffee', '150')
    expect(title()).toBe('Spent in March ₹24,248')
    expect(names()[0]).toBe('Coffee')
  })
})

// ---- The parts with no screen ----

describe('words and form', () => {
  it('finds the month buttons across a new year', () => {
    expect(recentMonths('2026-01-10')).toEqual(['2025-11', '2025-12', '2026-01'])
    expect(recentMonths('2026-03-31')).toEqual(['2026-01', '2026-02', '2026-03'])
  })

  it('finds only the months older than the buttons', () => {
    expect(olderMonths(sample.transactions, sample.today)).toEqual([])
    expect(olderMonths(activityStates['older-months'].transactions, sample.today)).toEqual(['2025-12', '2025-09'])
    // A month later, January is older than the buttons.
    expect(olderMonths(sample.transactions, '2026-04-01')).toEqual(['2026-01'])
  })

  it('keeps less than nothing when more went out than came in', () => {
    expect(monthTotals(matching(sample.transactions, 'out', 'rent'))).toEqual({
      spent: 42_000_00,
      came: 0,
      kept: -42_000_00,
    })
  })

  it('turns what was typed into money going out, in whole paise', () => {
    const read = (name: string, amount: string) => readSpending({ name, amount, category: 'Health' })
    expect(read(' Tea ', '₹0.29').spending).toEqual({ name: 'Tea', category: 'Health', amount: -29 })
    for (const amount of ['', '0', '-5', '1,5', '1.234', '10000000000']) {
      expect(read('Tea', amount)).toMatchObject({ spending: null, wrong: 'amount' })
    }
    expect(read('  ', '5')).toMatchObject({ spending: null, wrong: 'name' })
    expect(spendingCategories).not.toContain('Client')
  })
})
