import { useEffect, useRef, useState } from 'react'
import { pitchColor } from '../lib/colorAggregate'
import { rgbCss } from '../lib/color'
import { formatHz, noteToFrequency, prettifyNote } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import { fibonacciRatios, fibonacciSequence, isPrime, phyllotaxis, sacksCoord, ulamCoord } from '../lib/spirals'
import { useLab } from '../state/LabContext'

type Pattern = 'ulam' | 'sacks' | 'fibonacci' | 'harmonics'

export function Patterns() {
  const { engine, setPrimary } = useLab()
  const [pattern, setPattern] = useState<Pattern>('ulam')
  const [asHarmonic, setAsHarmonic] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fundamental = noteToFrequency('C3')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const width = (canvas.width = Math.max(320, canvas.clientWidth || 720))
    const height = (canvas.height = Math.max(320, canvas.clientHeight || 520))
    ctx.fillStyle = '#08090d'
    ctx.fillRect(0, 0, width, height)
    const count = pattern === 'fibonacci' ? 220 : 900
    for (let n = 1; n <= count; n++) {
      const freq = asHarmonic ? fundamental * n : Math.max(1, n)
      const color = pitchColor(freq)
      let x = 0
      let y = 0
      let size = 4
      if (pattern === 'ulam') {
        const coord = ulamCoord(n)
        const scale = Math.min(width, height) / 64
        x = width / 2 + coord.x * scale
        y = height / 2 - coord.y * scale
        size = isPrime(n) ? 5.5 : 2.4
      } else if (pattern === 'sacks') {
        const coord = sacksCoord(n)
        const scale = Math.min(width, height) / 68
        x = width / 2 + coord.x * scale
        y = height / 2 - coord.y * scale
        size = isPrime(n) ? 4.5 : 2
      } else if (pattern === 'fibonacci') {
        const coord = phyllotaxis(n, 11)
        x = width / 2 + coord.x
        y = height / 2 + coord.y
        size = 5
      } else {
        const theta = n * 0.55
        const radius = 18 * Math.sqrt(n)
        x = width / 2 + Math.cos(theta) * radius
        y = height / 2 + Math.sin(theta) * radius
        size = 6
      }
      ctx.fillStyle = rgbCss(color)
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
    }
  }, [asHarmonic, fundamental, pattern])

  const ratios = fibonacciRatios(8)
  const series = fibonacciSequence(8)

  return (
    <div className="view" data-view="patterns">
      <header className="view-head">
        <div className="kicker">Number and harmony</div>
        <h1>Integers, dyed by the same map.</h1>
        <p className="lede">
          Each integer is treated as a frequency in hertz, or as a harmonic of C3. The color is the octave-equivalent visible wavelength. Primes are drawn larger on the Ulam and Sacks spirals. None of this says a prime is a color in nature. It says the map is consistent.
        </p>
      </header>
      <div className="chips">
        {(
          [
            ['ulam', 'Ulam'],
            ['sacks', 'Sacks'],
            ['fibonacci', 'Fibonacci'],
            ['harmonics', 'Harmonics'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={pattern === id ? 'chip active' : 'chip'} onClick={() => setPattern(id)}>
            {label}
          </button>
        ))}
        <button type="button" className={asHarmonic ? 'chip active' : 'chip'} onClick={() => setAsHarmonic((value) => !value)}>
          {asHarmonic ? 'n × C3' : 'n as Hz'}
        </button>
      </div>
      <figure className="canvas-frame plot" data-testid="pattern-canvas">
        <figcaption>
          {pattern === 'ulam' && 'Ulam spiral'}
          {pattern === 'sacks' && 'Sacks spiral'}
          {pattern === 'fibonacci' && 'Phyllotaxis at the golden angle'}
          {pattern === 'harmonics' && 'Harmonic series as a spiral'}
        </figcaption>
        <canvas ref={canvasRef} />
      </figure>
      {pattern === 'fibonacci' && (
        <div className="chips">
          {ratios.map((row) => (
            <button
              key={row.right}
              type="button"
              className="chip"
              onClick={() => {
                const low = 220
                const high = low * row.ratio
                setPrimarySafe(setPrimary, low)
                void engine.playChord([low, high], 1.2)
              }}
            >
              {row.left}:{row.right} · {row.ratio.toFixed(3)}
            </button>
          ))}
        </div>
      )}
      {pattern === 'harmonics' && (
        <div className="chips">
          {series.map((n) => {
            const freq = fundamental * n
            const light = soundToLight(freq)
            return (
              <button
                key={n}
                type="button"
                className="chip"
                style={{ borderColor: rgbCss(pitchColor(freq)) }}
                onClick={() => {
                  setPrimarySafe(setPrimary, freq)
                  void engine.playTone('harmonic', freq, { duration: 0.7 })
                }}
              >
                {n} · {formatHz(freq)} · {light.wavelengthNm.toFixed(0)} nm
              </button>
            )
          })}
        </div>
      )}
      <p className="hint">
        Fibonacci ratios walk toward φ ≈ 1.618. The harmonic buttons play n times C3 ({prettifyNote('C3')}, {formatHz(fundamental)}).
      </p>
    </div>
  )
}

function setPrimarySafe(setPrimary: (frequency: number, label: string) => void, frequency: number) {
  setPrimary(frequency, formatHz(frequency))
}
