import { useEffect, useRef } from 'react'
import { hexToRgb } from '../lib/color'
import { chladniValue } from '../lib/chladni'

const SIZE = 240

export function ChladniPlate({ n, m, color }: { n: number; m: number; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.width = SIZE
    canvas.height = SIZE
    const field = new Float32Array(SIZE * SIZE)
    for (let y = 0; y < SIZE; y++) {
      const ny = y / (SIZE - 1)
      for (let x = 0; x < SIZE; x++) {
        field[y * SIZE + x] = chladniValue(x / (SIZE - 1), ny, n, m)
      }
    }
    const image = ctx.createImageData(SIZE, SIZE)
    const rgb = hexToRgb(color) ?? { r: 232, g: 168, b: 96 }
    let timer = 0
    let running = true
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const draw = (now: number) => {
      if (!running) return
      const threshold = 0.06 + (reduced ? 0 : 0.012 * Math.sin(now / 650))
      const width = threshold * threshold
      for (let i = 0; i < field.length; i++) {
        const x = i % SIZE
        const y = (i / SIZE) | 0
        const dx = x - SIZE / 2
        const dy = y - SIZE / 2
        const radius = Math.hypot(dx, dy) / (SIZE / 2)
        const offset = i * 4
        if (radius > 1) {
          image.data[offset + 3] = 0
          continue
        }
        const sand = Math.exp(-(field[i] * field[i]) / width)
        const rim = radius > 0.97 ? (1 - radius) / 0.03 : 1
        image.data[offset] = Math.round(10 + rgb.r * sand)
        image.data[offset + 1] = Math.round(11 + rgb.g * sand)
        image.data[offset + 2] = Math.round(14 + rgb.b * sand)
        image.data[offset + 3] = Math.round(255 * rim)
      }
      ctx.putImageData(image, 0, 0)
    }

    draw(0)
    if (!reduced) {
      const tick = () => {
        draw(performance.now())
        timer = window.setTimeout(tick, 80)
      }
      timer = window.setTimeout(tick, 80)
    }
    return () => {
      running = false
      window.clearTimeout(timer)
    }
  }, [color, m, n])

  return (
    <div className="plate-wrap">
      <canvas ref={ref} data-testid="chladni" aria-label={`Chladni plate for modes ${n} and ${m}`} />
    </div>
  )
}
