// The sentences on Today. Today.tsx shows them, and Owed reuses a few. Every number in them comes from the engine's
// summary or the saved data, so nothing is worked out here.
// Client and bill names are untrusted text. React shows them as plain text.
import type { DateString } from '../../lib/money/dates'
import type { Client, InvoiceReading, Paise, Summary } from '../../lib/money/engine'
import { formatDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import type { LunexData } from '../../lib/store/data'

export const daysText = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`

export const clientOf = (data: LunexData, invoice: InvoiceReading): Client => {
  const client = data.clients.find(({ id }) => id === invoice.clientId)
  if (!client) throw new Error(`Invoice ${invoice.id} has no matching client`)
  return client
}

/** Nothing has been added yet. */
export const isNewAccount = ({ cash, bills, clients, transactions }: LunexData) =>
  !cash && !bills.length && !clients.length && !transactions.length

// ---- The top of the screen ----

/** The words above the big number. */
export function headline(data: LunexData, { owed, until }: Summary): string {
  if (isNewAccount(data)) return 'Left to spend'
  return owed ? `Left to spend until ${formatDate(until)}` : 'Left to spend, with nothing owed'
}

/** The words under the big number. */
export function perDayLine(data: LunexData, { safe, shortBy, perDay, days, next }: Summary): string {
  if (isNewAccount(data)) return 'Add a client to get started.'
  if (shortBy) return `You are ${formatRupees(shortBy)} short for bills and buffer.`
  if (!safe) return 'All of it is set aside for bills and buffer.'
  const amount = perDay ? `About ${formatRupees(perDay)}` : 'Less than ₹1'
  // With a payment to wait for, the headline already says how long the money has to last.
  return next ? `${amount} a day` : `${amount} a day for ${days} days`
}

export interface WorkingLine {
  key: string
  label: string
  amount: Paise
}

/**
 * "How is this worked out?", one line for each part of the engine's sum. The lines add up to
 * `safe`, or to minus `shortBy` when money is short.
 */
export function working(data: LunexData, { due, heldForLater, safe, shortBy }: Summary) {
  const lines: WorkingLine[] = [
    { key: 'cash', label: 'In the bank', amount: data.cash },
    ...due.map(({ id, name, on, amount }) => ({
      key: `bill-${id}-${on}`,
      label: `${name}, ${formatDate(on)}`,
      amount: 0 - amount,
    })),
    { key: 'buffer', label: 'Safety buffer', amount: 0 - data.buffer },
  ]
  if (heldForLater > 0) lines.push({ key: 'held', label: 'Kept for later bills', amount: 0 - heldForLater })
  const total = shortBy ? { label: 'Short by', amount: shortBy } : { label: 'Left to spend', amount: safe }
  return { lines, total }
}

/** What the moon shows, for screen readers. */
export const moonWords = ({ safe, owed, moon }: Summary) =>
  `Moon ${Math.round(moon * 100)}% bright. The bright part is ${formatRupees(safe)} you can spend, ` +
  `the dim part is ${formatRupees(owed)} you are owed`

// ---- The next payment ----

export const around = (date: DateString, today: DateString) => (date === today ? 'today' : `around ${formatDate(date)}`)

/** The sentence under "Next money in". */
export function nextLine(data: LunexData, { next, invoices, owed }: Summary): string {
  if (!invoices.length) return 'Nobody owes you yet.'
  if (!owed) return 'Every client has paid.'
  if (!next) return 'There is no clear date. Everyone who owes you is later than usual.'

  const { name, daysLate, guessDaysLate } = clientOf(data, next)
  const amount = formatRupees(next.amount)
  const isGuess = !daysLate.length
  if (isGuess && guessDaysLate === undefined) {
    return `${name} is new, so we expect ${amount} on the due date, ${formatDate(next.expectedOn)}.`
  }
  const habit = next.usual ? `about ${daysText(next.usual)} late` : 'on time'
  const who = isGuess ? `You said ${name} pays` : `${name} usually pays`
  return `${who} ${habit}, so ${amount} should arrive ${around(next.expectedOn, data.today)}.`
}

/** The small "Next money in" card on phones, or null when there is nothing to put in it. */
export function nextCard(data: LunexData, { next, invoices, owed }: Summary) {
  if (next) {
    const when = around(next.expectedOn, data.today)
    return {
      name: clientOf(data, next).name,
      amount: formatRupees(next.amount),
      when: when.charAt(0).toUpperCase() + when.slice(1),
    }
  }
  if (!invoices.length) return null
  return owed ? { name: 'No clear date', amount: '', when: '' } : { name: 'Nobody', amount: formatRupees(0), when: '' }
}

// ---- Who to chase ----

/**
 * The late invoice to show first. Clients who are later than usual come before those who are only
 * as late as they always are. Then the most overdue wins, and then the bigger amount.
 */
export function mostOverdue({ invoices }: Summary): InvoiceReading | undefined {
  const isLate = ({ status, daysLate }: InvoiceReading) => status === 'chase' || (status === 'wait' && daysLate > 0)
  return invoices
    .filter(isLate)
    .sort(
      (a, b) =>
        Number(b.status === 'chase') - Number(a.status === 'chase') || b.daysLate - a.daysLate || b.amount - a.amount,
    )[0]
}

export interface ChaseCard {
  /** The small line above the title. Desktop only, as in the mockups. */
  label?: string
  title: string
  body: string
  /** Set when someone is late. The card then has Draft reminder and They paid. */
  late?: { invoiceId: string; name: string }
  /** The link shown when nobody is late. It opens Owed. */
  link?: string
}

/** What the card says when someone is late, and in each state where nobody is. */
export function chaseCard(data: LunexData, summary: Summary): ChaseCard {
  const { invoices, owed, next } = summary
  if (!invoices.length) {
    return {
      title: 'Nobody owes you yet',
      body: 'Add an invoice to see when the money should really arrive.',
      link: 'Add an invoice',
    }
  }
  if (!owed) return { title: 'Every client has paid', body: 'There is nobody to chase.', link: 'Add an invoice' }

  const late = mostOverdue(summary)
  if (!late) {
    // Someone owes money and nobody is late, so there is always a next payment here.
    const body = next
      ? `${clientOf(data, next).name} is next, ${around(next.expectedOn, data.today)}.`
      : ''
    return { title: 'Nobody is late', body, link: 'See who owes you' }
  }

  const { name, daysLate, guessDaysLate } = clientOf(data, late)
  let habit = ''
  if (daysLate.length) habit = late.usual ? `They usually take ${daysText(late.usual)}. ` : 'They usually pay on time. '
  else if (guessDaysLate) habit = `You said they take about ${daysText(guessDaysLate)}. `

  const isTimeToAsk = late.status === 'chase'
  return {
    label: isTimeToAsk ? 'Chase first' : 'Too early to chase',
    title: `${name} is ${daysText(late.daysLate)} late`,
    body: habit + (isTimeToAsk ? 'This is a good time to ask.' : `Expect it ${around(late.expectedOn, data.today)}.`),
    late: { invoiceId: late.id, name },
  }
}

// ---- Bills to confirm, and what just changed ----

/** The oldest bill due today or overdue, or null. `due` is oldest first. */
export function billToConfirm({ today }: LunexData, { due }: Summary) {
  const [bill] = due
  if (!bill || bill.on > today) return null
  const when = bill.on === today ? 'due today' : `due on ${formatDate(bill.on)}`
  return { id: bill.id, name: bill.name, detail: `${formatRupees(bill.amount)}, ${when}` }
}

/** Something the user just marked as paid. */
export interface PaidThing {
  kind: 'client' | 'bill'
  /** The invoice's id or the bill's id. */
  id: string
  name: string
}

/** The short line after marking something paid, or after Undo. Also read out to screen readers. */
export function changedLine({ kind, name }: PaidThing, wasUndone: boolean, { safe, shortBy }: Summary): string {
  const start = wasUndone ? 'Undone.' : kind === 'client' ? `${name} paid.` : `${name} is paid.`
  if (shortBy) return `${start} You are ${wasUndone ? '' : 'still '}${formatRupees(shortBy)} short.`
  // Paying a bill never changes what is safe, because its money was already set aside.
  return `${start} You ${kind === 'bill' ? 'still ' : ''}have ${formatRupees(safe)} to spend.`
}
