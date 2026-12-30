// A labelled slider that shows its value. Plan uses it for monthly spending.
// It works on plain numbers. The screen decides what they mean and how to write them.
import { useId } from 'react'
import styles from './Slider.module.css'

type SliderProps = {
  label: string
  value: number
  // The value in words, such as ₹5,000. Shown on screen and read out.
  valueText: string
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}

export function Slider({ label, value, valueText, min, max, step, onChange }: SliderProps) {
  const id = useId()
  return (
    <div className={styles.slider}>
      <label className={styles.name} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={styles.track}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <span className={styles.value}>{valueText}</span>
    </div>
  )
}
