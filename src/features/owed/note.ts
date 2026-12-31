// The suggested reminder and its WhatsApp link. Reminder.tsx shows them. No AI: the text is
// note() from the mockup. Lunex never sends it. The link only opens WhatsApp with the text typed
// in, and the user picks the contact and presses send.
import type { InvoiceReading } from '../../lib/money/engine'
import { formatDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import { daysText } from '../today/words'

export type Tone = 'friendly' | 'firm'

/** What Lunex suggests for this invoice. The same invoice and tone always give the same text. */
export function note({ amount, dueOn, daysLate }: Pick<InvoiceReading, 'amount' | 'dueOn' | 'daysLate'>, tone: Tone) {
  const invoice = `invoice for ${formatRupees(amount)}`
  const due = formatDate(dueOn)
  if (tone === 'firm') {
    return daysLate
      ? `Hi, the ${invoice} was due on ${due} and is now ${daysText(daysLate)} late. Please send the payment this week, or tell me today if there is a problem with it.`
      : `Hi, a reminder that the ${invoice} is due on ${due}. Please confirm that the payment is scheduled.`
  }
  return daysLate
    ? `Hi, hope you're doing well. The ${invoice} was due on ${due}. Could you tell me when to expect the payment? Thank you.`
    : `Hi, hope you're doing well. A quick note that the ${invoice} is due on ${due}. Thank you.`
}

/** Opens WhatsApp with this text. There is no phone number in it, so the user chooses who gets it. */
export function whatsAppLink(text: string) {
  // Half of an emoji, left behind by deleting or cutting text, would make encodeURIComponent throw.
  const whole = text.replace(/[\ud800-\udfff]/gu, '\ufffd')
  return `https://wa.me/?text=${encodeURIComponent(whole)}`
}
