// "What entry and junior roles pay" — sourced salary figures on the Negotiation page.
// Reads: salary_benchmarks_entry (a view: live entry and junior rows only, supabase/17 + 18 on the
// salary-benchmarks branch), career_tracks, and the student's own track results (to pick a first track).
// Writes: nothing. Webhooks: none.
// Rules from the data lead:
//  - label a figure "average" when figure_type = 'average' ("median" for 'median'; for 'unknown' say the source didn't specify)
//  - show "May be out of date" when is_old is true
//  - a track with no rows (Founder) shows "No benchmark for this track", never an empty list
//  - the main figure is never under PKR 40,000 a month: supabase/19 hides those rows in the view, and the
//    filter below does the same in case 19 hasn't been run yet. A range's low end may be lower.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import ErrorNotice from './ErrorNotice'

type Row = {
  benchmark_key: string
  role: string
  track_key: string | null
  city: string
  level: string
  monthly_low_pkr: number | null
  monthly_median_pkr: number | null
  monthly_high_pkr: number | null
  source_name: string
  source_url: string
  date_collected: string
  data_as_of: string | null
  sample_size: number | null
  single_listing: boolean
  is_old: boolean
  figure_type: 'average' | 'median' | 'unknown' | null
}
type Track = { key: string; name: string }

const MIN_MONTHLY_PKR = 40000 // keep in step with supabase/19_salary_entry_floor.sql
// Main figure = median/average, else the top of the range, else the only figure given.
const atOrAboveFloor = (r: Row) => {
  const main = r.monthly_median_pkr ?? r.monthly_high_pkr ?? r.monthly_low_pkr
  return main !== null && main >= MIN_MONTHLY_PKR
}
const LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load the salary figures. Please try again.', retryable: true }
const CITY_ORDER = ['Pakistan', 'Karachi', 'Lahore', 'Islamabad']
const cityLabel = (c: string) => (c === 'Pakistan' ? 'All Pakistan' : c)
const rs = (n: number) => `Rs ${Math.round(n).toLocaleString('en-US')}`
const monthYear = (d: string) => new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })

// How the main figure reads, e.g. "Rs 43,410 a month" + "average"
function figure(r: Row) {
  const { monthly_low_pkr: lo, monthly_median_pkr: mid, monthly_high_pkr: hi } = r
  const range = lo !== null && hi !== null ? `${rs(lo)} to ${rs(hi)}` : lo !== null ? `from ${rs(lo)}` : hi !== null ? `up to ${rs(hi)}` : ''
  if (mid === null) return { main: range, label: '', range: '' } // a range only (e.g. one job advert): nothing to call an average
  const label = r.figure_type === 'average' ? 'average' : r.figure_type === 'median' ? 'median' : 'source didn’t say if average or median'
  return { main: rs(mid), label, range }
}

export default function SalaryBenchmarks() {
  const { session } = useAuth()
  const uid = session?.user.id
  const [rows, setRows] = useState<Row[]>([])
  const [tracks, setTracks] = useState<Track[]>([])
  const [mine, setMine] = useState<string | null>(null) // the student's top track
  const [pick, setPick] = useState<string | null>(null)
  const [city, setCity] = useState('all')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    if (!supabase || !uid) return
    setLoading(true); setFailed(false)
    const [b, t, ir, qs] = await Promise.all([
      supabase.from('salary_benchmarks_entry').select('*'),
      supabase.from('career_tracks').select('key, name'),
      supabase.from('interest_results').select('tracks').eq('user_id', uid).order('created_at', { ascending: false }).limit(1),
      supabase.from('quiz_track_scores').select('track_key').eq('user_id', uid).order('score', { ascending: false }).limit(1),
    ])
    if (b.error || t.error) { console.error('Salary benchmarks load failed', b.error || t.error); setFailed(true); setLoading(false); return }
    // Which track is theirs is only a nicety: if those two reads fail we just start on another track.
    const top = ((ir.data?.[0]?.tracks || []) as { track_key: string }[])[0]?.track_key || (qs.data?.[0] as { track_key: string } | undefined)?.track_key || null
    setRows(((b.data || []) as Row[]).filter(atOrAboveFloor))
    setTracks((t.data || []) as Track[])
    setMine(top)
    setLoading(false)
  }, [uid])

  useEffect(() => { void load() }, [load])

  const withData = useMemo(() => new Set(rows.map((r) => r.track_key)), [rows])
  // Selected track: the student's pick, else their own top track, else the first track that has figures.
  const track = pick ?? mine ?? tracks.find((t) => withData.has(t.key))?.key ?? tracks[0]?.key ?? null
  const trackName = tracks.find((t) => t.key === track)?.name || 'this track'
  const inTrack = rows.filter((r) => r.track_key === track)
  const cities = CITY_ORDER.filter((c) => inTrack.some((r) => r.city === c))
  const shown = inTrack
    .filter((r) => city === 'all' || r.city === city)
    .sort((a, b) => a.role.localeCompare(b.role) || CITY_ORDER.indexOf(a.city) - CITY_ORDER.indexOf(b.city))

  return (
    <section className="card stack-m salary" aria-labelledby="sal-h" style={{ marginBottom: 18 }}>
      <div className="stack-s">
        <h2 id="sal-h" style={{ fontSize: 20 }}>What entry and junior roles pay</h2>
        <p className="small muted">Monthly pay in Pakistan, from public salary pages and job adverts. These are estimates to give you a starting point, not an offer you can quote.</p>
      </div>

      {loading ? (
        <div className="row" role="status"><span className="spinner" /><span className="muted">Loading salary figures…</span></div>
      ) : failed ? (
        <ErrorNotice failure={LOAD_FAILED} onRetry={load} />
      ) : (
        <>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Career track">
            {tracks.map((t) => (
              <button key={t.key} type="button" className="chip" aria-pressed={t.key === track} onClick={() => { setPick(t.key); setCity('all') }}>
                {t.name}
              </button>
            ))}
          </div>

          {inTrack.length === 0 ? (
            <div className="sal-empty stack-s" role="status">
              <b>No benchmark for this track</b>
              <span className="small muted">We don’t have sourced salary figures for {trackName} yet. Ask the company for the pay range for the role, and compare it with a few recent job adverts.</span>
            </div>
          ) : (
            <>
              {cities.length > 1 && (
                <label className="field sal-city">
                  <span className="label">City</span>
                  <select className="inp" value={city} onChange={(e) => setCity(e.target.value)}>
                    <option value="all">All cities</option>
                    {cities.map((c) => <option key={c} value={c}>{cityLabel(c)}</option>)}
                  </select>
                </label>
              )}
              <ul className="sal-list">
                {shown.map((r) => {
                  const f = figure(r)
                  return (
                    <li key={r.benchmark_key} className="sal-row">
                      <div className="sal-who">
                        <b>{r.role}</b>
                        <span className="small muted">{cityLabel(r.city)} · {r.level === 'entry' ? 'Entry level' : 'Junior'}</span>
                      </div>
                      <div className="sal-fig">
                        <span><b className="num">{f.main}</b> <span className="small muted">a month</span></span>
                        {f.label && <span className="small"><span className="chip line">{f.label}</span></span>}
                        {f.range && <span className="small muted">Range {f.range}</span>}
                      </div>
                      <div className="sal-meta small muted">
                        {r.is_old && <span className="chip coral">May be out of date</span>}
                        {r.single_listing && <span className="chip line">One job advert</span>}
                        {r.sample_size !== null && !r.single_listing && <span>Sample of {r.sample_size.toLocaleString('en-US')}{r.sample_size < 10 ? ' (very small)' : ''}</span>}
                        <span>
                          <a href={r.source_url} target="_blank" rel="noopener noreferrer">{r.source_name}</a>
                          {' '}· {r.data_as_of ? `updated ${monthYear(r.data_as_of)}` : `checked ${monthYear(r.date_collected)}`}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  )
}
