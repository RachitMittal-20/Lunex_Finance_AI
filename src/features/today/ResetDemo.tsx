// The end of the page: says this is sample data and can start the demo again. It asks first,
// because a reset can't be undone. Today.tsx shows it.
import { useState } from 'react'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Glass } from '../../ui/Glass'
import styles from './Today.module.css'

export function ResetDemo() {
  const { store } = useLunex()
  const [step, setStep] = useState<'start' | 'asking' | 'kept' | 'reset'>('start')
  // Only the demo's store can be reset.
  if (!store.reset) return null

  const words = {
    start: 'This is sample data.',
    kept: 'This is sample data.',
    asking: 'Start again from the sample? Your changes will be lost.',
    reset: 'This is sample data. The demo was reset.',
  }
  return (
    <Glass className={styles.reset}>
      <p aria-live="polite">{words[step]}</p>
      {/* The button that was pressed goes away, so autoFocus gives the keyboard its new place. */}
      {step === 'asking' ? (
        <div className={styles.buttons}>
          <Button
            variant="secondary"
            onClick={() => {
              store.reset?.()
              setStep('reset')
            }}
          >
            Yes, reset
          </Button>
          <Button variant="secondary" autoFocus onClick={() => setStep('kept')}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="secondary" autoFocus={step !== 'start'} onClick={() => setStep('asking')}>
          Reset demo
        </Button>
      )}
    </Glass>
  )
}
