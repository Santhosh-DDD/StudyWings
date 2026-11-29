/** Original decorative illustration for the home hero: an open book with page-wings and floating notes. */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 320" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hw-page" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#eef2ff" />
        </linearGradient>
      </defs>
      {/* soft backdrop */}
      <circle cx="210" cy="170" r="140" className="fill-primary-50" />
      <circle cx="330" cy="70" r="26" className="fill-primary-100" />
      <circle cx="80" cy="250" r="18" className="fill-primary-100" />
      {/* floating note cards */}
      <g transform="rotate(-10 90 90)">
        <rect x="52" y="58" width="84" height="62" rx="10" className="fill-surface stroke-primary-200" strokeWidth="2" />
        <rect x="64" y="72" width="44" height="6" rx="3" className="fill-primary-300" />
        <rect x="64" y="86" width="60" height="5" rx="2.5" className="fill-border-strong" />
        <rect x="64" y="98" width="50" height="5" rx="2.5" className="fill-border-strong" />
      </g>
      <g transform="rotate(8 330 140)">
        <rect x="292" y="112" width="80" height="60" rx="10" className="fill-surface stroke-primary-200" strokeWidth="2" />
        <text x="306" y="138" className="fill-primary-600" fontSize="15" fontWeight="700" fontFamily="ui-sans-serif, system-ui">PYQ</text>
        <rect x="306" y="148" width="50" height="5" rx="2.5" className="fill-border-strong" />
      </g>
      {/* open book with lifted pages (wings) */}
      <path d="M210 262c-34-22-74-30-120-26V122c46-4 86 4 120 26v114Z" fill="url(#hw-page)" className="stroke-primary-300" strokeWidth="3" />
      <path d="M210 262c34-22 74-30 120-26V122c-46-4-86 4-120 26v114Z" fill="url(#hw-page)" className="stroke-primary-300" strokeWidth="3" />
      <path d="M210 148v114" className="stroke-primary-400" strokeWidth="3" />
      <path d="M102 144c30-2 58 4 86 18M102 168c30-2 58 4 86 18M102 192c30-2 58 4 86 18" className="stroke-primary-200" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M318 144c-30-2-58 4-86 18M318 168c-30-2-58 4-86 18" className="stroke-primary-200" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M90 122c-18-24-22-48-12-70 18 18 30 40 34 66M330 122c18-24 22-48 12-70-18 18-30 40-34 66" className="fill-primary-500" opacity=".85" />
      {/* sparkle */}
      <path d="M262 214l6 14 14 6-14 6-6 14-6-14-14-6 14-6 6-14Z" className="fill-warning-600" opacity=".8" />
    </svg>
  )
}
