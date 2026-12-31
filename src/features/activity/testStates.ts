// Test data: saved demos that only Activity needs. The app never imports this file.
// Activity.test.tsx checks the words and numbers, and e2e/activity.spec.ts takes the pictures.
import type { LunexData, Transaction } from '../../lib/store/data'
import { sample } from '../../lib/store/sample'

const spent = (id: string, on: string, name: string, amount: number): Transaction => ({
  id,
  on,
  name,
  category: 'Shopping',
  amount,
})

export const activityStates = {
  // The sample, and two months from before its three month buttons. Amounts are rupees_paise.
  'older-months': {
    ...sample,
    transactions: [
      ...sample.transactions,
      spent('old-1', '2025-12-18', 'Desk lamp', -1_250_00),
      spent('old-2', '2025-12-04', 'Chair', -6_400_00),
      spent('old-3', '2025-09-10', 'Monitor', -11_000_00),
    ],
  },
} satisfies Record<string, LunexData>
