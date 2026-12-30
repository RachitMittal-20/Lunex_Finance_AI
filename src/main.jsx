// Browser entry point, loaded by index.html. Starts the router from src/app/AppRoutes.tsx
// and hands it the old dashboard (src/App.jsx), which still uses src/styles.css.
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { AppRoutes } from './app/AppRoutes'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppRoutes legacy={<App />} />
    </BrowserRouter>
  </React.StrictMode>,
)
