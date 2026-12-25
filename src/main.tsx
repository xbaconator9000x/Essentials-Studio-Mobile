import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isWebApp } from './services/runtime.ts'
import { applyTheme } from './services/theme.ts'
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx'
import { WebStart } from './web/WebStart.tsx'

applyTheme()

if (isWebApp && import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
    console.warn('Offline use is not available:', error)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary name="Essentials Studio">
      {isWebApp ? <WebStart><App /></WebStart> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
