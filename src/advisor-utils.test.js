// Checks the advisor context and fallback text in src/advisor-utils.js against src/data.js.
// The advisor must agree with the Budgets tab, which uses src/budget-utils.js.
import { describe, expect, it } from 'vitest'
import { buildAdvisorContext, buildAdvisorUserPrompt, fallbackAdvisorCards } from './advisor-utils.js'
import { seedBudgets, seedTransactions } from './data.js'

const context = buildAdvisorContext({ transactions: seedTransactions, budgets: seedBudgets, goal: 4000 })

describe('buildAdvisorContext', () => {
  it('compares one month of spending with each monthly cap', () => {
    expect(context.categorySpend.find((row) => row.category === 'Housing'))
      .toEqual({ category: 'Housing', limit: 1800, spent: 1650, overBy: 0, remaining: 150 })
    expect(context.categorySpend.filter((row) => row.overBy > 0)).toEqual([])
  })

  it('says which month categorySpend covers', () => {
    expect(context.budgetMonth).toBe('2026-03')
  })
})

describe('buildAdvisorUserPrompt', () => {
  it('tells the AI what each set of numbers covers', () => {
    const prompt = buildAdvisorUserPrompt(context, 'Where should I cut?')

    expect(prompt).toContain('categorySpend covers 2026-03 only')
    expect(prompt).toContain('income, expenses and balance cover all the data')
  })
})

describe('fallbackAdvisorCards', () => {
  const cards = fallbackAdvisorCards(context)

  it('reports the same percentage as the Budgets tab', () => {
    expect(cards.budgetSuggestion).toContain('Housing used 92% of its budget')
    expect(JSON.stringify(cards)).not.toContain('183%')
    expect(JSON.stringify(cards)).not.toContain('$3,300')
  })

  it('names the month wherever it gives a category amount', () => {
    const texts = [
      cards.budgetSuggestion,
      cards.cutSuggestion,
      cards.monthlyReport.watchlist,
      ...Object.values(cards.budgetPlans).flat().map((plan) => plan.reason),
    ]

    for (const text of texts) expect(text).toContain('March 2026')
  })

  it('still works with no transactions', () => {
    const empty = buildAdvisorContext({ transactions: [], budgets: seedBudgets, goal: 4000 })

    expect(empty.budgetMonth).toBe('')
    expect(() => fallbackAdvisorCards(empty)).not.toThrow()
  })
})
