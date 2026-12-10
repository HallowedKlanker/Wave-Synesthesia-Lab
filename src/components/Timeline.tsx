import { rgbCss, type RGB } from '../lib/color'
import type { ColorSpan } from '../lib/colorAggregate'

export function Timeline({ spans }: { spans: ColorSpan[] }) {
  const end = spans.reduce((max, span) => Math.max(max, span.end), 0.001)
  return (
    <div className="timeline" data-testid="timeline" aria-label="Color timeline">
      {spans.map((span, index) => (
        <i
          key={`${span.start}-${index}`}
          title={span.label}
          style={{
            left: `${(span.start / end) * 100}%`,
            width: `${Math.max(0.6, ((span.end - span.start) / end) * 100)}%`,
            background: rgbCss(span.color),
          }}
        />
      ))}
    </div>
  )
}

export function swatchStyle(color: RGB): { background: string } {
  return { background: rgbCss(color) }
}
