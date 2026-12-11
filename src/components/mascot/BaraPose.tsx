// Coach Capy in any of his five moods, used around the site:
//   hello    – onboarding welcome, empty pages ("nothing here yet")
//   offer    – celebrating (your career tracks are ready)
//   oops     – something didn't work (error messages, page not found)
//   deadline – deadlines (Tracker)
//   vent     – calm, take your time (Vent space)
// By default Coach Capy is decorative (hidden from screen readers) because the text next to him says what's
// going on. Pass `label` when he's the only thing explaining it.
// `motion`: 'idle' = slow gentle bob, 'pop' = springs in once, 'none' = still. All off with reduce-motion.
import { POSES, type BaraPoseName } from './baraPoses'

type Props = {
  pose: BaraPoseName
  size?: number | string // width; height follows the drawing
  label?: string
  motion?: 'idle' | 'pop' | 'none'
  className?: string
  noOranges?: boolean // drops the oranges stacked on his head (used for the logo dance)
}

export default function BaraPose({ pose, size = 120, label, motion = 'idle', className, noOranges }: Props) {
  const p = POSES[pose]
  // each orange is its own <g transform="translate(…)"> group that uses the pose's orange shading gradient
  const art = noOranges ? p.svg.replace(/<g transform="translate\(120 40\)[^"]*">\s*<circle r="\d+" fill="#FF8A1F"\/>(?:(?!<\/g>)[\s\S])*?<\/g>/g, '').replace(/<g transform="translate\([^"]*\)[^"]*">(?:(?!<\/g>)[\s\S])*?bara-offer-o(?:(?!<\/g>)[\s\S])*?<\/g>/g, '') : p.svg
  return (
    <span className={`bara-pose bara-${motion} ${className || ''}`} style={{ width: typeof size === 'number' ? `${size}px` : size }}>
      <svg
        viewBox={p.viewBox}
        width="100%"
        {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, focusable: false })}
        dangerouslySetInnerHTML={{ __html: (label ? `<title>${label}</title>` : '') + art }}
      />
    </span>
  )
}
