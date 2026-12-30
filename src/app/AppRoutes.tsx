// The route table for the app. src/main.jsx renders it inside a BrowserRouter.
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Today } from '../features/today/Today'
import { AppShell } from './AppShell'
import { pages, today } from './pages'
import { TitlePage } from './TitlePage'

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
          <Route key={path} path={path} element={path === today.path ? <Today /> : <TitlePage title={name} />} />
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
