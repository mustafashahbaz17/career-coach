// Coach Capy the capybara (the "Hi!" pose), built from separate SVG layers so each part can move on its own:
//   body + clipboard arm  →  .bara-body
//   the waving arm        →  .bara-wave   (rotates from the shoulder)
//   head                  →  .bara-head   (calm or happy eyes)
//   the orange            →  .bara-orange (wobbles)
// The shapes come from the same drawing code as the mascot sheet. Animations live in splash.css.
import { BODY, DEFS, HEAD_CALM, HEAD_HAPPY, ORANGE, WAVE_ARM } from './baraParts'

const PACK = '<rect x="36" y="126" width="30" height="84" rx="14" fill="#E9EEF0"/><rect x="174" y="126" width="30" height="84" rx="14" fill="#E9EEF0"/><rect x="36" y="164" width="30" height="8" fill="#FF8A1F"/><rect x="174" y="164" width="30" height="8" fill="#FF8A1F"/><path d="M36 144 q15 -26 30 0z" fill="#FF8A1F"/><path d="M174 144 q15 -26 30 0z" fill="#FF8A1F"/><path d="M42 208 h18 l-3 8 h-12z M180 208 h18 l-3 8 h-12z" fill="#6E7F78"/>'
const LABEL = 'Coach Capy the capybara, your career coach, waving hello with a clipboard and an orange balanced on his head'

export default function Bara({ happy = false, className, rocket = false }: { happy?: boolean; className?: string; rocket?: boolean }) {
  return (
    <svg className={`bara ${className || ''}`} viewBox="0 0 240 250" role="img" aria-label={LABEL}>
      <title>{LABEL}</title>
      <defs dangerouslySetInnerHTML={{ __html: DEFS }} />
      {rocket && <g className="bara-pack" dangerouslySetInnerHTML={{ __html: PACK }} />}
      <g className="bara-body" dangerouslySetInnerHTML={{ __html: BODY }} />
      <g className="bara-wave" dangerouslySetInnerHTML={{ __html: WAVE_ARM }} />
      <g className="bara-head" dangerouslySetInnerHTML={{ __html: happy ? HEAD_HAPPY : HEAD_CALM }} />
      {!rocket && <g className="bara-orange" dangerouslySetInnerHTML={{ __html: ORANGE }} />}
    </svg>
  )
}
