// The moon. The bright part is money you can spend, the dim part is money you are owed.
// It never means anything else. Colours come from src/styles/tokens.css.
import { useId } from 'react'
import styles from './Moon.module.css'

type MoonProps = {
  // The bright share, from 0 (all dim) to 1 (full).
  value: number
  // What a screen reader says. Screens pass the real amounts here.
  description?: string
}

// x, y, radius and opacity of each crater, from the mockups.
const craters = [
  [-24, -14, 11, 0.7],
  [-10, -32, 6, 0.6],
  [-31, 14, 7, 0.55],
  [-8, 22, 12, 0.6],
  [8, -8, 8, 0.5],
  [-22, 34, 4, 0.6],
  [26, 12, 10, 0.6],
] as const

// The outline of the bright part: down the edge of the disc, then back up the curved shadow line.
function litPath(share: number) {
  const curve = (50 * Math.abs(1 - 2 * share)).toFixed(2)
  const bulge = share > 0.5 ? 0 : 1
  return `M0 -50 A50 50 0 0 0 0 50 A${curve} 50 0 0 ${bulge} 0 -50 Z`
}

export function Moon({ value, description }: MoonProps) {
  const clipId = useId()
  // Out of range or missing values must not draw a broken moon.
  const share = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
  const label =
    description ??
    `Moon ${Math.round(share * 100)}% bright. The bright part is money you can spend, the dim part is money you are owed`

  return (
    <div className={styles.moon}>
      <div className={styles.glow} />
      <svg className={styles.disc} viewBox="-52 -52 104 104" role="img" aria-label={label}>
        <circle className={styles.dim} r="50" />
        {/* Nothing to spend means no bright part. A small amount still shows as a thin edge. */}
        {share > 0 && (
          <>
            <clipPath id={clipId}>
              <path d={litPath(Math.max(0.02, share))} />
            </clipPath>
            <g clipPath={`url(#${clipId})`}>
              <circle className={styles.lit} r="51" />
              <g className={styles.craters}>
                {craters.map(([x, y, radius, opacity]) => (
                  <circle key={`${x},${y}`} cx={x} cy={y} r={radius} opacity={opacity} />
                ))}
              </g>
            </g>
          </>
        )}
      </svg>
    </div>
  )
}
