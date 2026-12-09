// /look-check — Outfit & Photo Check (Pro and Premium). The same checker as the Dashboard pop-up, on a page of its own,
// with the student's past scores. Free students see what it does and an upgrade card (ProGate), not a broken button.
// Reads: outfit_checks (own rows: score, band, mode, role, date; there are no photos). Deletes: own outfit_checks rows.
// Webhooks: outfit-check. Photos are never stored.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import OutfitCheck from '../../components/OutfitCheck'
import ProGate from '../../components/ProGate'
import { LOOK_CHECK_POINTS } from '../../components/LookCheckPopup'
import BaraPeek from '../../components/mascot/BaraPeek'

type Past = { id: string; overall_score: number | null; band: string | null; mode: string; role_title: string | null; created_at: string }
const BAND: Record<string, string> = { strong: 'Looking great', almost_there: 'Almost there', needs_work: 'A few things to work on', not_enough_visible: 'Not enough visible' }

function SamplePreview() {
  return (
    <div className="oc-result stack-m" style={{ padding: 20 }}>
      <div className="oc-head"><div className="oc-ring" style={{ ['--p' as string]: 82 }}><span>82</span></div><div><h3 className="oc-band">Almost there</h3></div></div>
      <p className="oc-summary">The navy blazer looks polished and right for a bank. One small touch will make it even better.</p>
      <ul className="oc-ticks"><li><b>Formality fits the role.</b> Sharp, tidy and confident.</li><li><b>Colours work together.</b> Calm and professional.</li></ul>
      <ul className="oc-fixes"><li><b>Clean and pressed</b><span>Steam the shirt before the interview.</span></li></ul>
    </div>
  )
}

function PastChecks() {
  const { session } = useAuth()
  const [rows, setRows] = useState<Past[] | null>(null)
  const load = useCallback(async () => {
    if (!supabase || !session) return
    const { data, error } = await supabase.from('outfit_checks').select('id, overall_score, band, mode, role_title, created_at').order('created_at', { ascending: false }).limit(10)
    if (error) { console.error('Loading past checks failed', error); setRows(null); return }
    setRows((data ?? []) as Past[])
  }, [session])
  useEffect(() => { void load() }, [load])
  async function remove(id: string) {
    if (!supabase) return
    const before = rows
    setRows((r) => (r ?? []).filter((x) => x.id !== id))
    const { error } = await supabase.from('outfit_checks').delete().eq('id', id)
    if (error) { console.error('Deleting a check failed', error); setRows(before) }
  }
  if (!rows || rows.length === 0) return null
  return (
    <section className="card stack-s" aria-labelledby="past-h">
      <h2 id="past-h" style={{ fontSize: 20 }}>Past checks</h2>
      <p className="small muted" style={{ margin: 0 }}>Only your score and the date are kept. There are no photos.</p>
      <ul className="oc-past">
        {rows.map((r) => (
          <li key={r.id}>
            <span><b>{r.overall_score ?? '–'}</b> {BAND[r.band ?? ''] ?? ''}</span>
            <span className="muted small">{r.mode === 'linkedin_photo' ? 'LinkedIn photo' : r.role_title || 'Interview outfit'} · {new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
            <button type="button" className="btn ghost sm" onClick={() => void remove(r.id)} aria-label={`Delete the ${r.mode === 'linkedin_photo' ? 'LinkedIn photo' : r.role_title || 'outfit'} check from ${new Date(r.created_at).toLocaleDateString('en-GB')}`}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function LookCheck() {
  const { profile } = useAuth()
  const paid = profile?.plan === 'pro' || profile?.plan === 'premium'
  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Outfit &amp; Photo Check <span className="pro-pill">Pro</span></h1>
          <p className="muted">A kind, checklist-style review of your interview outfit or LinkedIn photo.</p>
        </div>
        <BaraPeek pose="hello" />
      </div>
      <ProGate what="Outfit & Photo Check" points={LOOK_CHECK_POINTS} preview={<SamplePreview />}>
        <div className="oc-page">
          <section className="card"><OutfitCheck /></section>
          <aside className="card stack-s oc-tips" aria-label="Tips">
            <h2 style={{ fontSize: 18 }}>Tips for a good photo</h2>
            <ul className="small">
              <li><b>LinkedIn photo:</b> your face fills about 60 percent of the frame, only you in the photo, a plain background and soft light.</li>
              <li><b>Interview outfit:</b> dress one level above what the company wears day to day. If you’re unsure, go business professional.</li>
              <li><b>Video interview:</b> a tidy background and a window in front of you.</li>
            </ul>
          </aside>
        </div>
        {paid && <PastChecks />}
      </ProGate>
    </div>
  )
}
