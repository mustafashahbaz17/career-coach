// Dashboard: the one green panel at the top. The next deadlines from the student's tracker (Saved or
// Applied, not yet closed), soonest first, with days left as the big number. Reads `applications` (RLS:
// only the student's own rows).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { todayPk } from '../lib/deadlines'
import DaysLeft from './DaysLeft'

type Row = { id: string; title: string; organisation: string; deadline: string; status: string }

export default function ClosingSoon() {
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => {
    if (!supabase) return
    void supabase.from('applications').select('id, title, organisation, deadline, status')
      .in('status', ['saved', 'applied']).gte('deadline', todayPk()).order('deadline', { ascending: true }).limit(3)
      .then(({ data, error }) => {
        if (error) console.error('Loading deadlines failed', error)
        setRows((data || []) as Row[])
      })
  }, [])
  if (rows === null) return null
  return (
    <section className="closing-soon" aria-labelledby="cs-h">
      <div className="row between" style={{ alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="cs-h">Closing soon</h2>
        <Link to="/tracker" className="cs-link">Open your tracker</Link>
      </div>
      {rows.length === 0 ? (
        <p className="cs-empty">No deadlines on your tracker yet. Save an opening from <Link to="/matches">your matches</Link> and its closing date shows up here.</p>
      ) : (
        <ol className="cs-list">
          {rows.map((r) => (
            <li key={r.id}>
              <DaysLeft deadline={r.deadline} size="l" />
              <span className="cs-what"><b>{r.title}</b><span>{r.organisation}{r.status === 'applied' ? ', applied' : ''}</span></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
