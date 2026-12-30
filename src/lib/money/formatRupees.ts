// Turns whole paise into the text shown on screen. Used wherever the app shows an amount.
import type { Paise } from './engine'

/**
 * Writes an amount with Indian grouping: 10000000 paise is ₹1,00,000.
 * Paise are shown only when there are some: 123450 paise is ₹1,234.50.
 */
export function formatRupees(paise: Paise): string {
  const size = Math.abs(paise)
  const leftover = size % 100
  // Take the paise off first, so the rupees are always a whole number.
  const rupees = ((size - leftover) / 100).toLocaleString('en-IN')
  const decimals = leftover ? `.${String(leftover).padStart(2, '0')}` : ''
  // The mockups use a true minus sign, not a hyphen.
  return `${paise < 0 ? '−' : ''}₹${rupees}${decimals}`
}
