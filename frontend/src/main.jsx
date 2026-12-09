import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme.css'
import './components/AcademicStructureLayoutFix.css'
import './components/AcademicStructureFinalLayout.css'
import App from './App.jsx'
import { installAxiosCache, scheduleBackgroundPrefetch } from './lib/axiosCache.js'

installAxiosCache()
scheduleBackgroundPrefetch()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
