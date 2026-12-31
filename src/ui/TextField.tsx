// A one-line text box with a visible label. Forms on Owed and Activity use it.
import { useId, type InputHTMLAttributes } from 'react'
import styles from './TextField.module.css'

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> & {
  label: string
  // Help shown under the box and read out with it.
  note?: string
  // What is wrong with the value. It takes the place of the note.
  error?: string
}

export function TextField({ label, note, error, type = 'text', ...rest }: TextFieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  const help = error ?? note
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        type={type}
        aria-describedby={help ? noteId : undefined}
        aria-invalid={error ? true : undefined}
        {...rest}
      />
      {help && (
        <p id={noteId} className={error ? styles.error : styles.note}>
          {help}
        </p>
      )}
    </div>
  )
}
