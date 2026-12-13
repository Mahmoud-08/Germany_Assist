import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { BrowserRouter } from 'react-router'
import App from './App.tsx'
import { startAccountSync } from './lib/account'
import { restoreSession } from './lib/auth'

// Still logged in from last time? Asks the API with the refresh cookie (GM-41). Started here, once,
// before the first render, instead of in an effect that StrictMode would run twice.
startAccountSync() // the profile and checklist follow whoever is logged in (GM-42)
void restoreSession()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
