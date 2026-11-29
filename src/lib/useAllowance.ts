// How many runs of an AI feature the student has left this month, for the "2 of 3 left" lines.
// Reads plan_limits (the limit for the student's plan) and monthly_usage (this month's successful runs).
// It's only a display: n8n's limit check (cc-auth-and-limits) is what actually blocks a run.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from '../auth/AuthProvider'

export type Allowance = { loading: boolean; limit: number | null; used: number; left: number | null; refresh: () => void }

export function useAllowance(feature: string): Allowance {
  const { session, profile } = useAuth()
  const plan = (profile?.plan as string | undefined) || 'free'
  const [state, setState] = useState<{ loading: boolean; limit: number | null; used: number }>({ loading: true, limit: null, used: 0 })

  const load = useCallback(async () => {
    if (!supabase || !session) return
    const [l, u] = await Promise.all([
      supabase.from('plan_limits').select('monthly_limit').eq('plan', plan).eq('feature', feature).maybeSingle(),
      supabase.from('monthly_usage').select('runs').eq('feature', feature).maybeSingle(),
    ])
    if (l.error || u.error) console.error('Loading allowance failed', l.error || u.error)
    const limit = l.data ? Number((l.data as { monthly_limit: number }).monthly_limit) : null
    const used = u.data ? Number((u.data as { runs: number }).runs) : 0
    setState({ loading: false, limit, used })
  }, [session, plan, feature])

  useEffect(() => { void load() }, [load])

  const left = state.limit === null ? null : Math.max(0, state.limit - state.used)
  return { ...state, left, refresh: () => void load() }
}

// "2 of 3 CV reviews left this month" (nothing while loading or if the limit isn't set)
export function allowanceText(a: Allowance, noun: string): string {
  if (a.loading || a.limit === null) return ''
  if (a.limit === 0) return 'Not on your plan'
  return `${a.left} of ${a.limit} ${noun} left this month`
}
