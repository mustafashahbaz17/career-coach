// The Career Coach logo mark: the capybara in a graduation cap with the rising arrow (public/logo-mark.png).
// It sits on an ivory tile so the dark green shows on the green bars too.
export default function Logo({ size = 44 }: { size?: number }) {
  return (
    <span className="logo-tile" style={{ width: size, height: size }} aria-hidden="true">
      <img src="/logo-mark.png" alt="" width={size} height={size} decoding="async" />
    </span>
  )
}
