import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/fraunces/opsz-italic.css'
import '@fontsource-variable/manrope/index.css'
import './styles.css'
import App from './App'
import { LoyaltyProvider } from './store'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LoyaltyProvider>
        <App />
      </LoyaltyProvider>
    </BrowserRouter>
  </StrictMode>,
)
