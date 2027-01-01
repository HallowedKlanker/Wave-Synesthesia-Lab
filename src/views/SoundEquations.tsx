import { useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { EquationEnsemble } from '../audio/equationAudio'
import { advance, counterText, createSim, drawFigure, resetGrowth, stepGrowth, type Sim } from '../lib/figureDraw'
import { FIGURES, defaultParams, figureById, type FigureId } from '../lib/soundFigures'
import { DEFAULT_RACK, type ModifierRack, type SandboxEquation } from '../lib/equationSandbox'
import { EquationSandbox, ModifierRack as ModifierRackPanel, forkFromFigure } from './EquationSandbox'
import { TuningFork } from './TuningFork'
import { useLab } from '../state/LabContext'

const EVENT_FIGURES = new Set<FigureId>(['fibonacci', 'euclid', 'sierpinski', 'cantor', 'pascal', 'koch', 'conway', 'binary', 'fir', 'tree3d', 'brownian'])

export function SoundEquations() {
  const { engine, stopToken } = useLab()
  const ensemble = useMemo(() => new EquationEnsemble(engine), [engine])
  const [playing, setPlaying] = useState<FigureId[]>([])
  const [solo, setSolo] = useState<FigureId | null>(null)
  const [tab, setTab] = useState<'figures' | 'sandbox' | 'fork'>('figures')
  const [seed, setSeed] = useState<SandboxEquation | null>(null)
  const [rack, setRack] = useState<ModifierRack>({ ...DEFAULT_RACK })
  const [params, setParams] = useState<Record<FigureId, Record<string, number>>>(() =>
    Object.fromEntries(FIGURES.map((figure) => [figure.id, defaultParams(figure)])) as Record<FigureId, Record<string, number>>,
  )

  useEffect(() => {
    setPlaying([])
    ensemble.stopAll()
  }, [stopToken, ensemble])

  useEffect(() => () => ensemble.stopAll(), [ensemble])

  async function toggle(id: FigureId) {
    if (playing.includes(id)) {
      ensemble.mute(id)
      setPlaying((current) => current.filter((item) => item !== id))
      return
    }
    await ensemble.play(id, params[id])
    setPlaying((current) => (current.includes(id) ? current : [...current, id]))
  }

  function setParam(id: FigureId, key: string, value: number) {
    setParams((current) => ({ ...current, [id]: { ...current[id], [key]: value } }))
  }

  return (
    <div className="view view-soundeq" data-view="soundeq">
      <header className="view-head compact">
        <div className="kicker">Equations of sound</div>
        <h1>See the figure. Hear the equation.</h1>
        <p className="lede">
          Each tile is a live figure. Play several at once and they layer, or open one for the sliders. Growth figures can be replayed from a single seed.
        </p>
      </header>
      <div className="chips">
        <button type="button" className={tab === 'figures' ? 'chip active' : 'chip'} onClick={() => setTab('figures')}>
          Figures
        </button>
        <button type="button" className={tab === 'sandbox' ? 'chip active' : 'chip'} onClick={() => setTab('sandbox')}>
          Custom sandbox
        </button>
        <button type="button" className={tab === 'fork' ? 'chip active' : 'chip'} onClick={() => setTab('fork')}>
          Tuning fork
        </button>
      </div>
      {tab === 'sandbox' ? (
        <EquationSandbox ensemble={ensemble} seed={seed} onSeedUsed={() => setSeed(null)} />
      ) : tab === 'fork' ? (
        <TuningFork />
      ) : (
      <div className="eq-grid">
        {FIGURES.map((figure) => (
          <FigureTile
            key={figure.id}
            id={figure.id}
            params={params[figure.id]}
            playing={playing.includes(figure.id)}
            ensemble={ensemble}
            rack={rack}
            onToggle={() => void toggle(figure.id)}
            onOpen={() => setSolo(figure.id)}
            onFork={() => {
              setSeed(forkFromFigure(figure.id))
              setTab('sandbox')
            }}
          />
        ))}
      </div>
      )}
      {solo && (
        <SoloView
          id={solo}
          params={params[solo]}
          playing={playing.includes(solo)}
          ensemble={ensemble}
          onParam={(key, value) => setParam(solo, key, value)}
          rack={rack}
          onRack={setRack}
          onToggle={() => void toggle(solo)}
          onClose={() => setSolo(null)}
        />
      )}
    </div>
  )
}

function FigureTile({
  id,
  params,
  playing,
  ensemble,
  rack,
  onToggle,
  onOpen,
  onFork,
}: {
  id: FigureId
  params: Record<string, number>
  playing: boolean
  ensemble: EquationEnsemble
  rack: ModifierRack
  onToggle: () => void
  onOpen: () => void
  onFork: () => void
}) {
  const figure = figureById(id)
  const simRef = useRef<Sim | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const waveRef = useRef<HTMLCanvasElement>(null)
  const [counter, setCounter] = useState('—')
  const visible = useRef(true)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new IntersectionObserver((entries) => {
      visible.current = entries[0]?.isIntersecting ?? true
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useFigureLoop({
    id,
    params,
    playing,
    ensemble,
    rack,
    canvasRef,
    waveRef,
    simRef,
    visible,
    large: false,
    onCounter: setCounter,
  })

  return (
    <article className="eq-tile">
      <button type="button" className="eq-open" onClick={onOpen} aria-label={`Open ${figure.title} solo view`}>
        <canvas ref={canvasRef} width={280} height={150} />
      </button>
      <div className="eq-meta">
        <strong>{figure.title}</strong>
        <span className="eq-formula">{figure.formula}</span>
        <span className="hint">
          {counter} {figure.counter}
        </span>
      </div>
      <canvas ref={waveRef} className="eq-wave" width={280} height={36} aria-label={`Sound of ${figure.title}`} />
      <div className="eq-actions">
        <button type="button" className={playing ? 'btn btn-primary' : 'btn'} onClick={onToggle}>
          {playing ? 'Mute' : 'Play'}
        </button>
        <button type="button" className="btn" onClick={onFork}>
          Fork to sandbox
        </button>
        {figure.growth && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (simRef.current) resetGrowth(simRef.current, id, params)
            }}
          >
            Replay
          </button>
        )}
      </div>
    </article>
  )
}

function SoloView({
  id,
  params,
  playing,
  ensemble,
  rack,
  onRack,
  onParam,
  onToggle,
  onClose,
}: {
  id: FigureId
  params: Record<string, number>
  playing: boolean
  ensemble: EquationEnsemble
  rack: ModifierRack
  onRack: (rack: ModifierRack) => void
  onParam: (key: string, value: number) => void
  onToggle: () => void
  onClose: () => void
}) {
  const figure = figureById(id)
  const simRef = useRef<Sim | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const waveRef = useRef<HTMLCanvasElement>(null)
  const visible = useRef(true)
  const [counter, setCounter] = useState('—')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useFigureLoop({
    id,
    params,
    playing,
    ensemble,
    rack,
    canvasRef,
    waveRef,
    simRef,
    visible,
    large: true,
    onCounter: setCounter,
  })

  return (
    <div className="eq-solo" role="dialog" aria-modal="true" aria-label={`${figure.title} solo view`}>
      <div className="eq-solo-card">
        <header className="eq-solo-head">
          <div>
            <div className="kicker">{figure.formula}</div>
            <h2>{figure.title}</h2>
            <p className="hint">
              {counter} {figure.counter}
            </p>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </header>
        <canvas ref={canvasRef} className="eq-solo-canvas" width={720} height={380} />
        <canvas ref={waveRef} className="eq-wave" width={720} height={48} aria-label={`Sound of ${figure.title}`} />
        <ModifierRackPanel rack={rack} onChange={onRack} />
        <div className="eq-sliders">
          {figure.params.map((param) => (
            <label key={param.key} className="synth-slider">
              <span>
                {param.label} <em>{params[param.key]}</em>
              </span>
              <input
                type="range"
                min={param.min}
                max={param.max}
                step={param.step}
                value={params[param.key]}
                onChange={(event) => onParam(param.key, Number(event.target.value))}
              />
            </label>
          ))}
        </div>
        <div className="eq-actions">
          <button type="button" className={playing ? 'btn btn-primary' : 'btn'} onClick={onToggle}>
            {playing ? 'Mute' : 'Play'}
          </button>
          {figure.growth && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (simRef.current) stepGrowth(simRef.current, id)
                }}
              >
                Step
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (simRef.current) resetGrowth(simRef.current, id, params)
                }}
              >
                Replay
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function useFigureLoop({
  id,
  params,
  playing,
  ensemble,
  rack,
  canvasRef,
  waveRef,
  simRef,
  visible,
  large,
  onCounter,
}: {
  id: FigureId
  params: Record<string, number>
  playing: boolean
  ensemble: EquationEnsemble
  rack: ModifierRack
  canvasRef: RefObject<HTMLCanvasElement | null>
  waveRef: RefObject<HTMLCanvasElement | null>
  simRef: MutableRefObject<Sim | null>
  visible: MutableRefObject<boolean>
  large: boolean
  onCounter: (value: string) => void
}) {
  const paramsRef = useRef(params)
  const playingRef = useRef(playing)
  const rackRef = useRef(rack)
  paramsRef.current = params
  playingRef.current = playing
  rackRef.current = rack

  useEffect(() => {
    simRef.current = createSim(id, paramsRef.current)
    let frame = 0
    let last = performance.now()
    let lastCount = ''
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const sim = simRef.current
      const canvas = canvasRef.current
      if (!sim || !canvas) return
      if (!large && !visible.current) return
      if (!large && !reduced && Math.floor(now / 40) === Math.floor((now - dt * 1000) / 40)) {
        /* keep going; the skip below limits grid work */
      }
      advance(sim, id, paramsRef.current, dt, !large)
      const ctx = canvas.getContext('2d')
      if (ctx) {
        drawFigure(ctx, canvas.width, canvas.height, id, paramsRef.current, sim)
        const depth = rackRef.current.depth
        if (depth > 0) {
          ctx.save()
          ctx.globalAlpha = rackRef.current.decay
          ctx.translate(canvas.width / 2, canvas.height / 2)
          ctx.scale(1 / rackRef.current.multiplier, 1 / rackRef.current.multiplier)
          ctx.translate(-canvas.width / 2, -canvas.height / 2)
          drawFigure(ctx, canvas.width, canvas.height, id, paramsRef.current, sim)
          ctx.restore()
        }
        if (rackRef.current.chaos > 3) {
          ctx.strokeStyle = 'rgba(255, 210, 140, 0.45)'
          ctx.beginPath()
          let x = 0.42
          for (let i = 0; i < 24; i++) {
            x = rackRef.current.chaos * x * (1 - x)
            const px = (i / 23) * canvas.width
            const py = canvas.height - x * canvas.height
            if (i === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.stroke()
        }
      }
      const text = counterText(id, sim, paramsRef.current)
      if (text !== lastCount) {
        lastCount = text
        onCounter(text)
      }
      if (playingRef.current) {
        const signal = id === 'lorenz' ? sim.lorenz.x : id === 'euler' ? sim.t : sim.counter
        ensemble.setRack(id, rackRef.current)
      ensemble.follow(id, paramsRef.current, signal)
        if (sim.pulse) ensemble.pulse(id, sim.pulse)
        else if (EVENT_FIGURES.has(id) && !sim.pulse && Math.floor(sim.t * 3) !== Math.floor((sim.t - dt) * 3) && id !== 'conway' && id !== 'binary' && id !== 'fir' && id !== 'tree3d' && id !== 'brownian') {
          ensemble.pulse(id, 220 + ((sim.counter + Math.floor(sim.t * 3)) % 8) * 40)
        }
      }
      drawWave(waveRef.current, ensemble.analyser(id), playingRef.current)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [id, large, ensemble, canvasRef, waveRef, simRef, visible, onCounter])
}

function drawWave(canvas: HTMLCanvasElement | null, analyser: AnalyserNode | null, playing: boolean) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.fillStyle = '#08090d'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = playing && analyser ? '#f0c27a' : 'rgba(244,240,232,0.25)'
  ctx.beginPath()
  if (!playing || !analyser) {
    ctx.moveTo(0, h / 2)
    ctx.lineTo(w, h / 2)
    ctx.stroke()
    return
  }
  const data = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(data)
  for (let i = 0; i < data.length; i++) {
    const x = (i / (data.length - 1)) * w
    const y = h / 2 + data[i] * h * 0.42
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}
