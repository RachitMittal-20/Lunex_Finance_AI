// The five screens, in menu order. AppRoutes.tsx makes a route for each one and
// AppShell.tsx makes the menus and picks the scene.
import type { SceneName } from '../ui/Scene'

export type Page = { path: string; name: string; scene: SceneName }

export const today: Page = { path: '/', name: 'Today', scene: 'today' }
export const owed: Page = { path: '/owed', name: 'Owed', scene: 'sky' }
export const activity: Page = { path: '/activity', name: 'Activity', scene: 'sky' }
export const plan: Page = { path: '/plan', name: 'Plan', scene: 'sky' }
export const assistant: Page = { path: '/assistant', name: 'Assistant', scene: 'assistant' }

export const pages: Page[] = [
  today,
  owed,
  activity,
  plan,
  assistant,
]
