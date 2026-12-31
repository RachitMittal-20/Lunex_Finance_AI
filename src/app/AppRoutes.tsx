// The route table for the app. src/main.tsx renders it inside a BrowserRouter.
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Activity } from '../features/activity/Activity'
import { Owed } from '../features/owed/Owed'
import { Plan } from '../features/plan/Plan'
import { Today } from '../features/today/Today'
import { AppShell } from './AppShell'
import { activity, owed, plan, shownPages, today } from './pages'
import { TitlePage } from './TitlePage'

// The screens that are built so far. The others show only their title.
const screens = new Map<string, ReactNode>([
  [today.path, <Today key="today" />],
  [owed.path, <Owed key="owed" />],
  [activity.path, <Activity key="activity" />],
  [plan.path, <Plan key="plan" />],
])

// The component page. The build turns import.meta.env.DEV into false, which drops the import,
// so the page is not in the production files. e2e/shell.spec.ts checks that.
const UiPage = import.meta.env.DEV ? lazy(() => import('../dev/UiPage')) : null

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        {shownPages().map(({ path, name }) => (
          <Route key={path} path={path} element={screens.get(path) ?? <TitlePage title={name} />} />
        ))}
      </Route>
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
