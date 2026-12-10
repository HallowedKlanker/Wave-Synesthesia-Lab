import { useRef } from 'react'
import { rgbCss, rgbToHex } from '../lib/color'
import type { PieceSummary } from '../lib/score'

export function SummaryCard({ summary }: { summary: PieceSummary }) {
  const ref = useRef<HTMLElement>(null)
  const hex = rgbToHex(summary.color)
  return (
    <section className="summary-card" data-testid="summary-card" ref={ref}>
      <div className="summary-orb" style={{ background: hex }} />
      <div>
        <div className="kicker">{summary.title}</div>
        <h2>{summary.mood.word}</h2>
        <p>{summary.mood.sentence}</p>
        <p className="hint">
          {summary.mood.tonicName ? `${summary.mood.tonicName} · ` : ''}
          valence {summary.mood.valence.toFixed(2)} · energy {summary.mood.energy.toFixed(2)} · dissonance{' '}
          {summary.mood.dissonance.toFixed(2)}
        </p>
        <div className="palette-dots">
          {summary.palette.map((color, index) => (
            <span key={index} style={{ background: rgbCss(color) }} />
          ))}
        </div>
      </div>
      <button type="button" className="btn" onClick={() => exportCard(summary)}>
        Save card
      </button>
    </section>
  )
}

function exportCard(summary: PieceSummary) {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 675
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#121014'
  ctx.fillRect(0, 0, 1200, 675)
  const hex = rgbToHex(summary.color)
  const grad = ctx.createRadialGradient(280, 300, 20, 280, 300, 220)
  grad.addColorStop(0, '#fff6')
  grad.addColorStop(0.45, hex)
  grad.addColorStop(1, '#121014')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(280, 320, 180, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f4f0e8'
  ctx.font = '500 28px Fraunces, serif'
  ctx.fillText(summary.title, 520, 180)
  ctx.font = '500 84px Fraunces, serif'
  ctx.fillText(summary.mood.word, 520, 290)
  ctx.font = '28px Outfit, sans-serif'
  ctx.fillStyle = '#c9c1b4'
  wrap(ctx, summary.mood.sentence, 520, 350, 620, 36)
  summary.palette.forEach((color, index) => {
    ctx.fillStyle = rgbCss(color)
    ctx.beginPath()
    ctx.arc(560 + index * 48, 520, 16, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.fillStyle = '#8d867c'
  ctx.font = '22px "IBM Plex Mono", monospace'
  ctx.fillText('Wave Synesthesia Lab · octave mapping, not a physical color', 520, 600)
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${summary.title.replace(/\s+/g, '-').toLowerCase()}-color.png`
    link.click()
    URL.revokeObjectURL(url)
  })
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, line: number) {
  const words = text.split(' ')
  let row = ''
  let yy = y
  for (const word of words) {
    const trial = row ? `${row} ${word}` : word
    if (ctx.measureText(trial).width > max) {
      ctx.fillText(row, x, yy)
      row = word
      yy += line
    } else row = trial
  }
  if (row) ctx.fillText(row, x, yy)
}
