// Checks on requests before they reach the advisor.
// Used by both backends: server/index.js (local Express) and api/advisor.js (Vercel).
// Nothing here is part of the browser bundle.

export const MAX_QUESTION_LENGTH = 300
export const MAX_TRANSACTIONS = 500
const MAX_BUDGETS = 50
const MAX_DESCRIPTION_LENGTH = 200
const MAX_CATEGORY_LENGTH = 40
const MAX_MONEY = 1e12

const DEFAULT_QUESTION = 'Give me the most useful financial guidance based on my current dashboard.'

// True when the request came from our own pages, or from something that is not a browser page.
// Browsers add an Origin header to cross-site calls and to every POST, and pages cannot fake it.
// This stops other websites using a visitor's browser to call us. It is not a login.
export function isSameOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    return new URL(origin).host === req.headers.host
  } catch {
    return false // for example "null", which sandboxed pages send
  }
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isText = (value, maxLength) => typeof value === 'string' && value.length <= maxLength
const isMoney = (value) => Number.isFinite(value) && Math.abs(value) <= MAX_MONEY

// A real calendar day written as YYYY-MM-DD, so 2026-02-31 is refused.
function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const isTransaction = (item) =>
  isPlainObject(item)
  && isDay(item.date)
  && isText(item.description, MAX_DESCRIPTION_LENGTH)
  && isText(item.category, MAX_CATEGORY_LENGTH)
  && (item.type === 'income' || item.type === 'expense')
  && isMoney(item.amount)
  && item.amount >= 0

const isBudget = (item) =>
  isPlainObject(item) && isText(item.category, MAX_CATEGORY_LENGTH) && isMoney(item.limit)

// Turns an untrusted request body into { question, state }, or { error } with a message that is
// safe to show. `state` goes to buildAdvisorContext in src/advisor-utils.js. Only the fields we
// know are copied across, so extra fields never reach the AI prompt.
export function parseAdvisorRequest(body) {
  if (!isPlainObject(body)) return { error: 'Send a JSON object.' }

  const { question, transactions, budgets, goal } = body

  if (question !== undefined && typeof question !== 'string') {
    return { error: 'The question must be text.' }
  }
  if (question && question.length > MAX_QUESTION_LENGTH) {
    return { error: `Keep the question to ${MAX_QUESTION_LENGTH} characters or fewer.` }
  }
  if (!Array.isArray(transactions)) return { error: 'Transactions must be a list.' }
  if (transactions.length > MAX_TRANSACTIONS) {
    return { error: `Send ${MAX_TRANSACTIONS} transactions or fewer.` }
  }
  if (!transactions.every(isTransaction)) {
    return { error: 'Every transaction needs a valid date, description, category, type and amount.' }
  }
  if (!Array.isArray(budgets) || budgets.length > MAX_BUDGETS || !budgets.every(isBudget)) {
    return { error: `Budgets must be a list of up to ${MAX_BUDGETS}, each with a category and limit.` }
  }
  if (!isMoney(goal)) return { error: 'The goal must be a number.' }

  return {
    question: question?.trim() || DEFAULT_QUESTION,
    state: {
      transactions: transactions.map(({ date, description, category, type, amount }) => (
        { date, description, category, type, amount }
      )),
      budgets: budgets.map(({ category, limit }) => ({ category, limit })),
      goal,
    },
  }
}
