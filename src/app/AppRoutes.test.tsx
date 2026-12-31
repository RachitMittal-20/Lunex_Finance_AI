// @vitest-environment jsdom
// Checks the route table in src/app/AppRoutes.tsx and the shell around the new screens,
// with a stand-in for the old dashboard. Stylesheets are not applied here, so both menus
// are present. e2e/shell.spec.ts checks which one shows.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { DEMO_KEY, DemoStore } from '../lib/store/DemoStore'
import { LunexProvider } from '../lib/store/useLunex'
import { AppRoutes } from './AppRoutes'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function open(path: string) {
  const store = new DemoStore()
  store.load()
  return render(
    <LunexProvider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes legacy={<p>Old dashboard</p>} />
      </MemoryRouter>
    </LunexProvider>,
  )
}

// Both wordings are here for the same reason as both menus.
const planTitle = 'If nobody pays you, your money lasts If nobody pays, money lasts 34 days'

describe('routes', () => {
  it.each(['/old', '/old/anything/else'])('shows the old dashboard at %s, without the new shell', (path) => {
    open(path)
    expect(screen.getByText('Old dashboard')).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it.each([
    ['/', 'Left to spend until 9 April ₹18,000', 'today'],
    ['/owed', 'Owed to you ₹60,000', 'sky'],
    ['/owed/', 'Owed to you ₹60,000', 'sky'],
    ['/activity', 'Activity', 'sky'],
    ['/plan', planTitle, 'sky'],
    ['/assistant', 'Assistant', 'assistant'],
    ['/not/a/page', 'Left to spend until 9 April ₹18,000', 'today'],
  ])('at %s shows the title %s on the %s scene', (path, title, scene) => {
    const { container } = open(path)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
    expect(container.querySelector('[data-scene]')?.getAttribute('data-scene')).toBe(scene)
    expect(screen.queryByText('Old dashboard')).toBeNull()
  })

  it('has the component page in development', async () => {
    open('/dev/ui')
    expect(await screen.findByRole('region', { name: 'Components, night' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Components, day' })).toBeTruthy()
  })
})

describe('shell', () => {
  it('moves between screens and marks the current one', () => {
    open('/')
    fireEvent.click(screen.getAllByRole('link', { name: 'Plan' })[0] as HTMLElement)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(planTitle)
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual(['Plan', 'Plan'])
  })

  it('switches the light and keeps it on the next screen', () => {
    const { container } = open('/')
    const theme = () => container.querySelector('.lunex')?.getAttribute('data-theme')
    expect(theme()).toBe('night')
    fireEvent.click(screen.getByRole('button', { name: 'Switch to day light' }))
    expect(theme()).toBe('day')
    fireEvent.click(screen.getByRole('link', { name: 'Ask' }))
    expect(theme()).toBe('day')
    expect(screen.getByRole('button', { name: 'Switch to night light' })).toBeTruthy()
  })

  it('remembers the light on the next visit', () => {
    open('/')
    fireEvent.click(screen.getByRole('button', { name: 'Switch to day light' }))
    cleanup()
    const { container } = open('/')
    expect(container.querySelector('.lunex')?.getAttribute('data-theme')).toBe('day')
  })

  it('says when the saved demo was damaged, until the visitor presses OK', () => {
    localStorage.setItem(DEMO_KEY, 'damaged')
    open('/')
    expect(screen.getByRole('status').textContent).toContain('Your saved demo was damaged')
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
