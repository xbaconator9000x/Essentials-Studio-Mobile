import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isWebApp } from './services/runtime.ts'
import { applyTheme } from './services/theme.ts'
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx'
import { SaveFileSheet } from './components/shared/SaveFileSheet.tsx'
import { canUpdate, checkForUpdate, startWebUpdates } from './services/appUpdate.ts'
import { WebStart } from './web/WebStart.tsx'

applyTheme()

if (isWebApp && import.meta.env.PROD && 'serviceWorker' in navigator) {
  startWebUpdates().catch((error: unknown) => {
    console.warn('Offline use is not available:', error)
  })
}

if (canUpdate()) {
  if (!isWebApp) void checkForUpdate(true)
  // Left open for days, it would never hear of one.
  let last = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - last < 3_600_000) return
    last = Date.now()
    void checkForUpdate(true)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary name="Essentials Studio">
      {isWebApp ? <WebStart><App /><SaveFileSheet /></WebStart> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
