// Test data: the saved demos Plan is checked with. The app never imports this file.
// Plan.test.tsx checks the words and buttons, and e2e/plan.spec.ts takes the pictures.
// All of them have the demo's "today", 28 March 2026. Amounts are written as rupees_paise.
import type { LunexData } from '../../lib/store/data'
import { sample } from '../../lib/store/sample'
import { testStates as todayStates } from '../today/testStates'

export const planStates = {
  sample,
  'over-94': { ...sample, cash: 2_00_000_00 },
  'no-money': { ...sample, cash: 0 },
  // Rent takes the last of it on 1 April, before Northline would pay on 5 April.
  'runs-out-first': { ...sample, cash: 12_000_00 },
  'no-bills': { ...sample, bills: [] },
  'new-account': todayStates['new-account'],
  // Northline is late with two invoices, and Mehta with one.
  'three-late': {
    ...sample,
    invoices: [
      ...sample.invoices,
      { id: 'inv-5', clientId: 'northline', amount: 7_250_50, dueOn: '2026-03-10', paidOn: null },
      { id: 'inv-6', clientId: 'mehta', amount: 3_500_00, dueOn: '2026-03-20', paidOn: null },
    ],
  },
  // The longest names: of a client, and of a bill due on the day the money runs out.
  'long-names': {
    ...todayStates['long-client-name'],
    bills: sample.bills.map((bill) =>
      bill.id === 'rent' ? { ...bill, name: 'Rent for the shared studio on the second floor of the old textile mill' } : bill,
    ),
  },
} satisfies Record<string, LunexData>

export type PlanState = keyof typeof planStates
