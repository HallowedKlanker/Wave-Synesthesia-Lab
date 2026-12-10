import { useEffect, useRef } from 'react'
import type { RGB } from '../lib/color'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { formatHz } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'

export function waveformWindow(frequencies: number[]): number {
  const list = frequencies.filter((frequency) => frequency > 0).sort((a, b) => a - b)
  if (list.length === 0) return 0.02
  let minDiff = Number.POSITIVE_INFINITY
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const diff = list[j] - list[i]
      if (diff > 0.15) minDiff = Math.min(minDiff, diff)
    }
  }
  if (minDiff < 20) return Math.min(2, 3 / minDiff)
  return Math.min(0.08, 4 / list[0])
}

function fitCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; dpr: number } | null {
  const parent = canvas.parentElement
  const ctx = canvas.getContext('2d')
  if (!parent || !ctx) return null
  const dpr = Math.min(1.5, window.devicePixelRatio || 1)
  const width = Math.max(1, Math.round(parent.clientWidth * dpr))
  const height = Math.max(1, Math.round(parent.clientHeight * dpr))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  return { ctx, dpr }
}

export function Waveform({
  frequencies,
  color,
  analyser,
  live,
}: {
  frequencies: number[]
  color: string
  analyser: AnalyserNode | null
  live: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const freqKey = frequencies.join(',')

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let frame = 0
    let running = true
    const buffer = new Uint8Array(4096)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const draw = () => {
      if (!running) return
      const fitted = fitCanvas(canvas)
      if (!fitted) return
      const { ctx } = fitted
      const width = canvas.width
      const height = canvas.height
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = '#08090d'
      ctx.fillRect(0, 0, width, height)
      ctx.strokeStyle = 'rgba(244, 240, 232, 0.08)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, height / 2)
      ctx.lineTo(width, height / 2)
      ctx.stroke()

      const freqs = freqKey
        .split(',')
        .map(Number)
        .filter((frequency) => frequency > 0)
      let drewLive = false
      if (live && analyser) {
        const needed = analyser.fftSize
        const data = buffer.length >= needed ? buffer.subarray(0, needed) : new Uint8Array(needed)
        analyser.getByteTimeDomainData(data)
        let energy = 0
        for (let i = 0; i < data.length; i++) {
          const sample = (data[i] - 128) / 128
          energy += sample * sample
        }
        if (energy / data.length > 0.00035) {
          drewLive = true
          strokeSamples(ctx, data, width, color, (value) => (value / 255) * height)
        }
      }
      if (!drewLive && freqs.length > 0) {
        const seconds = waveformWindow(freqs)
        const phase = reduced ? 0 : performance.now() / 1000
        const steps = Math.min(width, 1000)
        ctx.beginPath()
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * seconds + phase * 0.12
          let sum = 0
          for (const frequency of freqs) sum += Math.sin(2 * Math.PI * frequency * t)
          sum /= freqs.length
          const x = (i / steps) * width
          const y = height / 2 - sum * height * 0.36
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        paintStroke(ctx, color)
      }
      if (!reduced) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      running = false
      cancelAnimationFrame(frame)
    }
  }, [analyser, color, freqKey, live])

  return <canvas ref={ref} aria-hidden="true" />
}

function paintStroke(ctx: CanvasRenderingContext2D, color: string) {
  ctx.strokeStyle = `${color}66`
  ctx.lineWidth = 7
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.7
  ctx.stroke()
}

function strokeSamples(
  ctx: CanvasRenderingContext2D,
  data: Uint8Array,
  width: number,
  color: string,
  yOf: (value: number) => number,
) {
  ctx.beginPath()
  for (let i = 0; i < data.length; i++) {
    const x = (i / (data.length - 1)) * width
    const y = yOf(data[i])
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  paintStroke(ctx, color)
}

const binColors = new Map<number, string>()

function colorForFrequency(hz: number): string {
  const key = Math.max(1, Math.round(hz))
  const cached = binColors.get(key)
  if (cached) return cached
  const hex = rgbToHex(wavelengthToRgb(soundToLight(hz).wavelengthNm))
  binColors.set(key, hex)
  return hex
}

export function Spectrum({
  frequencies,
  analyser,
  live,
}: {
  frequencies: number[]
  analyser: AnalyserNode | null
  live: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const freqKey = frequencies.join(',')

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let frame = 0
    let running = true
    const bytes = new Uint8Array(4096)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const minF = 40
    const maxF = 5000
    const logMin = Math.log(minF)
    const logMax = Math.log(maxF)
    const xOf = (hz: number, width: number) => ((Math.log(Math.min(maxF, Math.max(minF, hz))) - logMin) / (logMax - logMin)) * width

    const draw = () => {
      if (!running) return
      const fitted = fitCanvas(canvas)
      if (!fitted) return
      const { ctx } = fitted
      const width = canvas.width
      const height = canvas.height
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = '#08090d'
      ctx.fillRect(0, 0, width, height)

      let drewLive = false
      if (live && analyser) {
        const needed = analyser.frequencyBinCount
        const data = bytes.length >= needed ? bytes.subarray(0, needed) : new Uint8Array(needed)
        analyser.getByteFrequencyData(data)
        let peak = 0
        for (let i = 0; i < data.length; i++) if (data[i] > peak) peak = data[i]
        if (peak > 8) {
          drewLive = true
          const sampleRate = analyser.context.sampleRate
          const binHz = sampleRate / analyser.fftSize
          const bar = Math.max(2, width / 180)
          for (let i = 1; i < data.length; i++) {
            const hz = i * binHz
            if (hz < minF || hz > maxF || data[i] < 28) continue
            const x = xOf(hz, width)
            const mag = data[i] / 255
            const barHeight = mag * (height - 28)
            ctx.fillStyle = colorForFrequency(hz)
            ctx.globalAlpha = 0.35 + mag * 0.65
            ctx.fillRect(x, height - 16 - barHeight, bar, barHeight)
          }
          ctx.globalAlpha = 1
        }
      }

      if (!drewLive) {
        const freqs = freqKey
          .split(',')
          .map(Number)
          .filter((frequency) => frequency > 0 && frequency < maxF)
          .sort((a, b) => a - b)
        const placed: { x: number; y: number }[] = []
        for (const frequency of freqs) {
          const x = xOf(frequency, width)
          const color = colorForFrequency(frequency)
          const gradient = ctx.createLinearGradient(0, height, 0, 16)
          gradient.addColorStop(0, `${color}05`)
          gradient.addColorStop(1, color)
          ctx.fillStyle = gradient
          ctx.beginPath()
          ctx.moveTo(x, height - 16)
          const spread = Math.max(8, width * 0.012)
          for (let i = -40; i <= 40; i++) {
            const px = x + (i / 40) * spread * 4
            const bell = Math.exp(-((i / 8) ** 2))
            ctx.lineTo(px, height - 16 - bell * (height * 0.62))
          }
          ctx.closePath()
          ctx.fill()
          const labelX = Math.min(width - 86, x + 6)
          let labelY = 20
          for (const candidate of [20, 38, 56]) {
            if (!placed.some((spot) => Math.abs(spot.x - labelX) < 84 && spot.y === candidate)) {
              labelY = candidate
              break
            }
          }
          placed.push({ x: labelX, y: labelY })
          ctx.fillStyle = 'rgba(244,240,232,0.78)'
          ctx.font = `${Math.max(11, width * 0.016)}px "IBM Plex Mono", monospace`
          ctx.fillText(formatHz(frequency), labelX, labelY)
        }
      }

      ctx.strokeStyle = 'rgba(244, 240, 232, 0.1)'
      ctx.beginPath()
      ctx.moveTo(0, height - 16)
      ctx.lineTo(width, height - 16)
      ctx.stroke()
      ctx.fillStyle = 'rgba(244,240,232,0.38)'
      ctx.font = '11px "IBM Plex Mono", monospace'
      for (const tick of [50, 100, 200, 500, 1000, 2000, 4000]) {
        const x = xOf(tick, width)
        ctx.fillText(tick >= 1000 ? `${tick / 1000}k` : String(tick), x + 2, height - 4)
      }
      if (!reduced) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      running = false
      cancelAnimationFrame(frame)
    }
  }, [analyser, freqKey, live])

  return <canvas ref={ref} aria-hidden="true" />
}

export function Orb({
  rgb,
  title,
  caption,
  testId = 'color-orb',
}: {
  rgb: RGB
  title: string
  caption?: string
  testId?: string
}) {
  const hex = rgbToHex(rgb)
  return (
    <div className="orb-block" data-testid={testId}>
      <div
        className="orb"
        style={{
          background: `radial-gradient(circle at 35% 30%, #fff6, ${hex} 42%, #120c09 78%)`,
          boxShadow: `0 0 70px ${hex}88, 0 20px 50px #0008`,
        }}
        data-color={hex}
      />
      <div className="orb-copy">
        <div className="orb-title">{title}</div>
        {caption && <div className="orb-caption">{caption}</div>}
        <div className="orb-hex">{hex}</div>
      </div>
    </div>
  )
}

export function SpectrumBar({ nm }: { nm: number }) {
  const pct = ((Math.min(750, Math.max(380, nm)) - 380) / (750 - 380)) * 100
  return (
    <div className="spectrum-track" role="img" aria-label={`Marker at ${nm.toFixed(1)} nanometres`}>
      <span>380 nm</span>
      <div className="spectrum-bar">
        <div className="spectrum-bar-marker" style={{ left: `${pct}%` }} />
      </div>
      <span>750 nm</span>
    </div>
  )
}

export function OctaveLadder({
  fromLabel,
  fromHz,
  octaves,
  toLabel,
  toHz,
  extra,
  clamped,
}: {
  fromLabel: string
  fromHz: string
  octaves: number
  toLabel: string
  toHz: string
  extra?: string
  clamped: boolean
}) {
  const direction = octaves >= 0 ? 'up' : 'down'
  return (
    <div className="ladder">
      <div className="ladder-step">
        <span>{fromLabel}</span>
        <strong>{fromHz}</strong>
      </div>
      <div className="ladder-op">
        {direction} {Math.abs(octaves)} {Math.abs(octaves) === 1 ? 'octave' : 'octaves'}
        <small>× 2<sup>{octaves}</sup></small>
      </div>
      <div className="ladder-step">
        <span>{toLabel}</span>
        <strong>{toHz}</strong>
        {extra && <em>{extra}</em>}
        {clamped && <em>pinned to the edge</em>}
      </div>
    </div>
  )
}
