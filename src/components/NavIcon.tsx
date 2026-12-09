// Small line icons for the top bar, the More menu and the settings menu.
// One icon per page address; they inherit the text colour (stroke="currentColor").
// Decorative only (aria-hidden): the text label next to each icon is what screen readers read.
const PATHS: Record<string, string[]> = {
  // dashboard: four tiles
  '/dashboard': ['M4 4h7v7H4z', 'M13 4h7v4h-7z', 'M13 10h7v10h-7z', 'M4 13h7v7H4z'],
  // matches: magnifier (same as the dashboard tool tile)
  '/matches': ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  // tracker: kanban columns
  '/tracker': ['M4 4h4v16H4z', 'M10 4h4v10h-4z', 'M16 4h4v13h-4z'],
  // CV studio: page with lines
  '/cv': ['M6 3h9l4 4v14H6z', 'M14 3v5h5', 'M9 12h7', 'M9 16h7'],
  // coach: speech bubble
  '/coach': ['M4 5h16v11H9l-5 4z', 'M8 10h8', 'M8 13h5'],
  // my account: person
  '/account': ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21c0-4 4-6 8-6s8 2 8 6'],
  // settings: sliders
  '/settings': ['M4 7h10', 'M18 7h2', 'M16 5v4', 'M4 17h4', 'M12 17h8', 'M10 15v4'],
  // interview practice: microphone
  '/interview': ['M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z', 'M6 11a6 6 0 0 0 12 0', 'M12 17v4', 'M9 21h6'],
  // negotiation help: envelope (same as the dashboard tool tile: it drafts an email)
  '/negotiate': ['M3 6h18v12H3z', 'M3 7l9 6 9-6'],
  // outfit & photo check: camera
  '/look-check': ['M4 8h3l2-3h6l2 3h3v11H4z', 'M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'],
  // vent space: shield (same as the dashboard tool tile: a safe space)
  '/vent': ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'],
  // history: clock with arrow back
  '/history': ['M4 12a8 8 0 1 0 2.3-5.7', 'M4 4v4h4', 'M12 8v4l3 2'],
  // pricing: tag
  '/pricing': ['M3 12V4h8l10 10-8 8z', 'M7.5 8h.01'],
  // admin: key
  '/admin': ['M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M11 11h10', 'M17 11v3', 'M20 11v2'],
  // appearance: half moon
  appearance: ['M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z'],
  // reminders: bell
  reminders: ['M6 16V11a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4'],
  // email: envelope
  email: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'],
  // password: lock
  password: ['M6 11h12v10H6z', 'M8 11V8a4 4 0 0 1 8 0v3'],
  // delete account: bin
  delete: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 14h10l1-14'],
  // sign out: door + arrow
  signout: ['M10 4H5v16h5', 'M14 8l4 4-4 4', 'M18 12H9'],
}

export default function NavIcon({ name, size = 16 }: { name: string; size?: number }) {
  const d = PATHS[name]
  if (!d) return null
  return (
    <svg className="nav-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {d.map((p) => <path key={p} d={p} />)}
    </svg>
  )
}
