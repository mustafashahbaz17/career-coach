// Entry point: loads the design styles and starts the app.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './styles/design.css'
import './styles/extra.css'
import './styles/tokens.css'
import './styles/editorial.css'
import './styles/marketing.css'
import './styles/polish.css'
import './styles/green.css'
import App from './App'
import { AuthProvider } from './auth/AuthProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
