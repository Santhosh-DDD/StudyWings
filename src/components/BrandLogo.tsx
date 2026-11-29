import { Link } from 'react-router-dom'
import { cn } from '../lib/cn'

/** StudyWings mark: an open book whose pages lift like wings. Original inline SVG. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" className="fill-primary-600" />
      <path d="M16 23.5c-2.6-1.7-5.6-2.4-9-2.1V10c3.4-.3 6.4.4 9 2.1v11.4Z" fill="#fff" fillOpacity=".95" />
      <path d="M16 23.5c2.6-1.7 5.6-2.4 9-2.1V10c-3.4-.3-6.4.4-9 2.1v11.4Z" fill="#fff" fillOpacity=".7" />
      <path d="M7 10 4.5 7.8M25 10l2.5-2.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function BrandLogo({ to = '/', className }: { to?: string; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'focus-ring inline-flex min-h-11 items-center gap-2 rounded-control text-lg font-semibold tracking-tight text-fg',
        className,
      )}
    >
      <BrandMark />
      <span>StudyWings</span>
    </Link>
  )
}
