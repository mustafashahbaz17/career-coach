// The site's signature: days left to a deadline, as a big number. Orange inside a week, so what's closing
// soon stands out on the tracker, matches and dashboard. The full date sits next to it for screen readers
// and for anyone who wants the exact day.
import { daysLeft, formatDate } from '../lib/deadlines'

export default function DaysLeft({ deadline, size = 'm', muted = false }: { deadline: string | null | undefined; size?: 's' | 'm' | 'l'; muted?: boolean }) {
  const n = daysLeft(deadline)
  if (n === null || !deadline) return <span className={`dl dl-${size} dl-none`}><span className="dl-label">No deadline listed</span></span>
  if (n < 0) return <span className={`dl dl-${size} dl-past`}><span className="dl-label">Closed {formatDate(deadline)}</span></span>
  const soon = !muted && n <= 7
  return (
    <span className={`dl dl-${size}${soon ? ' dl-soon' : ''}`} aria-label={n === 0 ? `Closes today, ${formatDate(deadline)}` : `${n} day${n === 1 ? '' : 's'} left, closes ${formatDate(deadline)}`}>
      <b className="dl-n num" aria-hidden="true">{n === 0 ? 'Today' : n}</b>
      <span className="dl-label" aria-hidden="true">
        {n === 0 ? 'last day' : n === 1 ? 'day left' : 'days left'}
        <span className="dl-date">Closes {formatDate(deadline)}</span>
      </span>
    </span>
  )
}
