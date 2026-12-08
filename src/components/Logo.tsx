// The Career Coach logo mark: seaweed square, ivory mark, Gulf orange dot. On dark bands the footer
// swaps the square and mark colours through --logo-bg / --logo-mark (tokens.css palette).
export default function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="5" style={{ fill: 'var(--logo-bg, #3A4534)' }} />
      <path d="M9 21.5L16 8l7 13.5" fill="none" style={{ stroke: 'var(--logo-mark, #F1EBDF)' }} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="21.5" r="2.6" fill="#FF8C2F" />
    </svg>
  )
}
