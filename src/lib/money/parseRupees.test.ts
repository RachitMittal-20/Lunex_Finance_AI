// Checks that typed amounts become exact paise and that unclear ones are refused.
import { describe, expect, it } from 'vitest'
import { formatRupees } from './formatRupees'
import { parseRupees } from './parseRupees'

describe('parseRupees', () => {
  it.each([
    ['12000', 12_000_00],
    [' 12,000 ', 12_000_00],
    ['₹1,20,000', 1_20_000_00],
    ['₹ 120,000', 1_20_000_00],
    ['0', 0],
    ['0.1', 10],
    ['0.07', 7],
    // Both of these go wrong when multiplied by 100 as fractions.
    ['1.15', 115],
    ['19.99', 1999],
  ])('reads %s', (text, paise) => expect(parseRupees(text)).toBe(paise))

  it.each(['', ' ', '-5', '1,5', '12,00', '1.234', '1e3', '12k', '.', '0x10', 'NaN'])('refuses "%s"', (text) =>
    expect(parseRupees(text)).toBeNull(),
  )

  it('reads back what formatRupees writes', () => {
    for (const paise of [0, 5, 100, 99_999, 1_234_50, 12_34_567_00]) {
      expect(parseRupees(formatRupees(paise))).toBe(paise)
    }
  })
})
