import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/fraunces/opsz-italic.css'
import '@fontsource-variable/manrope/index.css'
import './styles.css'
import App from './App'
import { LoyaltyProvider } from './store'

// Static hosts with no rewrite rules (e.g. a shared preview) use hash URLs: build with VITE_HASH_ROUTER=1.
const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <LoyaltyProvider>
        <App />
      </LoyaltyProvider>
    </Router>
  </StrictMode>,
)
