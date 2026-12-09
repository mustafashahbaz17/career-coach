// One capybara profile picture, as a round badge. `avatar` is the stored key ('bara', 'consultant', …);
// an unknown key falls back to Coach Capy. Decorative by default; pass `label` when it stands alone.
// The drawings come from docs/mascot/capy_avatars.py (same shapes as Coach Capy). Fixed, trusted strings.
import { AVATAR_VIEWBOX, CAPY_AVATARS, DEFAULT_AVATAR } from './capyAvatars'
import './avatar.css'

const BY_KEY = Object.fromEntries(CAPY_AVATARS.map((a) => [a.key, a]))

type Props = { avatar: string; size?: number; label?: string; className?: string }

export default function CapyAvatar({ avatar, size = 40, label, className }: Props) {
  const a = BY_KEY[avatar] || BY_KEY[DEFAULT_AVATAR]
  return (
    <svg
      className={`capy-av ${className || ''}`}
      viewBox={AVATAR_VIEWBOX}
      width={size}
      height={size}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, focusable: false })}
      dangerouslySetInnerHTML={{ __html: a.svg }}
    />
  )
}
