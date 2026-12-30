// The full-bleed picture behind a screen. It fills its parent, which must be positioned.
// Night or day comes from the data-theme around it, through --night-scene in tokens.css.
import skyDay from '../assets/scenes/sky-day.webp'
import skyNight from '../assets/scenes/sky-night.webp'
import tallDay from '../assets/scenes/tall-day.webp'
import tallNight from '../assets/scenes/tall-night.webp'
import wideDay from '../assets/scenes/wide-day.webp'
import wideNight from '../assets/scenes/wide-night.webp'
import styles from './Scene.module.css'

const sky = { day: skyDay, night: skyNight }
const tall = { day: tallDay, night: tallNight }
const wide = { day: wideDay, night: wideNight }

// The picture each kind of screen uses on desktop and on phones.
const scenes = {
  today: { desktop: wide, phone: tall },
  assistant: { desktop: wide, phone: sky },
  sky: { desktop: sky, phone: sky },
}

export type SceneName = keyof typeof scenes

export function Scene({ name }: { name: SceneName }) {
  const { desktop, phone } = scenes[name]
  return (
    <div className={styles.scene} data-scene={name} aria-hidden="true">
      {(['day', 'night'] as const).map((light) => (
        // 768px is the phone and desktop line used in every stylesheet.
        <picture key={light}>
          <source media="(min-width: 768px)" srcSet={desktop[light]} />
          <img className={`${styles.image} ${light === 'night' ? styles.night : ''}`} src={phone[light]} alt="" />
        </picture>
      ))}
    </div>
  )
}
