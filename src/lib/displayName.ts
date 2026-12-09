// The name to show for the signed-in student: their full name if they have one, otherwise the part of
// their email before the @ (so the navbar never shows a whole email address).
import type { Session } from '@supabase/supabase-js'
import type { Profile } from '../auth/AuthProvider'

export function displayName(profile: Profile | null, session: Session | null): string {
  const full = typeof profile?.full_name === 'string' ? profile.full_name.trim() : ''
  if (full) return full
  const meta = (session?.user.user_metadata?.full_name as string | undefined)?.trim()
  if (meta) return meta
  const email = session?.user.email || ''
  return email.split('@')[0] || 'Account'
}

export function initialOf(name: string): string {
  return (name.trim().charAt(0) || '?').toUpperCase()
}
