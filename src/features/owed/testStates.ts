// Test data: the saved demos Owed is checked with. The app never imports this file.
// Owed.test.tsx checks the words and buttons, and e2e/owed.spec.ts takes the pictures.
// All of them have the demo's "today", 28 March 2026. Amounts are written as rupees_paise.
import type { LunexData } from '../../lib/store/data'
import { sample } from '../../lib/store/sample'
import { testStates as todayStates } from '../today/testStates'

// Eight more after the sample's four: some to chase, some too early, some not due.
const more: [clientId: string, amount: number, dueOn: string][] = [
  ['mehta', 3_500_00, '2026-03-20'],
  ['northline', 7_250_50, '2026-03-27'],
  ['kavya', 11_000_00, '2026-03-19'],
  ['orbit', 1_20_000_00, '2026-03-25'],
  ['mehta', 900_00, '2026-04-02'],
  ['northline', 45_000_00, '2026-04-15'],
  ['kavya', 16_000_00, '2026-05-01'],
  ['orbit', 2_400_00, '2026-05-30'],
]

export const owedStates = {
  sample,
  'all-paid': todayStates['everyone-paid'],
  'nobody-owes-you': todayStates['nobody-owes'],
  '12-invoices': {
    ...sample,
    invoices: [
      ...sample.invoices,
      ...more.map(([clientId, amount, dueOn], n) => ({ id: `inv-${n + 5}`, clientId, amount, dueOn, paidOn: null })),
    ],
  },
  'long-name': todayStates['long-client-name'],
} satisfies Record<string, LunexData>

export type OwedState = keyof typeof owedStates
