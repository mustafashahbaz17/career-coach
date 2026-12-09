// The capybara grid. Each capybara is a real radio button (arrow keys move between them, Space picks),
// shown as a round picture. The chosen one gets an orange ring and a tick; its name shows underneath.
// Used on sign-up and in the "Change picture" dialog.
import { useId } from 'react'
import { CAPY_AVATARS } from './capyAvatars'
import CapyAvatar from './CapyAvatar'

type Props = {
  value: string
  onChange: (key: string) => void
  legend?: string
  hint?: string
}

export default function AvatarPicker({ value, onChange, legend = 'Pick your capybara', hint }: Props) {
  const name = useId()
  const chosen = CAPY_AVATARS.find((a) => a.key === value) || CAPY_AVATARS[0]
  return (
    <fieldset className="capy-pick">
      <legend className="label">{legend}</legend>
      {hint && <p className="small muted capy-pick-hint">{hint}</p>}
      <div className="capy-grid">
        {CAPY_AVATARS.map((a) => (
          <label key={a.key} className="capy-opt" title={a.name}>
            <input
              type="radio"
              name={name}
              value={a.key}
              checked={a.key === chosen.key}
              onChange={() => onChange(a.key)}
            />
            <CapyAvatar avatar={a.key} size={64} />
            <span className="sr-only">{a.name}</span>
            <span className="capy-tick" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5 L6.5 11.5 L12.5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          </label>
        ))}
      </div>
      <p className="capy-chosen" aria-live="polite">
        <CapyAvatar avatar={chosen.key} size={28} />
        <span><b>{chosen.name}</b><span className="muted"> · you can change this later</span></span>
      </p>
    </fieldset>
  )
}
