// Budget maths, kept out of the screen so it can be tested. Used by src/App.jsx.
// A cap is for one month, so only spending in the latest month of the data counts against it.
// That month comes from the dates themselves, never from the clock. Dates are YYYY-MM-DD.
export function budgetProgress(budgets, transactions) {
  const latestMonth = transactions.reduce((latest, item) => {
    const month = item.date.slice(0, 7)
    return month > latest ? month : latest
  }, '')
  const thisMonth = transactions.filter((item) => item.date.slice(0, 7) === latestMonth)

  return budgets.map((budget) => {
    const spent = thisMonth
      .filter((item) => item.type === 'expense' && item.category === budget.category)
      .reduce((sum, item) => sum + item.amount, 0)
    const progress = budget.limit ? Math.round((spent / budget.limit) * 100) : 0
    return { ...budget, spent, remaining: budget.limit - spent, progress }
  })
}
