// The screens, in menu order. AppRoutes.tsx makes a route for each one and AppShell.tsx makes the
// menus and picks the scene.
import type { SceneName } from '../ui/Scene'

export type Page = { path: string; name: string; scene: SceneName }

export const today: Page = { path: '/', name: 'Today', scene: 'today' }
export const owed: Page = { path: '/owed', name: 'Owed', scene: 'sky' }
export const activity: Page = { path: '/activity', name: 'Activity', scene: 'sky' }
export const plan: Page = { path: '/plan', name: 'Plan', scene: 'sky' }
export const assistant: Page = { path: '/assistant', name: 'Assistant', scene: 'assistant' }

/**
 * The one setting for the assistant. It is off until the screen is built: it is then in no menu, and
 * /assistant opens Today like any address that does not exist. Tests turn it on to check both.
 */
export const settings = { showAssistant: false }

/** The screens that can be opened now. */
export const shownPages = (): Page[] =>
  settings.showAssistant ? [today, owed, activity, plan, assistant] : [today, owed, activity, plan]
