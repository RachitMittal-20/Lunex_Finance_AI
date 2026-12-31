// Reads the "Add someone who owes you" form. AddInvoice.tsx shows it. Pure: it turns what was
// typed into an invoice the store accepts, or into one short error for each field that is wrong.
import { type InvoiceReading, readInvoice } from '../../lib/money/engine'
import { formatRupees } from '../../lib/money/formatRupees'
import { parseRupees } from '../../lib/money/parseRupees'
import { FIRST_DATE, LAST_DATE, type LunexData, MAX_AMOUNT, MAX_NAME } from '../../lib/store/data'

/** Exactly what is in the boxes. */
export interface InvoiceFields {
  client: string
  amount: string
  dueOn: string
  daysLate: string
}

export type FieldErrors = Partial<Record<keyof InvoiceFields, string>>

export interface FormReading {
  /** True when the name is not a saved client, so the form also asks how late they usually pay. */
  isNewClient: boolean
  errors: FieldErrors
  /** The saved client's id, or null for a new one. */
  clientId: string | null
  /** The saved client's name as saved, or the new one as typed. */
  name: string
  guessDaysLate?: number
  /** What the engine says about this invoice, or null while something is wrong. */
  invoice: InvoiceReading | null
}

const MAX_DAYS_LATE = 365

export function readForm(fields: InvoiceFields, { clients, today }: LunexData): FormReading {
  const errors: FieldErrors = {}
  const name = fields.client.trim()
  // Capital letters don't matter, so "kavya studio" does not become a second Kavya Studio.
  const saved = clients.find((client) => client.name.toLowerCase() === name.toLowerCase())
  const isNewClient = name !== '' && !saved
  if (!name) errors.client = 'Enter a client name.'
  else if (name.length > MAX_NAME) errors.client = `Use ${MAX_NAME} letters or fewer.`

  const amount = parseRupees(fields.amount)
  if (!fields.amount.trim() || amount === 0) errors.amount = 'Enter an amount above zero.'
  else if (amount === null) errors.amount = 'Use numbers, such as 12000.'
  else if (amount > MAX_AMOUNT) errors.amount = `Enter ${formatRupees(MAX_AMOUNT)} or less.`

  const { dueOn } = fields
  if (!dueOn) errors.dueOn = 'Choose a due date.'
  else if (dueOn < FIRST_DATE || dueOn > LAST_DATE) {
    errors.dueOn = `Use a year from ${FIRST_DATE.slice(0, 4)} to ${LAST_DATE.slice(0, 4)}.`
  }

  // Left empty, the engine expects the money on the due date.
  const days = fields.daysLate.trim()
  let guessDaysLate: number | undefined
  if (isNewClient && days) {
    if (/^\d+$/.test(days) && Number(days) <= MAX_DAYS_LATE) guessDaysLate = Number(days)
    else errors.daysLate = `Enter a number from 0 to ${MAX_DAYS_LATE}.`
  }

  const isReady = !Object.keys(errors).length && amount !== null
  const invoice = isReady
    ? readInvoice(
        { id: 'new', clientId: 'new', amount, dueOn, paidOn: null },
        saved ?? { id: 'new', name, daysLate: [], guessDaysLate },
        today,
      )
    : null
  return { isNewClient, errors, clientId: saved?.id ?? null, name: saved?.name ?? name, guessDaysLate, invoice }
}
