// The frame around every new screen: the scene, the menu, the light switch and the message shown
// when the saved demo was damaged.
// AppRoutes.tsx renders the current screen inside it, through Outlet.
// Phones get the bottom bar and desktops the top one. AppShell.module.css shows one and
// hides the other, which also hides it from screen readers and the keyboard.
// Which screens are in the menus comes from pages.ts.
import { useLayoutEffect, useRef, useState } from 'react'
import { matchPath, NavLink, NavigationType, Outlet, useLocation, useNavigationType } from 'react-router'
import { useLunex } from '../lib/store/useLunex'
import { Button } from '../ui/Button'
import { Glass } from '../ui/Glass'
import { Scene } from '../ui/Scene'
import styles from './AppShell.module.css'
import { readLight, saveLight } from './light'
import { assistant, shownPages, today } from './pages'

export function AppShell() {
  const [theme, setTheme] = useState(readLight)
  const { wasDamaged, store } = useLunex()
  const { pathname } = useLocation()
  const pages = shownPages()
  const page = pages.find(({ path }) => matchPath(path, pathname)) ?? today
  const isDay = theme === 'day'

  function switchLight() {
    const next = isDay ? 'night' : 'day'
    setTheme(next)
    saveLight(next)
  }

  return (
    <div className={`lunex ${styles.shell}`} data-theme={theme} data-page={page.name}>
      <div className={styles.backdrop} data-page={page.name}>
        <Scene name={page.scene} />
      </div>

      <header className={styles.header}>
        <span className={styles.brand}>Lunex</span>
        <Glass as="nav" aria-label="Main" className={styles.topMenu}>
          {pages.map(({ path, name }) => (
            <NavLink key={path} to={path} end className={styles.topLink} data-name={name}>
              {name}
            </NavLink>
          ))}
        </Glass>
        <Button
          variant="glass"
          className={styles.lightSwitch}
          aria-label={isDay ? 'Switch to night light' : 'Switch to day light'}
          onClick={switchLight}
        >
          <SunIcon />
          <span className={styles.lightName}>{isDay ? 'Day' : 'Night'}</span>
        </Button>
      </header>

      {wasDamaged && (
        <div role="status" className={styles.notice}>
          <p>Your saved demo was damaged, so we started again from the sample.</p>
          <Button variant="secondary" onClick={() => store.dismissDamaged()}>
            OK
          </Button>
        </div>
      )}

      <main className={styles.main}>
        <StartAtTop key={pathname} />
        <Outlet />
      </main>

      {/* Phones: the same picture again, only the part behind the menu. Content scrolls away under
          it, so nothing shows through the menu. */}
      <div className={`${styles.backdrop} ${styles.behindBar}`} data-page={page.name}>
        <Scene name={page.scene} />
      </div>
      <nav aria-label="Main" className={styles.bottomBar}>
        <Glass className={styles.tabs}>
          {pages
            .filter((item) => item !== assistant)
            .map(({ path, name }) => (
              <NavLink key={path} to={path} end className={styles.tab}>
                {name}
              </NavLink>
            ))}
        </Glass>
        {pages.includes(assistant) && (
          <NavLink to={assistant.path} className={styles.ask}>
            Ask
          </NavLink>
        )}
      </nav>
    </div>
  )
}

/**
 * Opens each screen at its top, even when the last one was scrolled down. The key makes a new one
 * for every screen. Back, forward and reload keep the place the browser remembers. It runs before
 * a screen's own effects, so Owed can still scroll to the reminder that was asked for.
 */
function StartAtTop() {
  const cameBy = useRef(useNavigationType())
  useLayoutEffect(() => {
    if (cameBy.current !== NavigationType.Pop) window.scrollTo(0, 0)
  }, [])
  return null
}

function SunIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <circle cx="10" cy="10" r="3.6" />
      <path d="M10 1.8v1.8M10 16.4v1.8M1.8 10h1.8M16.4 10h1.8M4.2 4.2l1.3 1.3M14.5 14.5l1.3 1.3M15.8 4.2l-1.3 1.3M5.5 14.5l-1.3 1.3" />
    </svg>
  )
}
