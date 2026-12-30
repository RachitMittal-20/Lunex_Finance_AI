// The sample freelancer that every demo starts from. DemoStore.ts loads it.
// Clients, invoices and amounts are the same as src/lib/money/fixtures/sample-data.json, and
// store.test.tsx checks that the summary still matches expected.json. Transactions are the tx list
// from the MoonActivity mockup, in paise.
// Amounts are written as rupees_paise: 14_000_00 is ₹14,000.
import type { Category, LunexData, Transaction } from './data'

/** "Today" in the demo never moves, so its numbers never drift. */
export const DEMO_TODAY = '2026-03-28'

// Every bill that came before today is paid.
const paidUntil = '2026-03-27'

const history: [on: string, name: string, category: Category, amount: number][] = [
  ['2026-03-27', 'Groceries', 'Food', -1_850_00],
  ['2026-03-25', 'Streaming Bundle', 'Entertainment', -649_00],
  ['2026-03-24', 'Mehta & Co', 'Client', 15_000_00],
  ['2026-03-22', 'Electricity', 'Utilities', -1_240_00],
  ['2026-03-21', 'Cabs', 'Transport', -720_00],
  ['2026-03-18', 'Pharmacy', 'Health', -560_00],
  ['2026-03-16', 'Headphones', 'Shopping', -2_999_00],
  ['2026-03-14', 'Client Lunch', 'Food', -1_180_00],
  ['2026-03-11', 'Kavya Studio', 'Client', 22_000_00],
  ['2026-03-03', 'Internet', 'Utilities', -900_00],
  ['2026-03-01', 'Rent', 'Housing', -14_000_00],
  ['2026-02-24', 'Northline Labs', 'Client', 18_000_00],
  ['2026-02-17', 'Weekend Trip', 'Entertainment', -4_200_00],
  ['2026-02-15', 'Supermarket', 'Food', -1_640_00],
  ['2026-02-12', 'Cabs', 'Transport', -480_00],
  ['2026-02-09', 'Kavya Studio', 'Client', 20_000_00],
  ['2026-02-03', 'Internet', 'Utilities', -900_00],
  ['2026-02-01', 'Rent', 'Housing', -14_000_00],
  ['2026-01-26', 'Keyboard', 'Shopping', -3_400_00],
  ['2026-01-20', 'Mehta & Co', 'Client', 9_000_00],
  ['2026-01-19', 'Health Checkup', 'Health', -1_500_00],
  ['2026-01-15', 'Groceries', 'Food', -1_700_00],
  ['2026-01-12', 'Kavya Studio', 'Client', 16_000_00],
  ['2026-01-03', 'Internet', 'Utilities', -900_00],
  ['2026-01-01', 'Rent', 'Housing', -14_000_00],
]

const transactions = history.map(
  ([on, name, category, amount], index): Transaction => ({ id: `sample-${index + 1}`, on, name, category, amount }),
)

export const sample: LunexData = {
  today: DEMO_TODAY,
  cash: 42_300_00,
  buffer: 9_000_00,
  bills: [
    { id: 'rent', name: 'Rent', amount: 14_000_00, dayOfMonth: 1, paidUntil, category: 'Housing' },
    { id: 'internet', name: 'Internet', amount: 900_00, dayOfMonth: 3, paidUntil, category: 'Utilities' },
    { id: 'phone', name: 'Phone', amount: 400_00, dayOfMonth: 5, paidUntil, category: 'Utilities' },
    { id: 'electricity', name: 'Electricity', amount: 1_200_00, dayOfMonth: 22, paidUntil, category: 'Utilities' },
  ],
  clients: [
    { id: 'northline', name: 'Northline Labs', daysLate: [1, 3, 3, 6] },
    { id: 'kavya', name: 'Kavya Studio', daysLate: [10, 12, 12, 15] },
    { id: 'mehta', name: 'Mehta & Co', daysLate: [0, 0, 0, 1] },
    { id: 'orbit', name: 'Orbit Foods', daysLate: [], guessDaysLate: 7 },
  ],
  invoices: [
    { id: 'inv-1', clientId: 'northline', amount: 18_000_00, dueOn: '2026-03-15', paidOn: null },
    { id: 'inv-2', clientId: 'kavya', amount: 24_000_00, dueOn: '2026-03-28', paidOn: null },
    { id: 'inv-3', clientId: 'mehta', amount: 12_000_00, dueOn: '2026-04-10', paidOn: null },
    { id: 'inv-4', clientId: 'orbit', amount: 6_000_00, dueOn: '2026-04-20', paidOn: null },
  ],
  transactions,
  spending: { Food: 5_000_00, Transport: 1_500_00, Entertainment: 2_000_00, Shopping: 3_000_00 },
}
