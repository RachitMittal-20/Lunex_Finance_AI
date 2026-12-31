// The chart on Plan: the money in the bank on each day. The solid line is the choice that is shown
// and the dotted line is the other one. Plan.tsx gives it the two runways from the engine.
import { addDays, dayOfMonth, type DateString } from '../../lib/money/dates'
import type { Paise, Runway } from '../../lib/money/engine'
import { formatDate, formatShortDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import styles from './Plan.module.css'

interface ChartProps {
  today: DateString
  shown: Runway
  other: Runway
  /** The amount at the top edge. */
  most: Paise
  /** The whole chart in words, for screen readers. */
  description: string
}

// The drawing's own units. It is stretched to the size it gets on the page.
const WIDTH = 1000
const HEIGHT = 256
/** Room above the highest amount, so a thick line is not cut off. */
const HEADROOM = 1.05
/** A month's name needs this many days of room on each side. */
const DAYS_BETWEEN_NAMES = 12

/** How many days wide the words "₹42,300 today" are. */
const DAYS_UNDER_CASH = 12

const heightOf = (amount: Paise, most: Paise) => (most > 0 ? (Math.max(0, amount) / (most * HEADROOM)) * HEIGHT : 0)

function line(points: readonly Paise[], most: Paise): string {
  const last = points.length - 1
  return points
    .map((amount, day) => {
      const x = (day / last) * WIDTH
      return `${day ? 'L' : 'M'}${x.toFixed(1)} ${(HEIGHT - heightOf(amount, most)).toFixed(1)}`
    })
    .join(' ')
}

/** The first of each month that has room for its name. */
function monthStarts(today: DateString, lastDay: number) {
  const starts: { day: number; name: string }[] = []
  for (let day = DAYS_BETWEEN_NAMES; day <= lastDay - DAYS_BETWEEN_NAMES; day++) {
    const date = addDays(today, day)
    if (dayOfMonth(date) === 1) starts.push({ day, name: formatShortDate(date) })
  }
  return starts
}

export function Chart({ today, shown, other, most, description }: ChartProps) {
  const [cash = 0] = shown.points
  const lastDay = shown.points.length - 1
  const end = addDays(today, lastDay)
  const solid = line(shown.points, most)
  // Today's amount goes under both lines when they stay above its words, and just over them when not.
  const near = [shown, other].flatMap(({ points }) => points.slice(0, DAYS_UNDER_CASH).map((amount) => heightOf(amount, most)))
  const cashBottom = Math.min(...near) >= 40 ? 8 : Math.max(...near) + 8

  return (
    <>
      <div className={styles.chart}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={description}>
          <path className={styles.area} d={`${solid} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`} />
          <path className={styles.otherLine} d={line(other.points, most)} data-line="other" />
          <path className={styles.line} d={solid} data-line="shown" />
        </svg>
        <span className={styles.cash} style={{ bottom: cashBottom }}>
          {formatRupees(cash)} today
        </span>
      </div>
      {/* The description already says these dates. */}
      <div className={styles.axis} aria-hidden="true">
        <span className={styles.onPhone}>Today</span>
        <span className={styles.onPhone}>{formatDate(end)}</span>
        <span className={styles.onDesktop}>{formatShortDate(today)}</span>
        {monthStarts(today, lastDay).map(({ day, name }) => (
          <span key={day} className={`${styles.onDesktop} ${styles.month}`} style={{ left: `${(day / lastDay) * 100}%` }}>
            {name}
          </span>
        ))}
        <span className={styles.onDesktop}>{formatShortDate(end)}</span>
      </div>
    </>
  )
}
