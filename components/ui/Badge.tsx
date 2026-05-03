export type BadgeVariant = 'bull' | 'bear' | 'neutral' | 'blue' | 'purple' | 'default'

interface BadgeProps {
  variant?: BadgeVariant
  children: React.ReactNode
  className?: string
}

const styles: Record<BadgeVariant, string> = {
  bull:    'bg-[rgba(0,229,176,0.12)] border border-[rgba(0,229,176,0.3)] text-[#00e5b0]',
  bear:    'bg-[rgba(255,61,90,0.12)] border border-[rgba(255,61,90,0.3)] text-[#ff3d5a]',
  neutral: 'bg-[rgba(255,107,53,0.12)] border border-[rgba(255,107,53,0.3)] text-[#ff6b35]',
  blue:    'bg-[rgba(0,153,255,0.12)] border border-[rgba(0,153,255,0.3)] text-[#0099ff]',
  purple:  'bg-[rgba(168,85,247,0.12)] border border-[rgba(168,85,247,0.3)] text-[#a855f7]',
  default: 'bg-[var(--bg4)] border border-[var(--border2)] text-[var(--text1)]',
}

export default function Badge({ variant = 'default', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wide font-mono ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
