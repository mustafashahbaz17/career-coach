// Entry point: loads the design styles and starts the app.
// Fonts are bundled with the site (no outside font service): Bricolage Grotesque for headings, Atkinson Hyperlegible for text.
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import '@fontsource/atkinson-hyperlegible/400-italic.css'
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
import './styles/refresh.css'
import './styles/dark.css'
import './styles/apple-theme.css' // Apple feel in Career Coach colours: loaded last so it wins (replaces contrast.css)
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
