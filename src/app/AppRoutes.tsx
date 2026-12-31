// The route table for the app. src/main.jsx renders it inside a BrowserRouter.
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Owed } from '../features/owed/Owed'
import { Plan } from '../features/plan/Plan'
import { Today } from '../features/today/Today'
import { AppShell } from './AppShell'
import { owed, pages, plan, today } from './pages'
import { TitlePage } from './TitlePage'

// The screens that are built so far. The others show only their title.
const screens = new Map<string, ReactNode>([
  [today.path, <Today key="today" />],
  [owed.path, <Owed key="owed" />],
  [plan.path, <Plan key="plan" />],
])

type AppRoutesProps = {
  // The old dashboard (src/OldDashboard.jsx). It stays on /old until the new screens replace it.
  legacy: ReactNode
}

// The component page. The build turns import.meta.env.DEV into false, which drops the import,
// so the page is not in the production files. e2e/shell.spec.ts checks that.
const UiPage = import.meta.env.DEV ? lazy(() => import('../dev/UiPage')) : null

export function AppRoutes({ legacy }: AppRoutesProps) {
  return (
    <Routes>
      <Route element={<AppShell />}>
        {pages.map(({ path, name }) => (
          <Route key={path} path={path} element={screens.get(path) ?? <TitlePage title={name} />} />
        ))}
      </Route>
      <Route path="/old/*" element={legacy} />
      {UiPage && (
        <Route
          path="/dev/ui"
          element={
            <Suspense fallback={null}>
              <UiPage />
            </Suspense>
          }
        />
      )}
      {/* An address that does not exist opens Today. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
