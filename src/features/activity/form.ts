// Reads the "Add spending" form. AddSpending.tsx shows it. Pure: it turns what was typed into a
// transaction the store accepts, or into one short sentence about what is wrong.
import { formatRupees } from '../../lib/money/formatRupees'
import { parseRupees } from '../../lib/money/parseRupees'
import { categories, type Category, MAX_AMOUNT } from '../../lib/store/data'
import type { NewTransaction } from '../../lib/store/LunexStore'

/** "Client" is money coming in, so it is not something you spend on. */
export const spendingCategories = categories.filter((category) => category !== 'Client')

/** Exactly what is in the boxes. */
export interface SpendingFields {
  name: string
  amount: string
  category: Category
}

export interface SpendingReading {
  /** What to save, or null while something is wrong. Money out, so the amount is negative. */
  spending: NewTransaction | null
  /** The box to point at, or null. */
  wrong: 'name' | 'amount' | null
  /** Empty when nothing is wrong. */
  problem: string
}

const MISSING = 'Enter a name and an amount above zero.'

export function readSpending(fields: SpendingFields): SpendingReading {
  const fail = (wrong: 'name' | 'amount', problem: string) => ({ spending: null, wrong, problem })
  const name = fields.name.trim()
  const amount = parseRupees(fields.amount)

  if (fields.amount.trim() && amount === null) return fail('amount', 'Use numbers, such as 12000.')
  if (amount !== null && amount > MAX_AMOUNT) return fail('amount', `Enter ${formatRupees(MAX_AMOUNT)} or less.`)
  if (!name) return fail('name', MISSING)
  if (!amount) return fail('amount', MISSING)
  return { spending: { name, category: fields.category, amount: -amount }, wrong: null, problem: '' }
}
