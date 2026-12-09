// Easter egg: click the logo three times quickly and Coach Capy pops up at the bottom of the screen for a little dance with confetti.
import { useEffect, useState } from 'react'
import BaraPose from './mascot/BaraPose'
import { confetti } from '../lib/confetti'

export const DANCE_EVENT = 'capy-dance'

export default function CapyDance() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let t = 0
    const go = () => {
      setOn(true)
      window.setTimeout(() => confetti(null, 60), 350)
      clearTimeout(t)
      t = window.setTimeout(() => setOn(false), 3400)
    }
    window.addEventListener(DANCE_EVENT, go)
    return () => { window.removeEventListener(DANCE_EVENT, go); clearTimeout(t) }
  }, [])
  if (!on) return null
  return (
    <div className="capy-dance" aria-hidden="true">
      <div className="capy-dance-in"><BaraPose pose="offer" size={170} motion="none" noOranges /></div>
    </div>
  )
}
