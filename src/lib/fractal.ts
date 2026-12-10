import { frequencyToMidi } from './notes'

export type Complex = { re: number; im: number }

export type EscapeResult = {
  inside: boolean
  /** Smooth iteration count. Equal to maxIter when the point is inside the set. */
  smooth: number
  iterations: number
}

/**
 * One Julia constant per pitch class, chosen near the Mandelbrot boundary
 * so each note grows a different connected-looking set.
 */
const JULIA_BY_PITCH_CLASS: Complex[] = [
  { re: -0.8, im: 0.156 },
  { re: -0.4, im: 0.6 },
  { re: 0.285, im: 0.01 },
  { re: -0.7269, im: 0.1889 },
  { re: -0.70176, im: -0.3842 },
  { re: -0.835, im: -0.2321 },
  { re: -0.123, im: 0.745 },
  { re: 0.355, im: 0.355 },
  { re: -0.75, im: 0.11 },
  { re: -0.391, im: -0.587 },
  { re: 0.285, im: 0.535 },
  { re: -0.52, im: 0.57 },
]

export function juliaCFromFrequency(frequency: number): Complex {
  const midi = frequencyToMidi(frequency)
  const pc = ((midi % 12) + 12) % 12
  const i0 = Math.floor(pc) % 12
  const i1 = (i0 + 1) % 12
  const t = pc - Math.floor(pc)
  const a = JULIA_BY_PITCH_CLASS[i0]
  const b = JULIA_BY_PITCH_CLASS[i1]
  return { re: a.re * (1 - t) + b.re * t, im: a.im * (1 - t) + b.im * t }
}

export function escapeTime(x: number, y: number, maxIter: number, julia: Complex | null = null): EscapeResult {
  let zr = julia ? x : 0
  let zi = julia ? y : 0
  const cr = julia ? julia.re : x
  const ci = julia ? julia.im : y
  let iter = 0
  let zr2 = zr * zr
  let zi2 = zi * zi
  while (zr2 + zi2 <= 4 && iter < maxIter) {
    zi = 2 * zr * zi + ci
    zr = zr2 - zi2 + cr
    zr2 = zr * zr
    zi2 = zi * zi
    iter += 1
  }
  if (iter >= maxIter) return { inside: true, smooth: maxIter, iterations: iter }
  const logZn = Math.log(zr2 + zi2) / 2
  const nu = Math.log(logZn / Math.LN2) / Math.LN2
  const smooth = Number.isFinite(nu) ? iter + 1 - nu : iter
  return { inside: false, smooth, iterations: iter }
}

export type FractalView = {
  width: number
  height: number
  rowStart: number
  rowEnd: number
  maxIter: number
  centerX: number
  centerY: number
  /** Width of the view in the complex plane. */
  scale: number
  julia: Complex | null
  palette: Uint8ClampedArray
  pixels: Uint8ClampedArray
  inside: { r: number; g: number; b: number }
}

/** Fill a horizontal band of an ImageData buffer. The hot loop does not allocate. */
export function renderFractalRows(view: FractalView): void {
  const { width, height, maxIter, centerX, centerY, scale, julia, palette, pixels, inside } = view
  const aspect = height / Math.max(1, width)
  const halfW = scale / 2
  const halfH = halfW * aspect
  const paletteSize = Math.floor(palette.length / 3)
  const yDen = Math.max(1, height - 1)
  const xDen = Math.max(1, width - 1)
  const rowEnd = Math.min(height, view.rowEnd)
  for (let y = view.rowStart; y < rowEnd; y++) {
    const cy = centerY - (y / yDen - 0.5) * 2 * halfH
    for (let x = 0; x < width; x++) {
      const cx = centerX + (x / xDen - 0.5) * 2 * halfW
      let zr = julia ? cx : 0
      let zi = julia ? cy : 0
      const cr = julia ? julia.re : cx
      const ci = julia ? julia.im : cy
      let iter = 0
      let zr2 = zr * zr
      let zi2 = zi * zi
      while (zr2 + zi2 <= 4 && iter < maxIter) {
        zi = 2 * zr * zi + ci
        zr = zr2 - zi2 + cr
        zr2 = zr * zr
        zi2 = zi * zi
        iter += 1
      }
      const offset = (y * width + x) * 4
      if (iter >= maxIter) {
        pixels[offset] = inside.r
        pixels[offset + 1] = inside.g
        pixels[offset + 2] = inside.b
        pixels[offset + 3] = 255
        continue
      }
      const logZn = Math.log(zr2 + zi2) / 2
      const nu = Math.log(logZn / Math.LN2) / Math.LN2
      const smooth = Number.isFinite(nu) ? iter + 1 - nu : iter
      const band = ((smooth % 42) / 42 + smooth / (maxIter * 2.2)) % 1
      const index = Math.min(paletteSize - 1, Math.max(0, Math.floor(band * (paletteSize - 1))))
      pixels[offset] = palette[index * 3]
      pixels[offset + 1] = palette[index * 3 + 1]
      pixels[offset + 2] = palette[index * 3 + 2]
      pixels[offset + 3] = 255
    }
  }
}

/** Escape values along the horizontal midline. Inside points are -1. */
export function escapeAlongRow(
  count: number,
  maxIter: number,
  centerX: number,
  centerY: number,
  scale: number,
  julia: Complex | null,
): number[] {
  const values: number[] = []
  const halfW = scale / 2
  for (let i = 0; i < count; i++) {
    const x = centerX + (i / Math.max(1, count - 1) - 0.5) * 2 * halfW
    const result = escapeTime(x, centerY, maxIter, julia)
    values.push(result.inside ? -1 : result.smooth)
  }
  return values
}
