// "When money should really arrive": the bills and payments of the next 33 days. Today.tsx shows
// it. timelineLayout.ts decides what is on it and where the labels go.
// It is a line with labels above and below it. When it is too narrow for that, as on phones, or
// when there are too many labels, the same items become a list. In both, it is one HTML list.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addDays } from '../../lib/money/dates'
import { formatDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import { useLunex } from '../../lib/store/useLunex'
import { Glass } from '../../ui/Glass'
import { DAYS_AHEAD, placeLabels, timelineItems, type Place, type TimelineItem } from './timelineLayout'
import styles from './Timeline.module.css'

/** Narrower than this, it is always a list. */
const NARROWEST_LINE = 400
/** The longest a label can be on the line. Longer names end in dots there, and are full in the list. */
const WIDEST_LABEL = 128

interface Layout {
  /** The items these places belong to. */
  items: TimelineItem[]
  places: Place[]
  labels: { dot: number; width: number }[]
}

export function Timeline({ className = '' }: { className?: string }) {
  const { data, summary } = useLunex()
  const items = useMemo(() => timelineItems(data, summary), [data, summary])
  const list = useRef<HTMLUListElement>(null)
  const [layout, setLayout] = useState<Layout | null>(null)

  // Measures the labels and places them. The observer calls it before anything is painted, and
  // again when the width changes. Labels also change width when the font arrives.
  useLayoutEffect(() => {
    const element = list.current
    if (!element) return
    const measure = () => {
      const total = element.clientWidth
      const labels = [...element.children].map((child, index) => {
        const widths = [...child.querySelectorAll('[data-measure]')].map((part) => part.getBoundingClientRect().width)
        return {
          dot: ((items[index]?.day ?? 0) / DAYS_AHEAD) * total,
          width: Math.min(WIDEST_LABEL, Math.ceil(Math.max(...widths))),
          prefers: (items[index]?.amount ?? 0) > 0 ? ('above' as const) : ('below' as const),
        }
      })
      const places = total < NARROWEST_LINE ? null : placeLabels(labels, total)
      setLayout(places && { items, places, labels })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    document.fonts.addEventListener('loadingdone', measure)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', measure)
    }
  }, [items])

  // Places that were worked out for older items are not used.
  const line = layout?.items === items ? layout : null

  return (
    <Glass as="section" aria-labelledby="timeline-title" className={`${styles.card} ${className}`}>
      <h2 id="timeline-title" className={styles.title}>
        When money should really arrive
      </h2>
      <div className={line ? styles.line : styles.rows} data-timeline={line ? 'line' : 'list'}>
        {items.length > 0 && <div className={styles.track} />}
        {/* A label that had to move away from its dot is joined to it by a thin line. */}
        {line && (
          <svg className={styles.joins} aria-hidden="true">
            {line.places.map(({ side, left }, index) => {
              const { dot = 0, width = 0 } = line.labels[index] ?? {}
              if (dot >= left && dot <= left + width) return null
              const end = dot < left ? left + 8 : left + width - 8
              const [from, to] = side === 'above' ? [54, 42] : [70, 78]
              return <line key={items[index]?.key} x1={dot} y1={from} x2={end} y2={to} />
            })}
          </svg>
        )}
        <ul ref={list} className={styles.items}>
          {items.map(({ key, name, on, amount }, index) => {
            const place = line?.places[index]
            const label = line?.labels[index]
            return (
              <li key={key} className={styles.item}>
                <span
                  className={`${styles.dot} ${amount > 0 ? styles.moneyIn : ''}`}
                  style={label && { left: label.dot }}
                />
                <span
                  className={styles.label}
                  data-label
                  data-side={place?.side}
                  style={place && label && { left: place.left, width: label.width }}
                >
                  <span className={styles.name} data-measure>
                    {name}
                  </span>{' '}
                  <strong className={styles.amount} data-measure>
                    {amount > 0 ? '+' : ''}
                    {formatRupees(amount)}
                  </strong>{' '}
                  <span className={styles.date}>{formatDate(on)}</span>
                </span>
              </li>
            )
          })}
        </ul>
        {!items.length && (
          <p className={styles.empty}>No bills or payments before {formatDate(addDays(data.today, DAYS_AHEAD))}.</p>
        )}
      </div>
      <div className={styles.ends} data-hidden={!line || undefined}>
        <span>Today, {formatDate(data.today)}</span>
        <span>{formatDate(addDays(data.today, DAYS_AHEAD))}</span>
      </div>
    </Glass>
  )
}
