// Turns the amount someone types into whole paise. The opposite of formatRupees.ts.
// The form on Owed uses it. It never makes a fraction, so no paisa is lost on the way.
import type { Paise } from './engine'

// Digits, or groups with commas such as 1,20,000 or 120,000, then up to two decimals. "1,5" is
// refused, because it could mean 1.5 or 15.
const AMOUNT = /^₹?\s*(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d{1,2}))?$/

/** '12,000.5' is 1200050. Anything that is not a plain amount is null. */
export function parseRupees(text: string): Paise | null {
  const [, rupees, decimals = ''] = AMOUNT.exec(text.trim()) ?? []
  if (rupees === undefined) return null
  return Number(rupees.replaceAll(',', '')) * 100 + Number(decimals.padEnd(2, '0'))
}
