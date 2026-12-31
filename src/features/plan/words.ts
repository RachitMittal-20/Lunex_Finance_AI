// The sentences on Plan. Plan.tsx and Chart.tsx show them. Every number of days and every date
// comes from the engine's runway, so the only sum here is the difference between two of them.
// Client and bill names are untrusted text. React shows them as plain text.
import { addDays } from '../../lib/money/dates'
import { unpaidBills, type Bill, type InvoiceReading, type Runway } from '../../lib/money/engine'
import { formatDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import type { LunexData, Spending } from '../../lib/store/data'
import { clientOf, daysText } from '../today/words'
import { isEmpty, payDay, type LatePayment, type SpendingChange } from './whatIf'

/** How many days ahead the engine looked. The first point is today. */
const checked = ({ points }: Runway) => points.length - 1

const joined = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

// ---- The answer ----

/**
 * The days to show, or null when the money outlasts the days checked. The engine counts up to the
 * first day that is short, which is tomorrow at the earliest. With nothing in the bank there is no
 * money to last until then, so that is 0 days.
 */
const daysOf = ({ cash }: LunexData, { lasts }: Runway) => (cash <= 0 ? 0 : lasts)

/** The big number in three parts, because the words are smaller than the number. */
export function lastsParts(data: LunexData, result: Runway) {
  const days = daysOf(data, result)
  if (days === null) return { before: 'Over ', number: checked(result), after: ' days' }
  return { before: '', number: days, after: days === 1 ? ' day' : ' days' }
}

/**
 * The words above the big number: start, name and one of the two ends. Phones have less room, so
 * their mockup has a shorter end. The name is apart so that only a long name is cut short.
 */
export function answerLabel(data: LunexData, clientsPay: boolean, late: readonly InvoiceReading[]) {
  const [first] = late
  if (!first) {
    return clientsPay
      ? { start: '', name: '', long: 'If clients pay as they usually do, your money lasts', short: 'If they pay as usual, money lasts' }
      : { start: '', name: '', long: 'If nobody pays you, your money lasts', short: 'If nobody pays, money lasts' }
  }
  const count = new Set(late.map(({ clientId }) => clientId)).size
  const pay = (count === 1 ? ' pays' : ' pay') + (clientsPay ? ' too' : '')
  return {
    start: clientsPay ? 'If ' : 'If only ',
    name: count === 1 ? clientOf(data, first).name : `${count} late clients`,
    long: `${pay}, your money lasts`,
    short: `${pay}, money lasts`,
  }
}

/** The line under the big number: when it runs out, and which bill is due that day, if any. */
export function runsOutLine(data: LunexData, spending: Spending, result: Runway): string {
  if (isEmpty(data, spending)) return 'There is no money or spending to count yet'
  const { runsOutOn } = result
  const end = formatDate(addDays(data.today, checked(result)))
  if (data.cash <= 0) {
    return runsOutOn ? `Nothing in the bank. Short from ${formatDate(runsOutOn)}` : `Nothing in the bank, but covered past ${end}`
  }
  if (!runsOutOn) return `You are covered past ${end}`

  const date = formatDate(runsOutOn)
  const names = unpaidBills(data.bills, data.today, runsOutOn)
    .filter(({ on }) => on === runsOutOn)
    .map(({ name }) => name)
  if (!names.length) return `It runs out around ${date}`
  const which = names.length > 2 ? `${names.length} bills` : joined(names)
  return `It runs out on ${date}, when ${which} ${names.length === 1 ? 'is' : 'are'} due`
}

/** The number and the date in a few words, for the bar on phones and for screen readers. */
export function shortAnswer(data: LunexData, result: Runway): string {
  const { before, number, after } = lastsParts(data, result)
  const days = before + number + after
  if (data.cash <= 0) return `${days}, nothing in the bank`
  if (result.runsOutOn) return `${days}, until ${formatDate(result.runsOutOn)}`
  return `${days}, past ${formatDate(addDays(data.today, checked(result)))}`
}

/** The switch. Once a late client is ticked, somebody does pay. */
export const wayNames = (isAnyTicked: boolean) =>
  [
    ['nobody', isAnyTicked ? 'Nobody else pays' : 'Nobody pays'],
    ['usual', 'They pay as usual'],
  ] as const

/** The choice that is not `clientsPay`, which is the dotted line on the chart. */
export const otherChoice = (clientsPay: boolean, isAnyTicked: boolean) => {
  if (!clientsPay) return 'clients pay as usual'
  return isAnyTicked ? 'nobody else pays' : 'nobody pays'
}

/** The chart in words, for screen readers. */
export function chartWords(
  { today, cash }: LunexData,
  clientsPay: boolean,
  isAnyTicked: boolean,
  shown: Runway,
  other: Runway,
): string {
  const end = formatDate(addDays(today, checked(shown)))
  const ending = ({ runsOutOn }: Runway) => (runsOutOn ? `it runs out on ${formatDate(runsOutOn)}` : `it lasts past ${end}`)
  return (
    `Money in the bank from today to ${end}, starting at ${formatRupees(cash)}. ` +
    `If ${otherChoice(!clientsPay, isAnyTicked)}, ${ending(shown)}. ` +
    `If ${otherChoice(clientsPay, isAnyTicked)}, ${ending(other)}.`
  )
}

// ---- What helps most ----

/**
 * One line that compares spending less with getting paid. `now` is the saved spending with nobody
 * late paying. Null when there is nothing to compare.
 */
export function helpLine(
  data: LunexData,
  now: Runway,
  spending: SpendingChange | null,
  late: LatePayment | null,
): string | null {
  const nowDays = daysOf(data, now)
  // Past the end means the first day that was not checked, or later.
  const added = (result: Runway) => (daysOf(data, result) ?? checked(result) + 1) - (nowDays ?? checked(now) + 1)
  // When the money already outlasts the days checked, only a change that brings it down says anything.
  const isWorthSaying = ({ result }: { result: Runway }) => nowDays !== null || daysOf(data, result) !== null

  /** "adds 6 days", for a change that is not 0. */
  const effect = (result: Runway, canSkipDays = false) => {
    const more = added(result)
    const days = Math.abs(more)
    if (nowDays === null) return `brings it down to ${daysText(daysOf(data, result) ?? 0)}`
    const verb = more < 0 ? 'takes away' : daysOf(data, result) === null ? 'adds at least' : 'adds'
    return `${verb} ${canSkipDays ? days : daysText(days)}`
  }

  const parts: string[] = []
  if (spending && isWorthSaying(spending)) {
    const isLess = spending.more < 0
    const what = `Spending ${formatRupees(Math.abs(spending.more))} ${isLess ? 'less' : 'more'} a month`
    if (added(spending.result)) parts.push(`${what} ${effect(spending.result)}.`)
    else if (!isLess) parts.push(`${what} won’t take away a day.`)
    // Without the amount only when spending nothing at all would not help either.
    else parts.push(`${added(spending.atBest) ? what : 'Spending less'} won’t add a day by itself.`)
  }

  if (late && isWorthSaying(late)) {
    const { invoices, result } = late
    const [first] = invoices
    const name = first && invoices.length === 1 ? clientOf(data, first).name : null
    const day = payDay(data.today)
    const getting = name === null ? `Getting these ${invoices.length} invoices paid` : `Getting ${name} to pay`
    // The first sentence already said "days", so as in "adds 6 days ... adds 31".
    const canSkipDays = parts[0]?.endsWith(' days.')
    if (added(result)) parts.push(`${getting} ${effect(result, canSkipDays)}.`)
    else if (now.runsOutOn && now.runsOutOn < day) {
      const paid = name === null ? `these ${invoices.length} invoices would be paid` : `${name} would pay`
      parts.push(`You run out on ${formatDate(now.runsOutOn)}, before ${paid} on ${formatDate(day)}.`)
    } else parts.push(`${getting} won’t add a day by itself.`)
  }

  if (parts.length) return parts.join(' ')
  if (nowDays !== null || isEmpty(data, data.spending)) return null
  return `Your money already lasts over ${daysText(checked(now))}.`
}

// ---- Small print ----

/** The words next to a late invoice's box. The amount is only there to tell two of them apart. */
export function lateLabel(data: LunexData, invoice: InvoiceReading, chase: readonly InvoiceReading[]): string {
  const { name } = clientOf(data, invoice)
  const isOnlyOne = chase.filter(({ clientId }) => clientId === invoice.clientId).length === 1
  return `${name} pays${isOnlyOne ? '' : ` its ${formatRupees(invoice.amount)}`} by ${formatDate(payDay(data.today))}`
}

/** 1 is 1st, 22 is 22nd. */
function ordinal(day: number): string {
  const isTeen = day > 10 && day < 14
  return day + ((!isTeen && ['th', 'st', 'nd', 'rd'][day % 10]) || 'th')
}

const billDay = ({ name, dayOfMonth }: Bill) =>
  // Not every month has these days. The engine then uses the last one.
  `${name} on the ${ordinal(dayOfMonth)}${dayOfMonth > 28 ? ' or the last day' : ''}`

/** What is counted: each bill on its own date, and late clients only when they are ticked. */
export function smallPrint({ bills }: LunexData, chase: readonly InvoiceReading[]): string {
  const inOrder = [...bills].sort((a, b) => a.dayOfMonth - b.dayOfMonth)
  const first = bills.length
    ? `Bills leave on their own dates each month: ${joined(inOrder.map(billDay))}.`
    : 'There are no bills to count.'
  return chase.length ? `${first} Late clients aren’t counted until they pay.` : first
}
