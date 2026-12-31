// The top of a screen: a label, one big value, a line under it, and the moon with its two amounts.
// Owed and Plan use it. The moon always shows the engine's summary, whatever the screen is about.
import type { ReactNode } from 'react'
import { formatRupees } from '../../lib/money/formatRupees'
import { useLunex } from '../../lib/store/useLunex'
import { Moon } from '../../ui/Moon'
import { useEased, useEasedMoney } from '../today/useEased'
import { moonWords } from '../today/words'
import styles from './ScreenHead.module.css'

interface ScreenHeadProps {
  label: ReactNode
  /** The big value, already styled. */
  big: ReactNode
  /** Phones hide it unless the screen's class sets --line-on-phones. */
  line: ReactNode
  className?: string
}

export function ScreenHead({ label, big, line, className = '' }: ScreenHeadProps) {
  const { summary } = useLunex()
  const shownOwed = useEasedMoney(summary.owed)
  const shownSafe = useEasedMoney(summary.safe)
  const shownMoon = useEased(summary.moon)

  return (
    <div className={`${styles.head} ${className}`}>
      <h1 className={styles.headline}>
        <span className={styles.label}>{label}</span> {big}
      </h1>
      <p className={styles.line}>{line}</p>
      <div className={styles.moon}>
        <Moon value={shownMoon} description={moonWords(summary)} />
      </div>
      <p className={styles.moonText}>
        <strong>{formatRupees(shownSafe)} ready</strong>
        <br />
        {formatRupees(shownOwed)} owed
      </p>
    </div>
  )
}
