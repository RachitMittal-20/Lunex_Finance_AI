// Browser entry point, loaded by index.html. Starts the router from src/app/AppRoutes.tsx
// and hands it the old dashboard, which is downloaded only when someone opens /old.
import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AppRoutes } from './app/AppRoutes'
import './styles/base.css'

const OldDashboard = lazy(() => import('./OldDashboard'))

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppRoutes
        legacy={
          <Suspense fallback={null}>
            <OldDashboard />
          </Suspense>
        }
      />
    </BrowserRouter>
  </React.StrictMode>,
)
