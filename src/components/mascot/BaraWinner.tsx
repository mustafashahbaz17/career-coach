// Coach Capy cheering with a gold trophy, standing on the podium's first place.
import { WINNER } from './baraWinner'

export default function BaraWinner({ size = 150, className }: { size?: number; className?: string }) {
  return (
    <span className={`bara-pose bara-idle ${className || ''}`} style={{ width: `${size}px` }}>
      <svg viewBox={WINNER.viewBox} width="100%" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: WINNER.svg }} />
    </span>
  )
}
