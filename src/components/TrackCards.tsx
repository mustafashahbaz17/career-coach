// The top 3 career tracks on a podium: first place in the middle with Bara and his trophy, then second and third
// (name, description, relative-score bar, and the AI's "Why" when there is one).
import BaraWinner from './mascot/BaraWinner'

// Used by the onboarding results screen and the dashboard so both look the same.
export type ShownTrack = { key: string; name: string; description: string; score: number; reason?: string }

const PLACE = ['first', 'second', 'third'] as const

export default function TrackCards({ tracks, writing }: { tracks: ShownTrack[]; writing?: boolean }) {
  const max = Math.max(...tracks.map((x) => x.score), 0.0001)
  return (
    <ol className="podium" aria-label="Your top career tracks, best match first">
      {tracks.slice(0, 3).map((t, i) => {
        const pct = Math.round((t.score / max) * 100)
        return (
          <li key={t.key} className={`podium-col podium-${PLACE[i]}`}>
            {i === 0 && <BaraWinner className="podium-bara" size={190} />}
            <div className="podium-block">
              {i === 0 && <span className="podium-tag">Your closest match</span>}
              <h3>{t.name}</h3>
              {t.description && <p className="small podium-desc">{t.description}</p>}
              {t.reason ? <p className="small podium-why"><b>Why:</b> {t.reason}</p>
                : writing ? <p className="small podium-desc">Writing your explanation…</p> : null}
              <div className="bar" aria-label={`Relative score ${pct} out of 100`}><i style={{ width: `${Math.max(8, pct)}%` }} /></div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// Turns a track from the database or n8n into a card, using `career_tracks` for the name and description.
export function toShownTrack(
  t: { track_key: string; name?: string; score: number | string; reason?: string },
  info: Record<string, { name: string; description: string }>,
): ShownTrack {
  return {
    key: t.track_key,
    name: info[t.track_key]?.name || t.name || t.track_key,
    description: info[t.track_key]?.description || '',
    score: Number(t.score) || 0,
    reason: t.reason,
  }
}
