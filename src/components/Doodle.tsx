// A little hand-drawn note with an arrow, drawn in as the page opens: "free, no card!", "start here".
// Sits in the normal flow right under what it points at (pass `dir` for which way the arrow curls). Decorative.
export default function Doodle({ text, dir = 'up', className = '' }: { text: string; dir?: 'up' | 'left'; className?: string }) {
  return (
    <span className={`doodle doodle-${dir} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 60 46" width="52" height="40" focusable="false">
        {dir === 'up'
          ? <><path d="M44 42C16 40 8 22 20 6" /><path d="M10 14l9-9 6 11" /></>
          : <><path d="M56 34C40 38 18 34 6 20" /><path d="M5 31l1-13 12 4" /></>}
      </svg>
      <span>{text}</span>
    </span>
  )
}
