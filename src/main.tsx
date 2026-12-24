import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyTheme } from './services/theme.ts'
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx'

applyTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary name="Essentials Studio">
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
