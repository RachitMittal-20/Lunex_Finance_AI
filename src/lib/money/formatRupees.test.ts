// Checks how amounts are written on screen.
import { expect, it } from 'vitest'
import { formatRupees } from './formatRupees'

it.each([
  [0, '₹0'],
  [99_900, '₹999'],
  [100_000, '₹1,000'],
  [1_800_000, '₹18,000'],
  [10_000_000, '₹1,00,000'],
  [1_234_567_800, '₹1,23,45,678'],
  // Paise are shown only when there are some, always as two digits.
  [5, '₹0.05'],
  [123_450, '₹1,234.50'],
  [-10_000_000, '−₹1,00,000'],
  [-50, '−₹0.50'],
])('writes %i paise as %s', (paise, text) => {
  expect(formatRupees(paise)).toBe(text)
})
