import { useEffect, useMemo, useRef, useState } from 'react'
import { ForkAudio } from '../audio/forkAudio'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { describeCents } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import {
  FORK_PRESETS,
  FORK_STORE,
  beatFrequency,
  centsFromA440,
  clampForkHz,
  encodeForkShare,
  forkEnvelope,
  hzFromCents,
  hzFromLogSlider,
  logSliderFromHz,
  nudgeHz,
  parseForkHz,
  readForkShare,
  strikeVelocity,
} from '../lib/tuningFork'
import { useLab } from '../state/LabContext'

type ForkState = { hz: number; struckAt: number | null; velocity: number }

function loadInitial(): { a: number; b: number; compare: boolean } {
  const shared = readForkShare(window.location.hash)
  if (shared) return shared
  try {
    const raw = localStorage.getItem(FORK_STORE)
    if (raw) {
      const parsed = JSON.parse(raw) as { a?: number; b?: number; compare?: boolean }
      return {
        a: clampForkHz(Number(parsed.a) || 432),
        b: clampForkHz(Number(parsed.b) || 440),
        compare: Boolean(parsed.compare),
      }
    }
  } catch {
    /* private mode */
  }
  return { a: 432, b: 440, compare: false }
}

export function TuningFork() {
  const { engine, stopToken } = useLab()
  const audio = useMemo(() => new ForkAudio(engine), [engine])
  const initial = useMemo(() => loadInitial(), [])
  const [compare, setCompare] = useState(initial.compare)
  const [sympathetic, setSympathetic] = useState(false)
  const [sustain, setSustain] = useState(7)
  const [velocity, setVelocity] = useState(0.8)
  const [forks, setForks] = useState<ForkState[]>([
    { hz: initial.a, struckAt: null, velocity: 0.8 },
    { hz: initial.b, struckAt: null, velocity: 0.8 },
  ])
  const [now, setNow] = useState(() => performance.now())
  const forksRef = useRef(forks)
  forksRef.current = forks

  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 32)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    audio.stopAll()
    setForks((current) => current.map((fork) => ({ ...fork, struckAt: null })))
  }, [stopToken, audio])

  useEffect(() => () => audio.stopAll(), [audio])

  useEffect(() => {
    const state = { a: forks[0].hz, b: forks[1].hz, compare }
    try {
      localStorage.setItem(FORK_STORE, JSON.stringify(state))
    } catch {
      /* private mode */
    }
  }, [forks, compare])

  function setHz(index: number, hz: number) {
    const next = clampForkHz(hz)
    setForks((current) => current.map((fork, i) => (i === index ? { ...fork, hz: next } : fork)))
    audio.retune(index === 0 ? 'a' : 'b', next)
  }

  async function strike(index: number, tapY: number, height: number) {
    const strength = strikeVelocity(tapY, height, velocity)
    const fork = forksRef.current[index]
    await audio.strike(fork.hz, strength, sustain, 0.28, index === 0 ? 'a' : 'b')
    if (sympathetic) {
      const other = index === 0 ? 1 : 0
      if (Math.abs(forksRef.current[other].hz - fork.hz) < 0.05) {
        await audio.strike(fork.hz, strength * 0.22, sustain, 0.16, 'sym')
      }
    }
    const struckAt = performance.now()
    setForks((current) => current.map((item, i) => (i === index ? { ...item, struckAt, velocity: strength } : item)))
  }

  const shown = compare ? forks : forks.slice(0, 1)
  const beat = beatFrequency(forks[0].hz, forks[1].hz)

  return (
    <div className="view view-fork" data-view="fork">
      <header className="view-head compact">
        <div className="kicker">Tuning fork</div>
        <h1>Sound you feel, not just hear.</h1>
        <p className="lede">Tap a prong to strike the fork. Tune it to any frequency from 20 Hz to 20 kHz. The color follows the pitch and fades as the ring dies away.</p>
      </header>
      <div className="chips">
        <button type="button" className={compare ? 'chip active' : 'chip'} onClick={() => setCompare((value) => !value)}>
          {compare ? 'Comparison on' : 'Compare two forks'}
        </button>
        <button type="button" className={sympathetic ? 'chip active' : 'chip'} onClick={() => setSympathetic((value) => !value)}>
          Sympathetic resonance
        </button>
        {compare && (
          <>
            <button type="button" className="btn" onClick={() => void strike(0, 8, 100)}>
              A only
            </button>
            <button type="button" className="btn" onClick={() => void strike(1, 8, 100)}>
              B only
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                void strike(0, 8, 100)
                void strike(1, 8, 100)
              }}
            >
              Strike both
            </button>
          </>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => {
            const hash = encodeForkShare({ a: forks[0].hz, b: forks[1].hz, compare })
            window.history.replaceState(null, '', hash)
            void navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}${hash}`)
          }}
        >
          Copy share link
        </button>
      </div>
      <div className={compare ? 'fork-row' : 'fork-row single'}>
        {shown.map((fork, index) => (
          <ForkCard
            key={index}
            label={compare ? (index === 0 ? 'Fork A' : 'Fork B') : 'Fork'}
            fork={fork}
            now={now}
            sustain={sustain}
            onHz={(hz) => setHz(index, hz)}
            onStrike={(y, height) => void strike(index, y, height)}
          />
        ))}
      </div>
      {compare && (
        <section className="fork-beat" aria-live="polite">
          <strong>{beat.toFixed(2)} Hz beat</strong>
          <span>
            {forks[0].hz.toFixed(1)} Hz and {forks[1].hz.toFixed(1)} Hz
          </span>
          <BeatCanvas a={forks[0]} b={forks[1]} now={now} sustain={sustain} />
        </section>
      )}
      <div className="eq-sliders">
        <label className="synth-slider">
          <span>
            Sustain <em>{sustain.toFixed(1)} s</em>
          </span>
          <input type="range" min={2} max={12} step={0.1} value={sustain} onChange={(event) => setSustain(Number(event.target.value))} />
        </label>
        <label className="synth-slider">
          <span>
            Strike strength <em>{velocity.toFixed(2)}</em>
          </span>
          <input type="range" min={0.1} max={1} step={0.01} value={velocity} onChange={(event) => setVelocity(Number(event.target.value))} />
        </label>
      </div>
    </div>
  )
}

function ForkCard({
  label,
  fork,
  now,
  sustain,
  onHz,
  onStrike,
}: {
  label: string
  fork: ForkState
  now: number
  sustain: number
  onHz: (hz: number) => void
  onStrike: (tapY: number, height: number) => void
}) {
  const [typed, setTyped] = useState(fork.hz.toFixed(1))
  const [cents, setCents] = useState(0)
  useEffect(() => setTyped(fork.hz.toFixed(1)), [fork.hz])
  const elapsed = fork.struckAt === null ? 99 : (now - fork.struckAt) / 1000
  const amp = fork.struckAt === null ? 0 : forkEnvelope(elapsed, sustain, fork.velocity)
  const light = soundToLight(fork.hz)
  const hex = rgbToHex(wavelengthToRgb(light.wavelengthNm))
  const note = centsFromA440(fork.hz)
  const glow = 8 + amp * 36

  return (
    <article className="fork-card" style={{ boxShadow: `0 0 ${glow}px ${hex}` }}>
      <div className="kicker">{label}</div>
      <button
        type="button"
        className="fork-hit"
        aria-label={`Strike ${label} at ${fork.hz.toFixed(1)} hertz`}
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          onStrike(event.clientY - rect.top, rect.height)
        }}
      >
        <ForkDrawing hz={fork.hz} amplitude={amp} color={hex} now={now} />
      </button>
      <div className="chips">
        {FORK_PRESETS.map((preset) => (
          <button key={preset} type="button" className={Math.abs(fork.hz - preset) < 0.05 ? 'chip active' : 'chip'} onClick={() => onHz(preset)}>
            {preset} Hz
          </button>
        ))}
      </div>
      <label className="synth-slider">
        <span>
          Tune <em>{fork.hz.toFixed(1)} Hz</em>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={logSliderFromHz(fork.hz)}
          aria-label={`${label} frequency`}
          onChange={(event) => onHz(hzFromLogSlider(Number(event.target.value)))}
        />
      </label>
      <div className="fork-tune">
        <label className="field">
          <span className="field-label">Hz</span>
          <input
            value={typed}
            inputMode="decimal"
            aria-label={`${label} frequency in hertz`}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={() => {
              const parsed = parseForkHz(typed)
              if (parsed !== null) onHz(parsed)
              else setTyped(fork.hz.toFixed(1))
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              const parsed = parseForkHz(typed)
              if (parsed !== null) onHz(parsed)
            }}
          />
        </label>
        <button type="button" className="btn" onClick={() => onHz(nudgeHz(fork.hz, -0.1))}>
          −0.1 Hz
        </button>
        <button type="button" className="btn" onClick={() => onHz(nudgeHz(fork.hz, 0.1))}>
          +0.1 Hz
        </button>
      </div>
      <label className="synth-slider">
        <span>
          Fine cents <em>{cents.toFixed(0)}</em>
        </span>
        <input
          type="range"
          min={-100}
          max={100}
          step={1}
          value={cents}
          onChange={(event) => {
            const next = Number(event.target.value)
            const base = hzFromCents(fork.hz, -cents)
            setCents(next)
            onHz(hzFromCents(base, next))
          }}
        />
      </label>
      <p className="fork-readout">
        <span className="eq-swatch" style={{ background: hex, opacity: 0.35 + amp * 0.65 }} />
        <span>
          {fork.hz.toFixed(1)} Hz · {note.note} · {describeCents(note.cents)} of A440 tuning · {light.wavelengthNm.toFixed(1)} nm · {hex}
        </span>
      </p>
      <EnvelopeCanvas amplitude={amp} hz={fork.hz} now={now} color={hex} />
    </article>
  )
}

function ForkDrawing({ hz, amplitude, color, now }: { hz: number; amplitude: number; color: string; now: number }) {
  const swing = Math.sin((now / 1000) * hz * Math.PI * 2) * amplitude * 7
  return (
    <svg viewBox="0 0 160 220" className="fork-svg" aria-hidden="true">
      <g fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" opacity={0.45 + amplitude * 0.55}>
        <path d={`M62 ${36 + swing} C62 92, 62 108, 80 118`} />
        <path d={`M98 ${36 - swing} C98 92, 98 108, 80 118`} />
        <path d="M80 118 L80 188" />
        <path d="M64 196 L96 196" />
      </g>
    </svg>
  )
}

function EnvelopeCanvas({ amplitude, hz, now, color }: { amplitude: number; hz: number; now: number; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = '#08090d'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = color
    ctx.beginPath()
    for (let x = 0; x < w; x++) {
      const t = now / 1000 + x / 800
      const y = h * 0.62 + Math.sin(t * hz * Math.PI * 2) * amplitude * h * 0.38
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.strokeStyle = 'rgba(244,240,232,0.55)'
    ctx.beginPath()
    ctx.moveTo(0, h * 0.18)
    ctx.lineTo(w * Math.min(1, amplitude), h * 0.18)
    ctx.stroke()
  }, [amplitude, hz, now, color])
  return <canvas ref={ref} className="fork-wave" width={320} height={72} aria-label="Decaying waveform and envelope" />
}

function BeatCanvas({ a, b, now, sustain }: { a: ForkState; b: ForkState; now: number; sustain: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = '#08090d'
    ctx.fillRect(0, 0, w, h)
    const ampA = a.struckAt === null ? 0 : forkEnvelope((now - a.struckAt) / 1000, sustain, a.velocity)
    const ampB = b.struckAt === null ? 0 : forkEnvelope((now - b.struckAt) / 1000, sustain, b.velocity)
    ctx.strokeStyle = '#f0c27a'
    ctx.beginPath()
    for (let x = 0; x < w; x++) {
      const t = now / 1000 + x / 400
      const sample = Math.sin(t * a.hz * Math.PI * 2) * ampA + Math.sin(t * b.hz * Math.PI * 2) * ampB
      const y = h / 2 + sample * h * 0.28
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }, [a, b, now, sustain])
  return <canvas ref={ref} className="fork-wave" width={640} height={90} aria-label="Beat interference" />
}
