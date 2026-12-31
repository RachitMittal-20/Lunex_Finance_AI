// The shape of everything Lunex saves, and the checks that saved data must pass.
// DemoStore.ts runs these checks when it loads and again before every save, so it can never save
// something it would refuse to load. The engine's MoneyState is part of this shape.
import { z } from 'zod'
import type { DateString } from '../money/dates'

export const categories = [
  'Client',
  'Food',
  'Transport',
  'Entertainment',
  'Shopping',
  'Health',
  'Utilities',
  'Housing',
] as const

// Limits that no real user reaches. They keep totals exact and stop a silly date from making the
// engine walk through thousands of years. The form on Owed uses them for its error messages.
export const MAX_AMOUNT = 100_00_00_000_00 // ₹100 crore in paise.
export const FIRST_DATE = '2000-01-01'
export const LAST_DATE = '2100-12-31'

const id = z.string().min(1).max(100)
export const MAX_NAME = 100
const name = z.string().trim().min(1).max(MAX_NAME)
const date = z.iso.date().refine((value) => value >= FIRST_DATE && value <= LAST_DATE)
const amount = z.int().positive().max(MAX_AMOUNT)
const amountOrZero = z.int().nonnegative().max(MAX_AMOUNT)
const daysLate = z.int().min(-40_000).max(40_000)

const bill = z.object({
  id,
  name,
  amount,
  dayOfMonth: z.int().min(1).max(31),
  // The engine allows a bill without this. A saved bill must have it, or an unpaid bill would
  // disappear once its date passes.
  paidUntil: date,
  // The category its payment gets in Activity.
  category: z.enum(categories),
})

const client = z.object({
  id,
  name,
  daysLate: z.array(daysLate),
  guessDaysLate: daysLate.nonnegative().optional(),
})

const invoice = z.object({ id, clientId: id, amount, dueOn: date, paidOn: date.nullable() })

const transaction = z.object({
  id,
  on: date,
  name,
  category: z.enum(categories),
  // Money in is positive and money out is negative.
  amount: z
    .int()
    .min(-MAX_AMOUNT)
    .max(MAX_AMOUNT)
    .refine((value) => value !== 0),
  // Set when this is a client paying an invoice. Undo uses it to find the transaction.
  invoiceId: id.optional(),
  // Set when the user typed it into Activity. Only these can be undone as spending.
  byHand: z.literal(true).optional(),
  // Set when this is a bill being paid, with what undo has to put back.
  bill: z.object({ id, paidUntilBefore: date }).optional(),
})

// Everyday spending for a month, without bills. The sliders on Plan change it.
const spending = z.object({
  Food: amountOrZero,
  Transport: amountOrZero,
  Entertainment: amountOrZero,
  Shopping: amountOrZero,
})

const allDifferent = (values: readonly string[]) => new Set(values).size === values.length

/** Everything that is saved. "today" is left out, because the store decides it. */
export const savedSchema = z
  .object({
    cash: z.int(),
    buffer: amountOrZero,
    bills: z.array(bill),
    clients: z.array(client),
    invoices: z.array(invoice),
    // Newest first.
    transactions: z.array(transaction),
    spending,
  })
  // Each part can be fine alone and still not fit the others.
  .refine(({ bills, clients, invoices, transactions }) => {
    const paid = invoices.filter((item) => item.paidOn).map((item) => item.id)
    const received = transactions.flatMap((item) => item.invoiceId ?? [])
    return (
      [bills, clients, invoices, transactions].every((list) => allDifferent(list.map((item) => item.id))) &&
      invoices.every((item) => clients.some((c) => c.id === item.clientId)) &&
      transactions.every((item) => !item.bill || bills.some((b) => b.id === item.bill?.id)) &&
      // Each paid invoice has exactly one transaction, and no transaction is for an unpaid one.
      allDifferent(received) &&
      received.length === paid.length &&
      paid.every((invoiceId) => received.includes(invoiceId))
    )
  }, 'The saved lists do not match each other')

export type SavedData = z.infer<typeof savedSchema>

/** What screens read. It can be passed straight to the engine as a MoneyState. */
export type LunexData = SavedData & { today: DateString }

export type Category = (typeof categories)[number]
export type Transaction = SavedData['transactions'][number]
export type Spending = SavedData['spending']
