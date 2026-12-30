import { initialDashboardState } from './data.js'

export const navItems = [
  { id: 'overview', label: 'Overview' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'budgets', label: 'Budgets' },
  { id: 'insights', label: 'Insights' },
  { id: 'advisor', label: 'AI Advisor' },
]

export const statCards = [
  { key: 'balance', label: 'Net Balance', tone: 'indigo', icon: '◌' },
  { key: 'income', label: 'Income', tone: 'mint', icon: '↗' },
  { key: 'expenses', label: 'Expenses', tone: 'rose', icon: '↘' },
  { key: 'savingsRate', label: 'Savings Rate', tone: 'sun', icon: '%' },
]

export const formatMoney = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value)

export const formatCompactMoney = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)

export const monthLabel = (date) =>
  new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(`${date}T00:00:00`))

// Fills in a saved dashboard from src/dashboard-storage.js. Any part that is missing or has the
// wrong type falls back to the sample data, so a damaged save cannot stop the app from opening.
export const hydrateDashboardState = (payload) => {
  const saved = payload && typeof payload === 'object' ? payload : {}
  const sample = initialDashboardState
  const list = (key) => (Array.isArray(saved[key]) ? saved[key] : sample[key])
  const text = (key) => (typeof saved[key] === 'string' ? saved[key] : sample[key])

  return {
    transactions: list('transactions'),
    budgets: list('budgets'),
    role: text('role'),
    theme: text('theme'),
    activeTab: navItems.some((item) => item.id === saved.activeTab) ? saved.activeTab : sample.activeTab,
    goal: Number.isFinite(saved.goal) ? saved.goal : sample.goal,
    notifications: list('notifications'),
    stockWatchlist: list('stockWatchlist'),
  }
}

export const serializeDashboardState = ({
  transactions,
  budgets,
  role,
  theme,
  activeTab,
  goal,
  notifications,
  stockWatchlist,
}) => ({
  transactions,
  budgets,
  role,
  theme,
  activeTab,
  goal,
  notifications,
  stockWatchlist,
})
