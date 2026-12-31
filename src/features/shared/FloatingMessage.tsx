// The message that floats just above the menu, such as "Northline Labs paid" with its Undo.
// Owed, Activity and Plan use it. It looks like the shell's own message and never moves the page.
import type { ReactNode, Ref } from 'react'
import styles from './FloatingMessage.module.css'

interface FloatingMessageProps {
  /** False keeps the words for screen readers only. */
  isShown: boolean
  /** So a screen can move the keyboard here after Undo. */
  ref?: Ref<HTMLDivElement>
  children: ReactNode
}

// It is always on the page, also when empty, because screen readers only announce changes inside
// something that was already there.
export function FloatingMessage({ isShown, ref, children }: FloatingMessageProps) {
  return (
    <div ref={ref} role="status" tabIndex={-1} className={isShown ? styles.message : styles.unseenMessage}>
      {children}
    </div>
  )
}
