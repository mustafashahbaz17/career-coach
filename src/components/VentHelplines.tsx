// Helplines for the Vent space (full page and pop-up). Numbers live in src/lib/helplines.ts.
import { EMERGENCY, HELPLINES, type Helpline } from '../lib/helplines'

// Shown right above Coach Capy's reply when the safety check says the student may need more than a chat.
export function HelplineCard() {
  return (
    <div className="vent-crisis" role="alert">
      <b>You don’t have to handle this alone.</b>
      <p className="small" style={{ margin: '.25em 0 .5em' }}>Please talk to a person who can help, today. These are free:</p>
      <HelplineList withEmergency />
    </div>
  )
}

export function HelplineList({ withEmergency }: { withEmergency?: boolean }) {
  const list: Helpline[] = withEmergency ? [EMERGENCY, ...HELPLINES] : HELPLINES
  return (
    <ul className="vent-lines">
      {list.map((h) => (
        <li key={h.name}>
          <a href={`tel:${h.dial}`}><b>{h.number}</b></a> <span>{h.name}</span>
          <span className="small muted helpline-note">{h.note}</span>
        </li>
      ))}
    </ul>
  )
}
