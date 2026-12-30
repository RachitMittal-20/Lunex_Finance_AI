// The route table for the app. src/main.jsx renders it inside a BrowserRouter.
// New screens get their own route above the catch-all, built from src/features.
import type { ReactNode } from 'react'
import { Route, Routes } from 'react-router'

type AppRoutesProps = {
  // The old dashboard (src/App.jsx). It answers every path until the new screens replace it.
  legacy: ReactNode
}

export function AppRoutes({ legacy }: AppRoutesProps) {
  return (
    <Routes>
      <Route path="*" element={legacy} />
    </Routes>
  )
}
