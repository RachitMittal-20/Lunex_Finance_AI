// The app's button. Used by the shell (light switch) and every screen.
import type { ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  // primary: the main action. secondary: outlined. text: underlined words. glass: on a Scene.
  variant?: 'primary' | 'secondary' | 'text' | 'glass'
}

export function Button({ variant = 'primary', className = '', ...rest }: ButtonProps) {
  // type="button" by default, so a button inside a form never submits it by accident.
  return <button type="button" className={`${styles.button} ${styles[variant]} ${className}`} {...rest} />
}
