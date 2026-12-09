// Light / dark switch for the navbar. Every visit starts in light mode; dark only turns on if the visitor picks it, and then it is remembered.
// The attribute is set early in index.html (so there's no flash); this button just flips it. It lives on the Account settings page.
import { useState } from 'react'

type Theme = 'light' | 'dark'
const KEY = 'cc-theme'

function current(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
}

export default function ThemeToggle({ labelled = false }: { labelled?: boolean }) {
  const [theme, setTheme] = useState<Theme>(current)
  function flip() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.setAttribute('data-theme', next)
    try { localStorage.setItem(KEY, next) } catch { /* private mode: it just won't be remembered */ }
    setTheme(next)
  }
  const dark = theme === 'dark'
  return (
    <button type="button" className={`theme-toggle${labelled ? ' on-card' : ''}`} onClick={flip} aria-pressed={dark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
          : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
      </svg>
      {labelled && <span>{dark ? 'Switch to light' : 'Switch to dark'}</span>}
    </button>
  )
}
