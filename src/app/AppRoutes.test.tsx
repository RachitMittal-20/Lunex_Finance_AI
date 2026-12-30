// @vitest-environment jsdom
// Checks the route table in src/app/AppRoutes.tsx with a stand-in for the old dashboard.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from './AppRoutes'

afterEach(cleanup)

describe('routes', () => {
  it.each(['/', '/anything/else'])('shows the old dashboard at %s', (path) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes legacy={<p>Old dashboard</p>} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Old dashboard')).toBeTruthy()
  })
})
