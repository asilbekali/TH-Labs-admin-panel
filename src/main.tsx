import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './business.css'
import './workspace.css'
import { installMicroInteractions } from './lib/micro'
import App from './App.tsx'

installMicroInteractions()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
