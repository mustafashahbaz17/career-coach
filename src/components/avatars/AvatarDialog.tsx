// "Change picture": a button showing the student's capybara that opens a dialog with the picker.
// Uses the browser's own <dialog> (Esc closes it, focus stays inside, the page behind can't be clicked).
// Saving updates the account; the new picture shows everywhere at once (AuthProvider hears USER_UPDATED).
import { useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { avatarName, avatarOf, saveAvatar } from '../../lib/avatar'
import AvatarPicker from './AvatarPicker'
import CapyAvatar from './CapyAvatar'

export default function AvatarDialog({ size = 64 }: { size?: number }) {
  const { session } = useAuth()
  const current = avatarOf(session)
  const ref = useRef<HTMLDialogElement>(null)
  const [pick, setPick] = useState(current)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function open() {
    setPick(current)
    setError('')
    ref.current?.showModal()
  }

  async function save() {
    if (pick === current) return ref.current?.close()
    setBusy(true)
    const err = await saveAvatar(pick)
    setBusy(false)
    if (err) return setError(err)
    ref.current?.close()
  }

  return (
    <>
      <button type="button" className="capy-change" onClick={open} aria-label={`Your picture: ${avatarName(current)}. Change it`}>
        <CapyAvatar avatar={current} size={size} />
        <span className="capy-change-tag" aria-hidden="true">Change</span>
      </button>

      <dialog ref={ref} className="capy-dialog" aria-labelledby="capy-dialog-h">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 id="capy-dialog-h" style={{ fontSize: 22, margin: 0 }}>Your profile picture</h2>
          <button type="button" className="x" onClick={() => ref.current?.close()} aria-label="Close">×</button>
        </div>
        <AvatarPicker value={pick} onChange={setPick} legend="Pick a capybara" />
        {error && <div className="err" role="alert" style={{ marginTop: 12 }}>{error}</div>}
        <div className="row" style={{ gap: 10, marginTop: 16, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button type="button" className="btn pri" onClick={save} disabled={busy}>
            {busy ? <><span className="spinner" /> Saving…</> : 'Save picture'}
          </button>
        </div>
      </dialog>
    </>
  )
}
