// Browser entry point, loaded by index.html. Starts the router from src/app/AppRoutes.tsx and
// makes the one store that every screen shares.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AppRoutes } from './app/AppRoutes'
import { DemoStore } from './lib/store/DemoStore'
import { LunexProvider } from './lib/store/useLunex'
import './styles/base.css'

// The <div id="root"> in index.html.
const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

const store = new DemoStore()
store.load()

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <LunexProvider store={store}>
        <AppRoutes />
      </LunexProvider>
    </BrowserRouter>
  </StrictMode>,
)
