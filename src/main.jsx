// Browser entry point, loaded by index.html. Starts the router from src/app/AppRoutes.tsx
// and hands it the old dashboard, which is downloaded only when someone opens /old.
// Also makes the one store that every screen shares.
import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AppRoutes } from './app/AppRoutes'
import { DemoStore } from './lib/store/DemoStore'
import { LunexProvider } from './lib/store/useLunex'
import './styles/base.css'

const OldDashboard = lazy(() => import('./OldDashboard'))

const store = new DemoStore()
store.load()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LunexProvider store={store}>
        <AppRoutes
          legacy={
            <Suspense fallback={null}>
              <OldDashboard />
            </Suspense>
          }
        />
      </LunexProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
