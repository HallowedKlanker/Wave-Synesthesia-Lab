export type FigureId =
  | 'pythagoras'
  | 'fibonacci'
  | 'euclid'
  | 'newton'
  | 'euler'
  | 'gauss'
  | 'fourier'
  | 'riemann'
  | 'sierpinski'
  | 'cantor'
  | 'pascal'
  | 'koch'
  | 'mandelbrot'
  | 'lorenz'
  | 'voronoi'
  | 'hilbert'
  | 'penrose'
  | 'lissajous'
  | 'conway'
  | 'turing'
  | 'binary'
  | 'fir'
  | 'tree3d'
  | 'brownian'

export type ParamDef = {
  key: string
  label: string
  min: number
  max: number
  step: number
  value: number
}

export type FigureDef = {
  id: FigureId
  title: string
  formula: string
  counter: string
  growth: boolean
  params: ParamDef[]
}

export const FIGURES: FigureDef[] = [
  { id: 'pythagoras', title: 'Pythagoras', formula: 'a² + b² = c²', counter: 'squares', growth: false, params: [{ key: 'alpha', label: 'Angle α', min: 20, max: 70, step: 1, value: 45 }] },
  { id: 'fibonacci', title: 'Fibonacci', formula: 'θₙ = n · 137.508°', counter: 'seeds', growth: false, params: [{ key: 'count', label: 'Seeds N', min: 40, max: 700, step: 10, value: 280 }] },
  { id: 'euclid', title: 'Euclid', formula: 'r = A / s', counter: 'rings', growth: false, params: [{ key: 'pulse', label: 'Pulse', min: 0.4, max: 2.2, step: 0.05, value: 1 }] },
  { id: 'newton', title: 'Newton', formula: 'n₁ sin θ₁ = n₂ sin θ₂', counter: 'bands', growth: false, params: [{ key: 'spread', label: 'Spread', min: 0.4, max: 1.4, step: 0.05, value: 1 }] },
  { id: 'euler', title: 'Euler', formula: 'e^(iθ) = cos θ + i sin θ', counter: 'θ rad', growth: false, params: [{ key: 'speed', label: 'Speed', min: 0.2, max: 2.4, step: 0.05, value: 0.8 }] },
  { id: 'gauss', title: 'Gauss', formula: 'f(x) = e^(−x² / 2σ²)', counter: 'σ', growth: false, params: [{ key: 'sigma', label: 'σ', min: 0.25, max: 1.8, step: 0.05, value: 0.7 }] },
  { id: 'fourier', title: 'Fourier', formula: 'f(t) = Σ cₖ e^(ikt)', counter: 'harmonics', growth: false, params: [{ key: 'harmonics', label: 'Harmonics', min: 1, max: 5, step: 1, value: 4 }] },
  { id: 'riemann', title: 'Riemann', formula: 'ζ(1/2 + iyₖ) = 0', counter: 'zeros', growth: false, params: [{ key: 'flow', label: 'Flow', min: 0.2, max: 2, step: 0.05, value: 1 }] },
  { id: 'sierpinski', title: 'Sierpiński', formula: 'D = log 3 / log 2 ≈ 1.585', counter: 'triangles', growth: false, params: [{ key: 'depth', label: 'Depth', min: 1, max: 6, step: 1, value: 5 }] },
  { id: 'cantor', title: 'Cantor', formula: 'D = log 2 / log 3 ≈ 0.631', counter: 'bars', growth: false, params: [{ key: 'shift', label: 'Shift', min: 0, max: 1, step: 0.02, value: 0.2 }] },
  { id: 'pascal', title: 'Pascal', formula: 'C(n, k) mod 2 and mod 3', counter: 'cells', growth: false, params: [{ key: 'mod', label: 'Modulus', min: 2, max: 3, step: 1, value: 2 }] },
  { id: 'koch', title: 'Koch', formula: 'D = log 4 / log 3 ≈ 1.262', counter: 'segments', growth: false, params: [{ key: 'depth', label: 'Depth', min: 1, max: 4, step: 1, value: 3 }] },
  { id: 'mandelbrot', title: 'Mandelbrot', formula: 'zₙ₊₁ = zₙ² + c', counter: 'slice', growth: false, params: [{ key: 'zoom', label: 'Zoom', min: 0.6, max: 2.4, step: 0.05, value: 1 }] },
  { id: 'lorenz', title: 'Lorenz', formula: 'σ = 10, ρ = 28, β = 8/3', counter: 'steps', growth: false, params: [{ key: 'speed', label: 'Speed', min: 0.3, max: 2, step: 0.05, value: 1 }] },
  { id: 'voronoi', title: 'Voronoi', formula: 'Vᵢ = {x : d(x, pᵢ) ≤ d(x, pⱼ)}', counter: 'cells', growth: false, params: [{ key: 'sites', label: 'Sites', min: 4, max: 14, step: 1, value: 8 }] },
  { id: 'hilbert', title: 'Hilbert', formula: 'Hₙ : [0, 1] → [0, 1]²', counter: 'order', growth: false, params: [{ key: 'order', label: 'Order', min: 2, max: 6, step: 1, value: 4 }] },
  { id: 'penrose', title: 'Penrose', formula: 'φ = (1 + √5) / 2 ≈ 1.618', counter: 'tiles', growth: false, params: [{ key: 'pulse', label: 'Pulse', min: 0.2, max: 1.6, step: 0.05, value: 0.7 }] },
  { id: 'lissajous', title: 'Lissajous', formula: 'x = sin(at + δ), y = sin(bt)', counter: 'a:b', growth: false, params: [
    { key: 'a', label: 'a', min: 1, max: 7, step: 1, value: 3 },
    { key: 'b', label: 'b', min: 1, max: 7, step: 1, value: 2 },
    { key: 'delta', label: 'Phase δ', min: 0, max: 3.14, step: 0.05, value: 0.6 },
  ] },
  { id: 'conway', title: 'Conway', formula: 'B3/S23 lattice', counter: 'steps', growth: false, params: [{ key: 'pace', label: 'Pace', min: 0.2, max: 1.4, step: 0.05, value: 0.45 }] },
  { id: 'turing', title: 'Turing', formula: '∂u/∂t = D∇²u + f(u, v)', counter: 'steps', growth: false, params: [{ key: 'feed', label: 'Feed', min: 0.02, max: 0.06, step: 0.001, value: 0.037 }] },
  { id: 'binary', title: 'Binary tree', formula: 'branch, branch, to 90°', counter: 'branches', growth: true, params: [{ key: 'angle', label: 'Angle', min: 12, max: 90, step: 1, value: 28 }, { key: 'depth', label: 'Depth', min: 3, max: 8, step: 1, value: 6 }] },
  { id: 'fir', title: 'Fir tree', formula: 'trunk, then paired needles', counter: 'sticks', growth: true, params: [{ key: 'depth', label: 'Depth', min: 3, max: 7, step: 1, value: 5 }] },
  { id: 'tree3d', title: '3D tree', formula: 'branch in perspective', counter: 'branches', growth: true, params: [{ key: 'turn', label: 'Turn', min: 0, max: 6.28, step: 0.05, value: 0.7 }, { key: 'depth', label: 'Depth', min: 3, max: 7, step: 1, value: 5 }] },
  { id: 'brownian', title: 'Brownian tree', formula: 'walk until the cluster sticks', counter: 'particles', growth: true, params: [{ key: 'target', label: 'Particles', min: 40, max: 420, step: 10, value: 180 }] },
]

export const GOLDEN_ANGLE = 137.507764

/** First ten imaginary parts of zeta zeros on the critical line. */
export const ZETA_ZEROS = [14.134725, 21.02204, 25.010858, 30.424876, 32.935062, 37.586178, 40.918719, 43.327073, 48.005151, 49.773832]

export function figureById(id: FigureId): FigureDef {
  const found = FIGURES.find((figure) => figure.id === id)
  if (!found) throw new Error(`Unknown figure ${id}`)
  return found
}

export function defaultParams(figure: FigureDef): Record<string, number> {
  return Object.fromEntries(figure.params.map((param) => [param.key, param.value]))
}

export function pythagorasSquareCount(depth: number): number {
  const levels = Math.max(0, Math.floor(depth))
  return 2 ** (levels + 1) - 1
}

export function sierpinskiTriangleCount(depth: number): number {
  return 3 ** Math.max(0, Math.floor(depth))
}

export function cantorBarCount(levels: number): number {
  let bars = 0
  for (let level = 0; level <= levels; level++) bars += 2 ** level
  return bars
}

export function kochSegmentCount(depth: number): number {
  return 3 * 4 ** Math.max(0, Math.floor(depth))
}

export function binaryBranchCount(depth: number): number {
  return 2 ** (Math.max(0, Math.floor(depth)) + 1) - 1
}

export function pascalValue(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let value = 1
  for (let i = 1; i <= k; i++) value = (value * (n - k + i)) / i
  return Math.round(value)
}

export function hilbertPoint(order: number, index: number): { x: number; y: number } {
  const n = 2 ** order
  let x = 0
  let y = 0
  let t = index
  for (let s = 1; s < n; s *= 2) {
    const rx = 1 & Math.floor(t / 2)
    const ry = 1 & (t ^ rx)
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x
        y = s - 1 - y
      }
      const swap = x
      x = y
      y = swap
    }
    x += s * rx
    y += s * ry
    t = Math.floor(t / 4)
  }
  return { x, y }
}

export function hilbertPoints(order: number): { x: number; y: number }[] {
  const count = 4 ** order
  const points = []
  for (let i = 0; i < count; i++) points.push(hilbertPoint(order, i))
  return points
}

export type Lorenz = { x: number; y: number; z: number }

export function lorenzStep(state: Lorenz, dt: number): Lorenz {
  const sigma = 10
  const rho = 28
  const beta = 8 / 3
  const deriv = (p: Lorenz): Lorenz => ({
    x: sigma * (p.y - p.x),
    y: p.x * (rho - p.z) - p.y,
    z: p.x * p.y - beta * p.z,
  })
  const a = deriv(state)
  const b = deriv({ x: state.x + a.x * dt * 0.5, y: state.y + a.y * dt * 0.5, z: state.z + a.z * dt * 0.5 })
  const c = deriv({ x: state.x + b.x * dt * 0.5, y: state.y + b.y * dt * 0.5, z: state.z + b.z * dt * 0.5 })
  const d = deriv({ x: state.x + c.x * dt, y: state.y + c.y * dt, z: state.z + c.z * dt })
  return {
    x: state.x + (dt / 6) * (a.x + 2 * b.x + 2 * c.x + d.x),
    y: state.y + (dt / 6) * (a.y + 2 * b.y + 2 * c.y + d.y),
    z: state.z + (dt / 6) * (a.z + 2 * b.z + 2 * c.z + d.z),
  }
}

/** Fold any positive frequency into a comfortable listening range by octaves. */
export function foldAudible(hz: number, low = 90, high = 720): number {
  let value = Math.abs(hz)
  if (!(value > 0) || !Number.isFinite(value)) return low
  while (value > high) value /= 2
  while (value < low) value *= 2
  return value
}

/** Headroom so a stack of figures stays under the limiter instead of clipping. */
export function ensembleGain(active: number): number {
  const n = Math.max(1, Math.floor(active))
  return 0.72 / Math.sqrt(n)
}

export function zetaChord(): number[] {
  return ZETA_ZEROS.map((zero) => foldAudible(zero * 8, 110, 660))
}
