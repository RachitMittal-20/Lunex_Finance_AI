// @vitest-environment jsdom
// Checks the numbers and words on Plan, and what its sliders, plans, boxes and Save do. How it
// looks, and dragging, are checked in a real browser by e2e/plan.spec.ts.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { summary } from '../../lib/money/engine'
import { formatDate } from '../../lib/money/formatDate'
import expected from '../../lib/money/fixtures/expected.json'
import { savedSchema, type LunexData, type Spending } from '../../lib/store/data'
import { DEMO_KEY, DemoStore } from '../../lib/store/DemoStore'
import { sample } from '../../lib/store/sample'
import { LunexProvider } from '../../lib/store/useLunex'
import { openInvoices } from '../owed/words'
import { Plan } from './Plan'
import { planStates, type PlanState } from './testStates'
import { careful, emergency, lastsWith, latePayment, perMonth, spendingChange } from './whatIf'
import { helpLine, runsOutLine, smallPrint } from './words'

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
  const { container } = render(
    <LunexProvider store={store}>
      <MemoryRouter>
        <Plan />
      </MemoryRouter>
    </LunexProvider>,
  )
  return { store, container }
}

const [rent] = sample.bills as [LunexData['bills'][number]]
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const tick = (name = 'Northline Labs pays by 5 April') => fireEvent.click(screen.getByRole('checkbox', { name }))
const title = () => screen.getByRole('heading', { level: 1 }).textContent ?? ''
const slide = (name: string, value: number) =>
  fireEvent.change(screen.getByRole('slider', { name }), { target: { value } })
const sliders = () => screen.getAllByRole('slider').map((slider) => slider.getAttribute('aria-valuetext'))
const save = () => screen.getByRole('button', { name: 'Save as my spending' }) as HTMLButtonElement
const spendingOf = (store: DemoStore) => store.getSnapshot().data.spending
const lines = (container: HTMLElement) =>
  ['shown', 'other'].map((name) => container.querySelector(`[data-line=${name}]`)?.getAttribute('d'))
const chaseOf = (data: LunexData) => openInvoices(summary(data)).filter(({ status }) => status === 'chase')

/** The sentence for these choices, without the screen. */
function help(data: LunexData, spending: Spending = data.spending, clientsPay = false, isTicked = false) {
  const chase = chaseOf(data)
  return helpLine(
    data,
    lastsWith(data, { spending: data.spending, clientsPay, late: [] }),
    spendingChange(data, spending, clientsPay),
    latePayment(data, isTicked ? chase : [], chase, clientsPay),
  )
}

// ---- The answer ----

describe('the days match expected.json', () => {
  const cases: Record<keyof typeof expected.runway, () => void> = {
    nobodyPays: () => {},
    clientsPayAsUsual: () => press('They pay as usual'),
    careful: () => press(/^Careful/),
    emergency: () => press(/^Emergency/),
    onlyNorthlinePays: () => tick(),
  }
  it.each(Object.entries(cases))('%s', (name, choose) => {
    const { lasts, runsOutOn } = expected.runway[name as keyof typeof cases]
    open()
    choose()
    expect(title()).toMatch(new RegExp(`lasts ${lasts} days$`))
    expect(screen.getByText(new RegExp(`^It runs out (on|around) ${formatDate(runsOutOn)}`))).toBeTruthy()
  })
})

it('names a bill only when one is due on the day the money runs out', () => {
  const line = (data: LunexData, spending = data.spending) =>
    runsOutLine(data, spending, lastsWith(data, { spending, clientsPay: false, late: [] }))
  expect(line(sample)).toBe('It runs out on 1 May, when Rent is due')
  expect(line(sample, careful)).toBe('It runs out around 7 May')
  const bill = (id: string, name: string) => ({ ...rent, id, name })
  const two = { ...sample, bills: [bill('a', 'Rent'), bill('b', 'Internet')], cash: 60_000_00 }
  expect(line(two)).toBe('It runs out on 1 May, when Rent and Internet are due')
  const three = { ...two, bills: [...two.bills, bill('c', 'Phone')], cash: 90_000_00 }
  expect(line(three)).toBe('It runs out on 1 May, when 3 bills are due')
  // An overdue bill leaves tomorrow, but it is not due tomorrow.
  const overdue = { ...sample, cash: 5_000_00, bills: [{ ...rent, paidUntil: '2026-02-28' }] }
  expect(line(overdue)).toBe('It runs out around 29 March')
})

describe('every state', () => {
  it.each(Object.entries(planStates) as [PlanState, LunexData][])('%s is data the store accepts', (_, data) => {
    expect({ ...savedSchema.parse(data), today: data.today }).toStrictEqual(data)
  })

  it.each([
    ['over-94', /lasts Over 94 days$/, 'You are covered past 30 June'],
    ['no-money', /lasts 0 days$/, 'Nothing in the bank. Short from 29 March'],
    ['new-account', /Nothing to plan yet$/, 'There is no money or spending to count yet'],
  ] as const)('%s says so', (state, heading, line) => {
    open(planStates[state])
    expect(title()).toMatch(heading)
    expect(screen.getByText(line)).toBeTruthy()
  })

  it('never writes NaN, Infinity or undefined', () => {
    for (const data of Object.values(planStates)) {
      const { container } = open(data)
      for (const choose of [() => {}, () => press('They pay as usual'), () => press(/^Emergency/)]) {
        choose()
        expect(container.innerHTML).not.toMatch(/NaN|Infinity|undefined/)
      }
      cleanup()
    }
  })
})

// ---- The chart ----

describe('the chart', () => {
  it('draws the other choice as the dotted line, and swaps the two', () => {
    const { container } = open()
    const [nobody, usual] = lines(container)
    expect(nobody).not.toBe(usual)
    expect(screen.getByText('Dotted: clients pay as usual')).toBeTruthy()
    press('They pay as usual')
    expect(lines(container)).toEqual([usual, nobody])
    expect(screen.getByText('Dotted: nobody pays')).toBeTruthy()
  })

  it('redraws at every step of a slider and keeps its scale', () => {
    const { container } = open()
    const seen = new Set([lines(container)[0]])
    for (const amount of [4_000_00, 2_000_00, 0]) {
      slide('Food', amount)
      seen.add(lines(container)[0])
    }
    expect(seen.size).toBe(4)
    // Every line starts at the same height, because today's cash did not change.
    expect(new Set([...seen].map((path) => path?.split(' L')[0])).size).toBe(1)
  })

  it('has a short text version', () => {
    open()
    const words = () => screen.getByRole('img', { name: /^Money in the bank/ }).getAttribute('aria-label')
    const start = 'Money in the bank from today to 30 June, starting at ₹42,300. '
    expect(words()).toBe(`${start}If nobody pays, it runs out on 1 May. If clients pay as usual, it runs out on 27 June.`)
    press('They pay as usual')
    expect(words()).toBe(`${start}If clients pay as usual, it runs out on 27 June. If nobody pays, it runs out on 1 May.`)
  })
})

// ---- What if ----

describe('the sentence', () => {
  it('compares the two choices of the sample', () => {
    const words = 'Spending ₹3,500 less a month adds 6 days. Getting Northline Labs to pay adds 31.'
    open()
    expect(screen.getByText(words)).toBeTruthy()
    press(/^Careful/)
    tick()
    expect(screen.getByText(words)).toBeTruthy()
  })

  it('follows the sliders, in both directions', () => {
    expect(help(sample, emergency)).toMatch(/^Spending ₹6,500 less a month adds 22 days\./)
    // ₹3,000 more still lasts until the rent on 1 May.
    expect(help(sample, { ...sample.spending, Food: 8_000_00 })).toMatch(/^Spending ₹3,000 more a month won’t take away a day\./)
    const all = { Food: 8_000_00, Transport: 8_000_00, Entertainment: 8_000_00, Shopping: 8_000_00 }
    expect(help(sample, all)).toMatch(/^Spending ₹20,500 more a month takes away \d+ days\./)
    // Moving money from one slider to another spends the same, so it shows the first quick plan.
    expect(help(sample, { ...sample.spending, Food: 6_000_00, Shopping: 2_000_00 })).toBe(help(sample))
  })

  it('compares with the next cheaper plan, and leaves the plans out when nothing is cheaper', () => {
    expect(help({ ...sample, spending: careful })).toMatch(/^Spending ₹3,000 less a month adds 16 days\./)
    expect(help({ ...sample, spending: emergency })).toMatch(/^Getting Northline Labs to pay adds \d+ days\.$/)
  })

  it('never claims an exact number past the days checked', () => {
    // 91 days now, and the first day not checked is day 95.
    expect(help(sample, sample.spending, true)).toBe(
      'Spending ₹3,500 less a month adds at least 4 days. Getting Northline Labs to pay adds at least 4.',
    )
    const rich = planStates['over-94']
    expect(help(rich)).toBe('Your money already lasts over 94 days.')
    const huge = { Food: 80_000_00, Transport: 0, Entertainment: 0, Shopping: 0 }
    expect(help(rich, huge)).toMatch(/^Spending ₹68,500 more a month brings it down to \d+ days\.$/)
  })

  it('says so when the money runs out before the payment arrives', () => {
    const less = 'Spending less won’t add a day by itself.'
    expect(help(planStates['no-money'])).toBe(
      `${less} You run out on 29 March, before Northline Labs would pay on 5 April.`,
    )
    expect(help(planStates['runs-out-first'])).toBe(
      `${less} You run out on 1 April, before Northline Labs would pay on 5 April.`,
    )
    const three = { ...planStates['three-late'], cash: 12_000_00 }
    expect(help(three, three.spending, false, true)).toBe(
      `${less} You run out on 1 April, before these 3 invoices would be paid on 5 April.`,
    )
  })

  it('names the amount when spending even less would add a day', () => {
    // ₹100 less changes nothing here, but spending nothing would.
    const line = help(sample, { ...sample.spending, Food: 4_900_00 })
    expect(line).toMatch(/^Spending ₹100 less a month won’t add a day by itself\. Getting Northline Labs to pay adds 31 days\.$/)
  })

  it('does not blame the date when a payment arrives in time but is too small', () => {
    const tiny = sample.invoices.map((invoice) => (invoice.id === 'inv-1' ? { ...invoice, amount: 1_00 } : invoice))
    expect(help({ ...sample, invoices: tiny })).toMatch(/Getting Northline Labs to pay won’t add a day by itself\.$/)
  })

  it('never says a payment or a cut makes no difference, however much is in the bank', () => {
    for (let cash = 0; cash <= 1_00_000_00; cash += 2_500_00) {
      for (const clientsPay of [false, true]) {
        for (const spending of [sample.spending, careful, emergency]) {
          const line = help({ ...sample, cash }, spending, clientsPay) ?? ''
          expect(line).not.toMatch(/no difference|adds (at least )?0|takes away 0|NaN/)
        }
      }
    }
  })

  it('says nothing at all for a new account', () => {
    expect(help(planStates['new-account'])).toBeNull()
  })

  it('uses the late invoice that helps most, or all the ticked ones', () => {
    const data = planStates['three-late']
    expect(chaseOf(data)).toHaveLength(3)
    expect(help(data)).toMatch(/Getting Northline Labs to pay adds 31\.$/)
    expect(help(data, data.spending, false, true)).toMatch(/Getting these 3 invoices paid adds \d+\.$/)
  })
})

describe('late clients', () => {
  it('has one box for each Chase now invoice, and tells two of one client apart', () => {
    open(planStates['three-late'])
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual([
      'Northline Labs pays its ₹7,250.50 by 5 April',
      'Northline Labs pays its ₹18,000 by 5 April',
      'Mehta & Co pays by 5 April',
    ])
    // Two invoices of one client are still one client.
    const [first, second, third] = screen.getAllByRole('checkbox') as [HTMLElement, HTMLElement, HTMLElement]
    fireEvent.click(first)
    fireEvent.click(second)
    expect(title()).toMatch(/^If only Northline Labs pays, your money lasts/)
    fireEvent.click(third)
    expect(title()).toMatch(/^If only 2 late clients pay, your money lasts/)
    press('They pay as usual')
    expect(title()).toMatch(/^If 2 late clients pay too, your money lasts/)
  })

  it('says who pays while one is ticked, and the switch says nobody else does', () => {
    open()
    const names = () =>
      within(screen.getByRole('group', { name: 'Who pays' }))
        .getAllByRole('button')
        .map((button) => button.textContent)
    expect(names()).toEqual(['Nobody pays', 'They pay as usual'])
    tick()
    expect(title()).toBe('If only Northline Labs pays, your money lasts  pays, money lasts 65 days')
    expect(names()).toEqual(['Nobody else pays', 'They pay as usual'])
    expect(screen.getByRole('img', { name: /If nobody else pays, it runs out on 1 June\./ })).toBeTruthy()
    press('They pay as usual')
    expect(title()).toMatch(/^If Northline Labs pays too, your money lasts/)
    expect(screen.getByText('Dotted: nobody else pays')).toBeTruthy()
    tick()
    expect(names()).toEqual(['Nobody pays', 'They pay as usual'])
    expect(screen.getByText('Dotted: nobody pays')).toBeTruthy()
  })

  it('has no boxes when nobody is late', () => {
    open(planStates['new-account'])
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('follows a payment made on another screen', () => {
    const { store } = open()
    tick()
    expect(title()).toMatch(/65 days$/)
    act(() => store.markPaid('inv-1'))
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(title()).toMatch(/^If nobody pays you/)
    act(() => store.payBill('rent'))
    expect(screen.getByText(/₹46,300 today/)).toBeTruthy()
  })
})

describe('trying and saving', () => {
  it('saves nothing until Save is pressed', () => {
    const { store } = open()
    const before = localStorage.getItem(DEMO_KEY)
    expect(save().disabled).toBe(true)
    slide('Food', 1_000_00)
    press(/^Careful/)
    press('They pay as usual')
    tick()
    expect(localStorage.getItem(DEMO_KEY)).toBe(before)
    expect(spendingOf(store)).toEqual(sample.spending)
    expect(save().disabled).toBe(false)
    press(/^Now/)
    expect(save().disabled).toBe(true)
  })

  it('saves, and Undo puts back the saved spending but keeps what was tried', () => {
    const { store } = open()
    press(/^Careful/)
    fireEvent.click(save())
    expect(spendingOf(store)).toEqual(careful)
    const message = within(screen.getByRole('status'))
    expect(message.getByText('Saved. Your spending is now ₹8,000 a month.')).toBeTruthy()
    expect(document.activeElement).toBe(message.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('button', { name: /^Now/ }).textContent).toBe('Now ₹8,000 a month')
    expect(save().disabled).toBe(true)

    press('Undo')
    expect(spendingOf(store)).toEqual(sample.spending)
    expect(sliders()).toEqual(['₹4,500', '₹1,200', '₹1,000', '₹1,300'])
    expect(save().disabled).toBe(false)
    expect(screen.getByRole('status').textContent).toBe('Undone. Your spending is ₹11,500 a month again.')
  })

  it('ends the message when a slider moves', () => {
    open()
    press(/^Careful/)
    fireEvent.click(save())
    slide('Food', 0)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('has the three plans of the mockup', () => {
    expect([sample.spending, careful, emergency].map(perMonth)).toEqual([11_500_00, 8_000_00, 5_000_00])
  })
})

it('says on which date each bill leaves', () => {
  expect(smallPrint(sample, chaseOf(sample))).toBe(
    'Bills leave on their own dates each month: Rent on the 1st, Internet on the 3rd, Phone on the 5th and ' +
      'Electricity on the 22nd. Late clients aren’t counted until they pay.',
  )
  const days = [31, 13, 2].map((dayOfMonth) => ({ ...rent, dayOfMonth }))
  expect(smallPrint({ ...sample, bills: days }, [])).toBe(
    'Bills leave on their own dates each month: Rent on the 2nd, Rent on the 13th and Rent on the 31st or the last day.',
  )
  expect(smallPrint(planStates['no-bills'], [])).toBe('There are no bills to count.')
})
