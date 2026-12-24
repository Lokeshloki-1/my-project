import '@fontsource-variable/noto-sans-tamil/index.css'
import '@fontsource-variable/sora/index.css'
import { MotionConfig } from 'framer-motion'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import Crash from './components/Crash'
import './index.css'
import { AuthProvider } from './lib/auth'
import { ToastProvider } from './lib/toast'

document.documentElement.dataset.theme = localStorage.getItem('mark_theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastProvider>
          <Crash><AuthProvider><App /></AuthProvider></Crash>
        </ToastProvider>
      </BrowserRouter>
    </MotionConfig>
  </StrictMode>,
)
