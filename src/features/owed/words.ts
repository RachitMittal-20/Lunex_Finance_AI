// The sentences on Owed. Owed.tsx, InvoiceList.tsx and Reminder.tsx show them. Every number and
// date comes from the engine's summary, so nothing is worked out here.
// Client names are untrusted text. React shows them as plain text.
import type { Client, InvoiceReading, Summary } from '../../lib/money/engine'
import { formatDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import { daysBetween } from '../../lib/money/dates'
import type { LunexData } from '../../lib/store/data'
import { around, clientOf, daysText } from '../today/words'

const startUpper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// ---- Which invoices, in which order ----

/**
 * Unpaid invoices. The ones to chase come first, in the same order as on Today: most days late,
 * then the bigger amount. The others follow in the order their money should arrive.
 */
export function openInvoices({ invoices }: Summary): InvoiceReading[] {
  const isChase = ({ status }: InvoiceReading) => status === 'chase'
  return invoices
    .filter(({ status }) => status !== 'paid')
    .sort((a, b) => {
      if (isChase(a) !== isChase(b)) return isChase(a) ? -1 : 1
      return isChase(a) ? b.daysLate - a.daysLate || b.amount - a.amount : daysBetween(b.expectedOn, a.expectedOn)
    })
}

/** Paid invoices, the last one paid first. Activity is newest first, so its order is used. */
export function paidInvoices({ transactions }: LunexData, { invoices }: Summary): InvoiceReading[] {
  const place = ({ id }: InvoiceReading) => transactions.findIndex(({ invoiceId }) => invoiceId === id)
  return invoices.filter(({ status }) => status === 'paid').sort((a, b) => place(a) - place(b))
}

// ---- The top of the screen ----

/** The line under the big number. */
export function owedLine(data: LunexData, summary: Summary): string {
  const { invoices, owed, next } = summary
  if (!invoices.length) return 'Nobody owes you yet.'
  if (!owed) return 'Every client has paid.'
  // One client can have several invoices.
  const count = new Set(openInvoices(summary).map(({ clientId }) => clientId)).size
  const who = count === 1 ? '1 client owes you.' : `${count} clients owe you.`
  if (!next) return `${who} There is no clear date for the next payment.`
  return `${who} Next is ${clientOf(data, next).name}, ${around(next.expectedOn, data.today)}.`
}

// ---- The list ----

/** How this client usually pays. */
function habitText({ daysLate, guessDaysLate }: Client, usual: number): string {
  if (daysLate.length) return usual ? `Usually ${daysText(usual)} late` : 'Usually on time'
  if (guessDaysLate === undefined) return 'New, no payments yet'
  return guessDaysLate ? `New, you said about ${daysText(guessDaysLate)} late` : 'New, you said on time'
}

/** Everything one row of the list says. */
export function rowWords(data: LunexData, invoice: InvoiceReading) {
  const client = clientOf(data, invoice)
  const isChase = invoice.status === 'chase'
  const status = { chase: 'Chase now', wait: 'Too early to chase', notDue: 'Not due yet', paid: 'Paid' }[invoice.status]
  return {
    name: client.name,
    habit: habitText(client, invoice.usual),
    amount: formatRupees(invoice.amount),
    due: `Due ${formatDate(invoice.dueOn)}`,
    isChase,
    // As in the mockup, someone to chase has the status in bold, and the others the expected date.
    main: isChase ? status : startUpper(around(invoice.expectedOn, data.today)),
    late: isChase ? `${daysText(invoice.daysLate)} late` : null,
    detail: isChase ? `Expected ${formatDate(invoice.expectedOn)}` : status,
  }
}

// ---- The reminder ----

/** Whether now is a good time to ask, and why. */
export function advice(data: LunexData, invoice: InvoiceReading): string {
  const { daysLate: history, guessDaysLate } = clientOf(data, invoice)
  const { status, usual, daysLate, dueOn, expectedOn } = invoice

  if (status === 'notDue') return `Not due until ${formatDate(dueOn)}. You can wait.`

  if (status === 'wait') {
    const when = expectedOn === data.today ? 'today' : `around ${formatDate(expectedOn)}`
    if (history.length) return `They usually pay ${when}. A reminder now is probably early.`
    const why = guessDaysLate ? `You said they take about ${daysText(guessDaysLate)}. ` : ''
    return `${why}Expect it ${when}. A reminder now is probably early.`
  }

  const been = `it has been ${daysLate}`
  if (history.length) {
    return usual
      ? `They usually take ${daysText(usual)} and ${been}. Good time to ask.`
      : `They usually pay on time and it is ${daysText(daysLate)} late. Good time to ask.`
  }
  return guessDaysLate
    ? `You said they take about ${daysText(guessDaysLate)} and ${been}. Good time to ask.`
    : `It is ${daysText(daysLate)} late. Good time to ask.`
}
