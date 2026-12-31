// A row of buttons where one is always chosen, such as Friendly and Firm on Owed, or Nobody pays
// and They pay as usual on Plan.
import styles from './Choices.module.css'

interface ChoicesProps<Value extends string> {
  /** What the choice is about, for screen readers. */
  label: string
  options: readonly (readonly [value: Value, name: string])[]
  value: Value
  onChoose: (value: Value) => void
  className?: string
}

export function Choices<Value extends string>({ label, options, value, onChoose, className = '' }: ChoicesProps<Value>) {
  return (
    <div className={`${styles.choices} ${className}`} role="group" aria-label={label}>
      {options.map(([option, name]) => (
        <button
          key={option}
          type="button"
          className={styles.choice}
          aria-pressed={option === value}
          onClick={() => onChoose(option)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}
