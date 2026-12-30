// Shows an amount. The words come from formatRupees in src/lib/money, so every screen
// writes money the same way. The amount is whole paise, straight from the engine.
import type { CSSProperties } from 'react'
import type { Paise } from '../lib/money/engine'
import { formatRupees } from '../lib/money/formatRupees'
import styles from './Money.module.css'

type MoneyProps = {
  paise: Paise
  // text: inside a sentence. large: the headline on Owed and Activity. hero: the headline on Today.
  size?: 'text' | 'large' | 'hero'
}

// The mockups were drawn for amounts as long as ₹18,000. Longer ones shrink to the same width.
const LONGEST_AT_FULL_SIZE = '₹18,000'.length

export function Money({ paise, size = 'text' }: MoneyProps) {
  const text = formatRupees(paise)
  if (size === 'text') return <span>{text}</span>

  // Everything up to the rupee sign, including a minus, is drawn small. The digits are drawn big.
  const digitsStart = text.indexOf('₹') + 1
  const fit = Math.min(1, LONGEST_AT_FULL_SIZE / text.length)
  return (
    <span className={styles[size]} style={{ '--fit': fit } as CSSProperties}>
      <span className={styles.symbol}>{text.slice(0, digitsStart)}</span>
      {text.slice(digitsStart)}
    </span>
  )
}
