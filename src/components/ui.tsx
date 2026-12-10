import type { ReactNode } from 'react'

export function Panel({
  kicker,
  title,
  children,
  className,
}: {
  kicker?: string
  title?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={className ? `panel ${className}` : 'panel'}>
      {(kicker || title) && (
        <header className="panel-head">
          {kicker && <div className="kicker">{kicker}</div>}
          {title && <h2>{title}</h2>}
        </header>
      )}
      {children}
    </section>
  )
}

export function Stat({
  label,
  value,
  sub,
  testId,
}: {
  label: string
  value: string
  sub?: string
  testId?: string
}) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value" data-testid={testId}>
        {value}
      </div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}
