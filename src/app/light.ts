// Remembers the night or day choice in this browser. AppShell.tsx uses it.
// It is separate from the demo data, so resetting the demo keeps the light.
export type Light = 'night' | 'day'

const LIGHT_KEY = 'lunex:light'

/** The saved choice, or night on a first visit. */
export function readLight(): Light {
  try {
    return localStorage.getItem(LIGHT_KEY) === 'day' ? 'day' : 'night'
  } catch {
    return 'night'
  }
}

export function saveLight(light: Light) {
  try {
    localStorage.setItem(LIGHT_KEY, light)
  } catch {
    // Storage is full or blocked. The choice lasts until the page closes.
  }
}
