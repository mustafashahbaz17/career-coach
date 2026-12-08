// The Career Coach logo mark: ink square, paper mark (editorial palette, tokens.css).
export default function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="5" fill="#14231F" />
      <path d="M9 21.5L16 8l7 13.5" fill="none" stroke="#F6F2EA" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="21.5" r="2.6" fill="#F6F2EA" />
    </svg>
  )
}
