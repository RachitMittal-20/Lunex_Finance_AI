// The app's button, and a link that looks like one. Used by the shell and every screen.
import type { ComponentProps } from 'react'
import { Link, type LinkProps } from 'react-router'
import styles from './Button.module.css'

// primary: the main action. secondary: outlined. text: underlined words. glass: on a Scene.
type Variant = 'primary' | 'secondary' | 'text' | 'glass'

const looks = (variant: Variant, className: string) => `${styles.button} ${styles[variant]} ${className}`

type ButtonProps = ComponentProps<'button'> & { variant?: Variant }

export function Button({ variant = 'primary', className = '', ...rest }: ButtonProps) {
  // type="button" by default, so a button inside a form never submits it by accident.
  return <button type="button" className={looks(variant, className)} {...rest} />
}

/** For opening another screen. It stays a real link, so it can open in a new tab. */
export function ButtonLink({ variant = 'primary', className = '', ...rest }: LinkProps & { variant?: Variant }) {
  return <Link className={looks(variant, className)} {...rest} />
}
