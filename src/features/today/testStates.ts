// Test data: one saved demo for every state Today can be in. The app never imports this file.
// Today.test.tsx checks the words and numbers, and e2e/today.spec.ts takes the pictures.
// All of them have the demo's "today", 28 March 2026. Amounts are written as rupees_paise.
import { markPaid } from '../../lib/store/changes'
import type { LunexData } from '../../lib/store/data'
import { sample } from '../../lib/store/sample'

const withRent = (changes: Partial<LunexData['bills'][number]>) =>
  sample.bills.map((bill) => (bill.id === 'rent' ? { ...bill, ...changes } : bill))

const monthly = (id: string, name: string, amount: number, dayOfMonth: number): LunexData['bills'][number] => ({
  id,
  name,
  amount,
  dayOfMonth,
  paidUntil: '2026-03-27',
  category: 'Utilities',
})

export const testStates = {
  sample,

  'northline-paid': markPaid(sample, 'inv-1'),

  'everyone-paid': sample.invoices.reduce((data, { id }) => markPaid(data, id), sample),

  // The same as the lowCash case in expected.json.
  'money-short': { ...sample, cash: 20_000_00 },

  'bill-due-today': { ...sample, bills: withRent({ dayOfMonth: 28 }) },

  // March rent was never marked paid, so its money is still in the bank.
  'overdue-bill': {
    ...sample,
    cash: sample.cash + 14_000_00,
    bills: withRent({ paidUntil: '2026-02-28' }),
    transactions: sample.transactions.filter(({ on, name }) => !(on === '2026-03-01' && name === 'Rent')),
  },

  // A small payment comes on 30 March, and most of the rent on 1 April has to come from the bank.
  'kept-for-later': {
    ...sample,
    invoices: [
      ...sample.invoices,
      { id: 'inv-5', clientId: 'mehta', amount: 2_000_00, dueOn: '2026-03-30', paidOn: null },
    ],
  },

  // Six different things between 1 and 6 April, and nothing else on the timeline.
  'six-close': {
    ...sample,
    bills: [
      monthly('rent', 'Rent', 14_000_00, 1),
      monthly('internet', 'Internet', 900_00, 2),
      monthly('phone', 'Phone', 400_00, 4),
      monthly('electricity', 'Electricity', 1_200_00, 5),
    ],
    invoices: [
      { id: 'inv-1', clientId: 'northline', amount: 18_000_00, dueOn: '2026-03-15', paidOn: null },
      { id: 'inv-2', clientId: 'kavya', amount: 24_000_00, dueOn: '2026-03-22', paidOn: null },
      { id: 'inv-3', clientId: 'mehta', amount: 12_000_00, dueOn: '2026-04-06', paidOn: null },
    ],
  },

  // One long name made of words, and one with nowhere to break.
  'long-client-name': {
    ...sample,
    clients: sample.clients.map((client) => {
      if (client.id === 'northline') {
        return { ...client, name: 'Northline Laboratories and Partners Private Limited, Design and Engineering Division' }
      }
      return client.id === 'kavya' ? { ...client, name: 'KavyaStudioPhotographyAndFilmProductionHouse' } : client
    }),
  },

  'nobody-owes': { ...sample, clients: [], invoices: [] },

  'new-account': {
    ...sample,
    cash: 0,
    buffer: 0,
    bills: [],
    clients: [],
    invoices: [],
    transactions: [],
    spending: { Food: 0, Transport: 0, Entertainment: 0, Shopping: 0 },
  },
} satisfies Record<string, LunexData>

export type TestState = keyof typeof testStates
