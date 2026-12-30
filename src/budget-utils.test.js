// Checks the budget maths in src/budget-utils.js against the sample data in src/data.js.
import { describe, expect, it } from 'vitest'
import { budgetProgress } from './budget-utils.js'
import { seedBudgets, seedTransactions } from './data.js'

const spentByCategory = (rows) => Object.fromEntries(rows.map((row) => [row.category, row.spent]))

describe('budgetProgress', () => {
  it('counts only the latest month in the data (March)', () => {
    const rows = budgetProgress(seedBudgets, seedTransactions)

    expect(spentByCategory(rows)).toEqual({
      Housing: 1650,
      Food: 342,
      Transport: 86,
      Entertainment: 42,
      Utilities: 124,
      Shopping: 180,
    })
    expect(rows.find((row) => row.category === 'Housing')).toMatchObject({ limit: 1800, remaining: 150, progress: 92 })
    expect(rows.filter((row) => row.spent > row.limit)).toEqual([])
  })

  it('finds the latest month whatever order the transactions are in', () => {
    const rows = budgetProgress(seedBudgets, [...seedTransactions].reverse())

    expect(spentByCategory(rows).Housing).toBe(1650)
  })

  it('shows nothing spent when there are no transactions', () => {
    expect(budgetProgress(seedBudgets, []).every((row) => row.spent === 0)).toBe(true)
  })
})
