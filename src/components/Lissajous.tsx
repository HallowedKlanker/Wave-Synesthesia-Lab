import { useEffect, useRef, useState } from 'react'

export function Lissajous({
  f1,
  f2,
  color1,
  color2,
}: {
  f1: number
  f2: number
  color1: string
  color2: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [phaseDeg, setPhaseDeg] = useState(90)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let frame = 0
    let running = true
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ratio = f1 === 0 ? 1 : f2 / f1

    const draw = (now: number) => {
      if (!running) return
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      const css = Math.max(parent.clientWidth, 200)
      const size = Math.round(Math.min(css, 420) * dpr)
      if (canvas.width !== size || canvas.height !== size) {
        canvas.width = size
        canvas.height = size
      }
      ctx.clearRect(0, 0, size, size)
      ctx.fillStyle = '#08090d'
      ctx.fillRect(0, 0, size, size)
      const phase = (phaseDeg * Math.PI) / 180 + (reduced ? 0 : now / 6000)
      const gradient = ctx.createLinearGradient(0, 0, size, size)
      gradient.addColorStop(0, color1)
      gradient.addColorStop(1, color2)
      ctx.strokeStyle = gradient
      ctx.lineWidth = Math.max(1.4, dpr)
      ctx.beginPath()
      const turns = Math.min(24, Math.max(2, Math.round(Math.abs(ratio) * 4)))
      const steps = 1800
      const pad = size * 0.12
      const radius = size / 2 - pad
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * turns
        const x = Math.sin(2 * Math.PI * t + phase)
        const y = Math.sin(2 * Math.PI * ratio * t)
        const px = size / 2 + x * radius
        const py = size / 2 + y * radius
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.globalAlpha = 0.35
      ctx.lineWidth = Math.max(4, dpr * 3)
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.lineWidth = Math.max(1.3, dpr)
      ctx.stroke()
      if (!reduced) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      running = false
      cancelAnimationFrame(frame)
    }
  }, [color1, color2, f1, f2, phaseDeg])

  return (
    <div className="figure-block">
      <div className="canvas-frame square">
        <canvas ref={ref} data-testid="lissajous" aria-label="Lissajous figure" />
      </div>
      <label className="field">
        <span className="field-label">Phase {phaseDeg}°</span>
        <input
          type="range"
          min={0}
          max={360}
          value={phaseDeg}
          onChange={(event) => setPhaseDeg(Number(event.target.value))}
        />
      </label>
    </div>
  )
}
