// Unsaved-work guard. A page that holds work the student would lose calls useUnsavedWork(true, 'what would be lost').
// While it is set: closing or refreshing the tab asks first, and so do links inside the app and the Go Back button.
// (The browser's own back button inside the app can't be intercepted with this kind of router; it is not covered.)
import { useEffect } from 'react'

let message: string | null = null
let ask: ((go: () => void) => void) | null = null

export const hasUnsavedWork = () => message !== null

// Run `go` now, or after the student confirms in the dialog if there is unsaved work.
export function requestLeave(go: () => void) {
  if (message === null || !ask) { go(); return }
  ask(go)
}
export function currentUnsavedMessage() { return message }
export function registerLeaveDialog(fn: ((go: () => void) => void) | null) { ask = fn }

export function useUnsavedWork(dirty: boolean, what = 'You have work on this page that isn’t saved yet.') {
  useEffect(() => {
    if (!dirty) return
    message = what
    return () => { if (message === what) message = null }
  }, [dirty, what])
}
