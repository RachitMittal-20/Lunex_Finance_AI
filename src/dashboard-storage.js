// Keeps the visitor's dashboard in their own browser. Nothing is sent to a server.
// App.jsx loads from here once at start and saves after every change.
import { hydrateDashboardState, serializeDashboardState } from './dashboard-utils.js'

const STORAGE_KEY = 'lunex:dashboard'

// Returns the saved dashboard, or the sample data from src/data.js on a first visit.
// Reading can fail when storage is blocked or the saved text is damaged. Sample data is used then too.
export function loadDashboardState() {
  try {
    return hydrateDashboardState(JSON.parse(window.localStorage.getItem(STORAGE_KEY)))
  } catch {
    return hydrateDashboardState(null)
  }
}

// Returns true if the save worked. It can fail when storage is full or blocked.
export function saveDashboardState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeDashboardState(state)))
    return true
  } catch {
    return false
  }
}
