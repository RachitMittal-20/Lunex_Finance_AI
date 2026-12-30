// The translucent panel that holds content on top of a Scene. Used by the shell and the screens.
import type { HTMLAttributes } from 'react'
import styles from './Glass.module.css'

type GlassProps = HTMLAttributes<HTMLElement> & {
  // The HTML element to use, so a panel can also be a landmark.
  as?: 'div' | 'nav' | 'section' | 'aside'
}

export function Glass({ as: Element = 'div', className = '', ...rest }: GlassProps) {
  return <Element className={`${styles.glass} ${className}`} {...rest} />
}
