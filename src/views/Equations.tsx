import { useEffect, useMemo, useRef, useState } from 'react'
import { Panel, Stat } from '../components/ui'
import { Orb } from '../components/viz'
import { rgbToHex, spectralName, wavelengthToRgb } from '../lib/color'
import { ExprError, compileExpression } from '../lib/expr'
import { spectralPeaks } from '../lib/fft'
import { describeCents, formatHz, frequencyToNearestNote, prettifyNote } from '../lib/notes'
import { normalizePeak, sampleFunction, scanWavetable } from '../lib/sonify'
import { soundToLight } from '../lib/spectrum'
import { useLab } from '../state/LabContext'

type Mode = 'wave' | 'parametric' | 'polar'
type Point = { x: number; y: number }

const PRESETS: { id: string; label: string; mode: Mode; wave?: string; x?: string; y?: string; polar?: string; span: number }[] = [
  { id: 'fifth', label: 'Fifth', mode: 'wave', wave: 'sin(2*pi*440*t) + 0.5*sin(2*pi*660*t)', span: 0.02 },
  { id: 'csharp', label: 'C♯4', mode: 'wave', wave: 'sin(2*pi*277.18*t)', span: 0.02 },
  { id: 'beats', label: 'Beats', mode: 'wave', wave: 'sin(2*pi*440*t) + sin(2*pi*442*t)', span: 1 },
  { id: 'damped', label: 'Damped', mode: 'wave', wave: 'exp(-2*t)*sin(2*pi*440*t)', span: 1.4 },
  { id: 'liss', label: 'Lissajous', mode: 'parametric', x: 'sin(3*t)', y: 'sin(2*t)', span: 6.2832 },
  { id: 'rose', label: 'Rose', mode: 'polar', polar: 'cos(5*theta)', span: 6.2832 },
]

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [delay, value])
  return debounced
}

export function Equations() {
  const { primary, setPrimary, engine } = useLab()
  const [mode, setMode] = useState<Mode>('wave')
  const [wave, setWave] = useState('sin(2*pi*440*t) + 0.5*sin(2*pi*660*t)')
  const [xExpr, setXExpr] = useState('sin(3*t)')
  const [yExpr, setYExpr] = useState('sin(2*t)')
  const [polar, setPolar] = useState('cos(5*theta)')
  const [span, setSpan] = useState(0.02)
  const plotRef = useRef<HTMLCanvasElement>(null)

  const waveD = useDebounced(wave, 160)
  const xD = useDebounced(xExpr, 160)
  const yD = useDebounced(yExpr, 160)
  const polarD = useDebounced(polar, 160)

  const analysis = useMemo(
    () => analyze(mode, waveD, xD, yD, polarD, Math.max(0.0005, span), primary.frequency),
    [mode, polarD, primary.frequency, span, waveD, xD, yD],
  )

  useEffect(() => {
    const canvas = plotRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(1.5, window.devicePixelRatio || 1)
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr))
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr))
    canvas.width = width
    canvas.height = height
    ctx.fillStyle = '#08090d'
    ctx.fillRect(0, 0, width, height)
    const points = analysis.plot.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    if (points.length < 2) return
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const point of points) {
      minX = Math.min(minX, point.x)
      maxX = Math.max(maxX, point.x)
      minY = Math.min(minY, point.y)
      maxY = Math.max(maxY, point.y)
    }
    if (mode === 'wave') {
      const peak = Math.max(0.5, Math.abs(minY), Math.abs(maxY))
      minY = -peak
      maxY = peak
    }
    const pad = 28 * dpr
    const sx = (x: number) => pad + ((x - minX) / (maxX - minX || 1)) * (width - pad * 2)
    const sy = (y: number) => height - pad - ((y - minY) / (maxY - minY || 1)) * (height - pad * 2)
    ctx.strokeStyle = 'rgba(244,240,232,0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(pad, sy(0))
    ctx.lineTo(width - pad, sy(0))
    if (mode !== 'wave') {
      ctx.moveTo(sx(0), pad)
      ctx.lineTo(sx(0), height - pad)
    }
    ctx.stroke()
    ctx.beginPath()
    let open = false
    for (const point of points) {
      const x = sx(point.x)
      const y = sy(point.y)
      if (!open) {
        ctx.moveTo(x, y)
        open = true
      } else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = `${analysis.hex}77`
    ctx.lineWidth = 6 * dpr
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.strokeStyle = analysis.hex
    ctx.lineWidth = 1.7 * dpr
    ctx.stroke()
  }, [analysis, mode])

  const rgb = analysis.nm === null ? { r: 40, g: 40, b: 44 } : wavelengthToRgb(analysis.nm)

  return (
    <div className="view" data-view="equation">
      <header className="view-head">
        <div className="kicker">04 — equations</div>
        <h1>Write a wave. Hear its strongest partial.</h1>
        <p className="lede">
          In waveform mode, t is seconds and the expression is the sound itself. Parametric and polar curves are drawn as geometry, then scanned as a wavetable at the lab’s current note.
        </p>
      </header>

      <div className="mode-switch" role="tablist" aria-label="Equation mode">
        {(
          [
            ['wave', 'Waveform f(t)'],
            ['parametric', 'Parametric'],
            ['polar', 'Polar r(θ)'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? 'chip active' : 'chip'} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="chips">
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="chip"
            onClick={() => {
              setMode(preset.mode)
              setSpan(preset.span)
              if (preset.wave) setWave(preset.wave)
              if (preset.x) setXExpr(preset.x)
              if (preset.y) setYExpr(preset.y)
              if (preset.polar) setPolar(preset.polar)
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="hero-grid">
        <Panel kicker="Expression" title={mode === 'wave' ? 'f(t)' : mode === 'polar' ? 'r(θ)' : 'x(t), y(t)'}>
          {mode === 'wave' && (
            <textarea data-testid="equation-input" value={wave} spellCheck={false} onChange={(event) => setWave(event.target.value)} aria-label="Waveform expression" />
          )}
          {mode === 'parametric' && (
            <>
              <label className="field">
                <span className="field-label">x(t)</span>
                <input value={xExpr} spellCheck={false} onChange={(event) => setXExpr(event.target.value)} aria-label="x of t" />
              </label>
              <label className="field">
                <span className="field-label">y(t)</span>
                <input value={yExpr} spellCheck={false} onChange={(event) => setYExpr(event.target.value)} aria-label="y of t" />
              </label>
            </>
          )}
          {mode === 'polar' && (
            <label className="field">
              <span className="field-label">r(theta)</span>
              <input data-testid="equation-input" value={polar} spellCheck={false} onChange={(event) => setPolar(event.target.value)} aria-label="Polar radius" />
            </label>
          )}
          <label className="field">
            <span className="field-label">{mode === 'wave' ? 'Plot span, seconds' : 'Parameter span'}</span>
            <input
              type="number"
              min={0.0005}
              step={0.001}
              value={span}
              onChange={(event) => setSpan(Number(event.target.value) || 0.02)}
            />
          </label>
          {analysis.error && <p className="error">{analysis.error}</p>}
          <p className="hint">
            Functions: sin, cos, tan, exp, log, sqrt, abs, min, max, hypot, atan2. Constants: pi, tau, e. Powers use ^ and associate to the right, so 2^3^2 is 512 and -2^2 is −4.
          </p>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              data-testid="equation-play"
              disabled={analysis.samples.length === 0 || analysis.error !== null}
              onClick={() => {
                void engine.playSamples(analysis.samples, analysis.sampleRate)
              }}
            >
              Listen
            </button>
            <button
              type="button"
              className="btn"
              disabled={analysis.dominantHz < 20}
              onClick={() => {
                if (analysis.dominantHz < 20 || !analysis.noteLabel) return
                setPrimary(analysis.dominantHz, analysis.noteLabel)
              }}
            >
              Adopt this tone
            </button>
          </div>
        </Panel>

        <Panel kicker="Dominant partial" title={analysis.noteLabel ? prettifyNote(analysis.noteLabel) : 'Quiet'} className="hero-panel">
          <Orb rgb={rgb} title={analysis.nm ? `${analysis.nm.toFixed(0)} nm` : '—'} caption={analysis.nm ? spectralName(analysis.nm) : 'no color yet'} />
          <div className="stats">
            <Stat label="Dominant" value={analysis.dominantHz >= 20 ? formatHz(analysis.dominantHz) : '—'} testId="stat-hz" />
            <Stat label="Nearest note" value={analysis.noteLabel ? prettifyNote(analysis.noteLabel) : '—'} sub={analysis.cents ?? ''} testId="stat-note" />
            <Stat label="Wavelength" value={analysis.nm ? `${analysis.nm.toFixed(1)} nm` : '—'} testId="stat-nm" />
          </div>
          {analysis.peaks.length > 0 && (
            <ul className="partials">
              {analysis.peaks.map((peak) => (
                <li key={peak.hz}>
                  {formatHz(peak.hz)}
                  <span>{prettifyNote(frequencyToNearestNote(peak.hz).label)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <figure className="canvas-frame plot">
        <figcaption>{mode === 'wave' ? 'f(t)' : mode === 'polar' ? 'polar plot' : 'parametric plot'}</figcaption>
        <canvas ref={plotRef} data-testid="equation-plot" />
      </figure>
    </div>
  )
}

function analyze(
  mode: Mode,
  wave: string,
  xExpr: string,
  yExpr: string,
  polar: string,
  span: number,
  rootHz: number,
) {
  const blank = {
    error: null as string | null,
    plot: [] as Point[],
    samples: new Float32Array(),
    sampleRate: 22050,
    dominantHz: 0,
    peaks: [] as { hz: number; magnitude: number }[],
    nm: null as number | null,
    hex: '#c8c2b6',
    noteLabel: null as string | null,
    cents: null as string | null,
  }
  try {
    const playRate = 22050
    let plot: Point[] = []
    let audible: Float32Array
    if (mode === 'wave') {
      const fn = compileExpression(wave)
      const at = (t: number) => fn({ t, theta: t, x: t, y: 0 })
      plot = samplePlot(900, (i, n) => {
        const t = (i / (n - 1)) * span
        return { x: t, y: at(t) }
      })
      const probed = sampleFunction(at, 16384, 1)
      audible = normalizePeak(sampleFunction(at, playRate, 2.4))
      return decorate(blank, plot, audible, playRate, spectralPeaks(probed, 16384, 4), rootHz)
    }
    if (mode === 'parametric') {
      const xFn = compileExpression(xExpr)
      const yFn = compileExpression(yExpr)
      const ctx = (t: number) => ({ t, theta: t, x: t, y: t })
      plot = samplePlot(900, (i, n) => {
        const t = (i / (n - 1)) * span
        return { x: xFn(ctx(t)), y: yFn(ctx(t)) }
      })
      const frame = (phase: number) => {
        const t = phase * span
        return (xFn(ctx(t)) + yFn(ctx(t))) / 2
      }
      const probed = scanWavetable(frame, rootHz, 16384, 1)
      audible = normalizePeak(scanWavetable(frame, rootHz, playRate, 2.2))
      return decorate(blank, plot, audible, playRate, spectralPeaks(probed, 16384, 4, 30, Math.max(4000, rootHz * 8)), rootHz)
    }
    const rFn = compileExpression(polar)
    plot = samplePlot(1000, (i, n) => {
      const theta = (i / (n - 1)) * span
      const radius = rFn({ t: theta, theta, x: 0, y: 0 })
      return { x: radius * Math.cos(theta), y: radius * Math.sin(theta) }
    })
    const frame = (phase: number) => rFn({ t: phase * span, theta: phase * span, x: 0, y: 0 })
    const probed = scanWavetable(frame, rootHz, 16384, 1)
    audible = normalizePeak(scanWavetable(frame, rootHz, playRate, 2.2))
    return decorate(blank, plot, audible, playRate, spectralPeaks(probed, 16384, 4, 30, Math.max(4000, rootHz * 8)), rootHz)
  } catch (error) {
    const message = error instanceof ExprError || error instanceof Error ? error.message : 'Could not read that expression'
    return { ...blank, error: message }
  }
}

function samplePlot(count: number, at: (index: number, count: number) => Point): Point[] {
  const points: Point[] = []
  for (let i = 0; i < count; i++) points.push(at(i, count))
  return points
}

function decorate(
  blank: {
    error: string | null
    plot: Point[]
    samples: Float32Array
    sampleRate: number
    dominantHz: number
    peaks: { hz: number; magnitude: number }[]
    nm: number | null
    hex: string
    noteLabel: string | null
    cents: string | null
  },
  plot: Point[],
  samples: Float32Array,
  sampleRate: number,
  peaks: { hz: number; magnitude: number }[],
  rootHz: number,
) {
  const dominantHz = peaks[0]?.hz ?? 0
  const coloring = dominantHz >= 20 ? dominantHz : rootHz
  const light = soundToLight(coloring)
  const nearest = frequencyToNearestNote(coloring)
  return {
    ...blank,
    plot,
    samples,
    sampleRate,
    dominantHz,
    peaks: peaks.filter((peak) => peak.hz >= 20),
    nm: light.wavelengthNm,
    hex: rgbToHex(wavelengthToRgb(light.wavelengthNm)),
    noteLabel: nearest.label,
    cents: describeCents(dominantHz >= 20 ? nearest.cents : 0),
  }
}
