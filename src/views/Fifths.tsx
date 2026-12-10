import { useEffect, useRef, useState } from 'react'
import { pitchColor } from '../lib/colorAggregate'
import { rgbCss } from '../lib/color'
import { noteToFrequency, prettifyNote } from '../lib/notes'
import { chaosMove, circlePoint, FIFTHS } from '../lib/spirals'
import { useLab } from '../state/LabContext'

const PROGRESSION = [0, 3, 4, 0]

export function Fifths() {
  const { engine, setLiveNotes, setPrimary } = useLab()
  const [chaos, setChaos] = useState(false)
  const [count, setCount] = useState(3)
  const [jump, setJump] = useState(0.5)
  const [noRepeat, setNoRepeat] = useState(true)
  const [speed, setSpeed] = useState(4)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef({ x: 0, y: 0, last: -1, step: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !chaos) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const vertices = FIFTHS.slice(0, count).map((name, index) => {
      const point = circlePoint(index, count, 1)
      return { name, frequency: noteToFrequency(`${name}4`), ...point }
    })
    const size = (canvas.width = canvas.height = Math.max(320, Math.min(canvas.clientWidth || 520, 640)))
    ctx.fillStyle = '#08090d'
    ctx.fillRect(0, 0, size, size)
    stateRef.current = { x: 0, y: 0, last: -1, step: 0 }
    for (let n = 0; n < 700; n++) {
      let pick = Math.floor(Math.random() * vertices.length)
      if (noRepeat && vertices.length > 1) {
        while (pick === stateRef.current.last) pick = Math.floor(Math.random() * vertices.length)
      }
      const vertex = vertices[pick]
      const next = chaosMove(stateRef.current.x, stateRef.current.y, vertex.x, vertex.y, jump)
      stateRef.current = { x: next.x, y: next.y, last: pick, step: n + 1 }
      ctx.fillStyle = rgbCss(pitchColor(vertex.frequency))
      ctx.fillRect(size / 2 + next.x * (size * 0.42), size / 2 + next.y * (size * 0.42), 2, 2)
    }
    let frame = 0
    let acc = 0
    let last = performance.now()
    let alive = true
    const tick = (now: number) => {
      if (!alive) return
      acc += ((now - last) / 1000) * speed
      last = now
      let guard = 0
      while (acc >= 1 && guard < 40) {
        acc -= 1
        guard += 1
        let pick = Math.floor(Math.random() * vertices.length)
        if (noRepeat && vertices.length > 1) {
          while (pick === stateRef.current.last) pick = Math.floor(Math.random() * vertices.length)
        }
        const vertex = vertices[pick]
        const next = chaosMove(stateRef.current.x, stateRef.current.y, vertex.x, vertex.y, jump)
        stateRef.current = { x: next.x, y: next.y, last: pick, step: stateRef.current.step + 1 }
        const px = size / 2 + next.x * (size * 0.42)
        const py = size / 2 + next.y * (size * 0.42)
        ctx.fillStyle = rgbCss(pitchColor(vertex.frequency))
        ctx.fillRect(px, py, 2, 2)
        if (stateRef.current.step % Math.max(1, Math.round(speed / 6)) === 0) {
          void engine.playTone('chaos', vertex.frequency, { duration: Math.min(0.28, 1 / speed), gain: 0.12 })
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [chaos, count, engine, jump, noRepeat, speed])

  async function playProgression() {
    const start = engine.currentTime + 0.1
    for (let i = 0; i < PROGRESSION.length; i++) {
      const name = FIFTHS[PROGRESSION[i]]
      const root = noteToFrequency(`${name}3`)
      const third = root * (i % 2 === 0 ? 2 ** (4 / 12) : 2 ** (3 / 12))
      const fifth = root * 2 ** (7 / 12)
      await engine.scheduleTone(root, start + i * 0.7, 0.65, 0.12)
      await engine.scheduleTone(third, start + i * 0.7, 0.65, 0.1)
      await engine.scheduleTone(fifth, start + i * 0.7, 0.65, 0.1)
    }
  }

  return (
    <div className="view" data-view="fifths">
      <header className="view-head">
        <div className="kicker">Circle of fifths</div>
        <h1>Twelve keys, twelve hues, one game.</h1>
        <p className="lede">
          Each tonic is colored by the octave map of that pitch. A progression walks the circle. Chaos-game mode, in the spirit of a vertex walk, drops a dot part of the way toward a chosen key and plays that key.
        </p>
      </header>
      <div className="chips">
        <button type="button" className="btn btn-primary" onClick={() => void playProgression()}>
          Play I–IV–V–I from C
        </button>
        <button type="button" className={chaos ? 'chip active' : 'chip'} data-testid="chaos-toggle" onClick={() => setChaos((value) => !value)}>
          {chaos ? 'Chaos game on' : 'Chaos game'}
        </button>
      </div>
      {!chaos && (
        <div className="fifths" data-testid="fifths-wheel">
          {FIFTHS.map((name, index) => {
            const point = circlePoint(index, 12, 42)
            const color = pitchColor(noteToFrequency(`${name}4`))
            return (
              <button
                key={name}
                type="button"
                className="fifth-key"
                style={{
                  left: `${50 + point.x}%`,
                  top: `${50 + point.y}%`,
                  background: rgbCss(color),
                  color: color.r + color.g + color.b > 420 ? '#1c140e' : '#f6f1e8',
                }}
                onClick={() => {
                  const frequency = noteToFrequency(`${name}4`)
                  setPrimary(frequency, `${name}4`)
                  setLiveNotes([{ frequency, velocity: 0.8 }])
                  void engine.playTone('fifth', frequency, { duration: 0.8 })
                }}
              >
                {prettifyNote(`${name}4`)}
              </button>
            )
          })}
        </div>
      )}
      {chaos && (
        <>
          <div className="chips">
            {[3, 4, 6, 12].map((value) => (
              <button key={value} type="button" className={count === value ? 'chip active' : 'chip'} onClick={() => setCount(value)}>
                {value === 3 ? 'Triangle' : value === 4 ? 'Square' : value === 6 ? 'Hexagon' : 'Dodecagon'}
              </button>
            ))}
            <button type="button" className={noRepeat ? 'chip active' : 'chip'} onClick={() => setNoRepeat((value) => !value)}>
              {noRepeat ? 'No repeat vertex' : 'Repeats allowed'}
            </button>
          </div>
          <label className="field">
            <span className="field-label">Jump ratio {jump.toFixed(2)}</span>
            <input type="range" min={0.3} max={0.75} step={0.01} value={jump} onChange={(event) => setJump(Number(event.target.value))} />
          </label>
          <label className="field">
            <span className="field-label">Speed {speed.toFixed(0)} steps/s</span>
            <input type="range" min={1} max={24} value={speed} onChange={(event) => setSpeed(Number(event.target.value))} />
          </label>
          <figure className="canvas-frame plot" data-testid="chaos-canvas">
            <figcaption>Chaos game on the chosen vertices</figcaption>
            <canvas ref={canvasRef} />
          </figure>
          <p className="hint">
            A jump of 0.5 is the midpoint. Squares stay interesting when the same vertex cannot be chosen twice in a row. Dots take the color of the vertex they walked toward.
          </p>
        </>
      )}
    </div>
  )
}
