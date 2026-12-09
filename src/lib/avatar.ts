// Which capybara a student picked as their profile picture.
// Stored on the account itself (Supabase Auth user_metadata.avatar), next to full_name, so it needs
// no new database column, table or SQL. Sign-up sends it with the account; changing it later calls
// supabase.auth.updateUser, which only changes the keys we pass (full_name stays as it is).
// Anyone without a pick (older accounts) gets Coach Capy.
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { CAPY_AVATARS, DEFAULT_AVATAR } from '../components/avatars/capyAvatars'

const KEYS = new Set(CAPY_AVATARS.map((a) => a.key))

export function isAvatarKey(key: unknown): key is string {
  return typeof key === 'string' && KEYS.has(key)
}

// The capybara's name for a key, e.g. 'consultant' → 'The consultant'.
export function avatarName(key: string): string {
  return (CAPY_AVATARS.find((a) => a.key === key) || CAPY_AVATARS.find((a) => a.key === DEFAULT_AVATAR)!).name
}

// The signed-in student's avatar key (always a valid one).
export function avatarOf(session: Session | null): string {
  const k = session?.user.user_metadata?.avatar
  return isAvatarKey(k) ? k : DEFAULT_AVATAR
}

// Saves a new pick. Returns '' on success or a short message to show.
export async function saveAvatar(key: string): Promise<string> {
  if (!supabase) return 'Not connected.'
  if (!isAvatarKey(key)) return 'Please pick one of the capybaras.'
  const { error } = await supabase.auth.updateUser({ data: { avatar: key } })
  if (error) {
    console.error('Could not save avatar', error)
    return 'We couldn’t save that. Please try again.'
  }
  return ''
}
