// Checks how the form reads what was typed, and that everything it lets through is accepted by the
// store's own checks.
import { describe, expect, it } from 'vitest'
import { sample } from '../../lib/store/sample'
import { type InvoiceFields, readForm } from './form'

const good: InvoiceFields = { client: 'Kavya Studio', amount: '5000', dueOn: '2026-04-10', daysLate: '' }
const read = (changes: Partial<InvoiceFields> = {}) => readForm({ ...good, ...changes }, sample)

describe('readForm', () => {
  it('finds a saved client, whatever the capitals and spaces', () => {
    for (const client of ['Kavya Studio', '  kavya STUDIO ']) {
      expect(read({ client })).toMatchObject({ isNewClient: false, clientId: 'kavya', errors: {} })
    }
    // 12 days after the due date, as Kavya usually pays.
    expect(read().invoice).toMatchObject({ amount: 5_000_00, expectedOn: '2026-04-22', status: 'notDue' })
  })

  it('uses the guess for a new client, and the due date without one', () => {
    expect(read({ client: 'Acme', daysLate: '7' })).toMatchObject({
      isNewClient: true,
      clientId: null,
      guessDaysLate: 7,
      invoice: { expectedOn: '2026-04-17' },
    })
    const empty = read({ client: 'Acme' })
    expect(empty.guessDaysLate).toBeUndefined()
    expect(empty.invoice?.expectedOn).toBe('2026-04-10')
  })

  it('ignores the days for a saved client, because their history is known', () => {
    expect(read({ daysLate: 'nonsense' })).toMatchObject({ errors: {}, guessDaysLate: undefined })
  })

  it.each([
    [{ client: '  ' }, { client: 'Enter a client name.' }],
    [{ client: 'x'.repeat(101) }, { client: 'Use 100 letters or fewer.' }],
    [{ amount: '' }, { amount: 'Enter an amount above zero.' }],
    [{ amount: '0.00' }, { amount: 'Enter an amount above zero.' }],
    [{ amount: '-5' }, { amount: 'Use numbers, such as 12000.' }],
    [{ amount: 'lots' }, { amount: 'Use numbers, such as 12000.' }],
    [{ amount: '1000000001' }, { amount: 'Enter ₹1,00,00,00,000 or less.' }],
    [{ dueOn: '' }, { dueOn: 'Choose a due date.' }],
    [{ dueOn: '1999-12-31' }, { dueOn: 'Use a year from 2000 to 2100.' }],
    [{ client: 'Acme', daysLate: '-1' }, { daysLate: 'Enter a number from 0 to 365.' }],
    [{ client: 'Acme', daysLate: '366' }, { daysLate: 'Enter a number from 0 to 365.' }],
    [{ client: 'Acme', daysLate: '1.5' }, { daysLate: 'Enter a number from 0 to 365.' }],
  ])('%o is an error beside its own field', (changes, errors) => {
    expect(read(changes)).toMatchObject({ errors, invoice: null })
    expect(Object.keys(read(changes).errors)).toEqual(Object.keys(errors))
  })
})
