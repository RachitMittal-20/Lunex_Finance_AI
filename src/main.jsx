// Browser entry point, loaded by index.html. Starts the router from src/app/AppRoutes.tsx and
// makes the one store that every screen shares.
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AppRoutes } from './app/AppRoutes'
import { DemoStore } from './lib/store/DemoStore'
import { LunexProvider } from './lib/store/useLunex'
import './styles/base.css'

const store = new DemoStore()
store.load()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LunexProvider store={store}>
        <AppRoutes />
      </LunexProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
