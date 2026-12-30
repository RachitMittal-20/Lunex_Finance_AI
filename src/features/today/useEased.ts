// Moves a number on screen smoothly to its new value. Today.tsx uses it for the big amount and
// the moon, so a client paying is easy to see. It only changes what is drawn: the real amounts
// stay whole paise in the engine's summary.
import { useEffect, useRef, useState } from 'react'

/** Under 600ms, with room for the first frame and a slow one. */
const DURATION = 500

export function useEased(target: number): number {
  const [shown, setShown] = useState(target)
  // The value on screen right now. A change that comes halfway starts from here.
  const current = useRef(target)

  useEffect(() => {
    const from = current.current
    if (from === target) return
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let start: number | null = null
    let frame = requestAnimationFrame(function step(now) {
      start ??= now
      const progress = isStill ? 1 : Math.min(1, (now - start) / DURATION)
      // Fast at first and slow at the end. The last step is exactly the target.
      current.current = progress < 1 ? from + (target - from) * (1 - (1 - progress) ** 3) : target
      setShown(current.current)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target])

  return shown
}

/** The same for money. In between it shows whole rupees, so no paise flicker past. */
export function useEasedMoney(target: number): number {
  const shown = useEased(target)
  return shown === target ? target : Math.round(shown / 100) * 100
}
