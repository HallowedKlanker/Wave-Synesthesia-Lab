import {
  GOLDEN_ANGLE,
  ZETA_ZEROS,
  binaryBranchCount,
  cantorBarCount,
  hilbertPoints,
  kochSegmentCount,
  lorenzStep,
  pascalValue,
  pythagorasSquareCount,
  sierpinskiTriangleCount,
  type FigureId,
} from './soundFigures'

export type Sim = {
  t: number
  counter: number
  pulse: number | null
  grown: number
  growMax: number
  lorenz: { x: number; y: number; z: number }
  trail: { x: number; y: number }[]
  steps: number
  life: Uint8Array
  lifeNext: Uint8Array
  lifeW: number
  lifeH: number
  lifeClock: number
  u: Float32Array
  v: Float32Array
  gw: number
  gh: number
  brown: { x: number; y: number }[]
  occupied: Set<number>
  walker: { x: number; y: number }
}

const LIFE_W = 28
const LIFE_H = 20
const GW = 42
const GH = 28

export function createSim(id: FigureId, params: Record<string, number>): Sim {
  const life = new Uint8Array(LIFE_W * LIFE_H)
  seedLife(life)
  const u = new Float32Array(GW * GH)
  const v = new Float32Array(GW * GH)
  u.fill(1)
  for (let y = 10; y < 18; y++) {
    for (let x = 16; x < 26; x++) {
      u[y * GW + x] = 0.25
      v[y * GW + x] = 0.5
    }
  }
  const growMax = growthMax(id, params)
  return {
    t: 0,
    counter: 0,
    pulse: null,
    grown: id === 'brownian' || id === 'binary' || id === 'fir' || id === 'tree3d' ? 1 : growMax,
    growMax,
    lorenz: { x: 0.1, y: 0, z: 0 },
    trail: [],
    steps: 0,
    life,
    lifeNext: new Uint8Array(LIFE_W * LIFE_H),
    lifeW: LIFE_W,
    lifeH: LIFE_H,
    lifeClock: 0,
    u,
    v,
    gw: GW,
    gh: GH,
    brown: [{ x: 48, y: 48 }],
    occupied: new Set([48 * 97 + 48]),
    walker: { x: 10, y: 10 },
  }
}

function growthMax(id: FigureId, params: Record<string, number>): number {
  if (id === 'binary') return binaryBranchCount(params.depth ?? 6)
  if (id === 'fir') return firStickCount(params.depth ?? 5)
  if (id === 'tree3d') return binaryBranchCount(params.depth ?? 5)
  if (id === 'brownian') return Math.round(params.target ?? 180)
  return 1
}

function firStickCount(depth: number): number {
  let sticks = 1
  for (let level = 1; level <= depth; level++) sticks += 2 * level
  return sticks
}

function seedLife(life: Uint8Array) {
  const spots = [
    [8, 6], [9, 6], [10, 6], [9, 5], [9, 7],
    [18, 12], [19, 12], [18, 13], [19, 13],
    [6, 14], [7, 14], [8, 14],
  ]
  for (const [x, y] of spots) life[y * LIFE_W + x] = 1
}

export function resetGrowth(sim: Sim, id: FigureId, params: Record<string, number>) {
  sim.growMax = growthMax(id, params)
  sim.grown = 1
  sim.pulse = 220
  if (id === 'brownian') {
    sim.brown = [{ x: 48, y: 48 }]
    sim.occupied = new Set([48 * 97 + 48])
    sim.walker = { x: 8, y: 8 }
  }
}

export function stepGrowth(sim: Sim, id: FigureId) {
  if (sim.grown >= sim.growMax) return
  sim.grown += 1
  sim.pulse = 180 + (sim.grown % 12) * 36
  if (id === 'brownian') attachBrownian(sim)
}

function attachBrownian(sim: Sim) {
  const size = 96
  for (let hop = 0; hop < 80; hop++) {
    const dir = Math.floor(Math.random() * 4)
    if (dir === 0) sim.walker.x = (sim.walker.x + 1) % size
    if (dir === 1) sim.walker.x = (sim.walker.x + size - 1) % size
    if (dir === 2) sim.walker.y = (sim.walker.y + 1) % size
    if (dir === 3) sim.walker.y = (sim.walker.y + size - 1) % size
    const near =
      sim.occupied.has(sim.walker.y * 97 + sim.walker.x + 1) ||
      sim.occupied.has(sim.walker.y * 97 + sim.walker.x - 1) ||
      sim.occupied.has((sim.walker.y + 1) * 97 + sim.walker.x) ||
      sim.occupied.has((sim.walker.y - 1) * 97 + sim.walker.x)
    if (near) {
      sim.occupied.add(sim.walker.y * 97 + sim.walker.x)
      sim.brown.push({ x: sim.walker.x, y: sim.walker.y })
      sim.walker = { x: Math.floor(Math.random() * size), y: Math.floor(Math.random() * size) }
      return
    }
  }
}

export function advance(sim: Sim, id: FigureId, params: Record<string, number>, dt: number, autoGrow: boolean) {
  sim.t += dt
  sim.pulse = null
  if (autoGrow && (id === 'binary' || id === 'fir' || id === 'tree3d' || id === 'brownian') && sim.grown < sim.growMax && Math.floor(sim.t * 8) !== Math.floor((sim.t - dt) * 8)) {
    stepGrowth(sim, id)
  }
  if (id === 'lorenz') {
    const steps = Math.max(1, Math.round(4 * (params.speed ?? 1)))
    for (let i = 0; i < steps; i++) sim.lorenz = lorenzStep(sim.lorenz, 0.012)
    sim.trail.push({ x: sim.lorenz.x, y: sim.lorenz.z })
    if (sim.trail.length > 420) sim.trail.shift()
    sim.steps += steps
    sim.counter = sim.steps
  }
  if (id === 'conway') {
    sim.lifeClock += dt
    if (sim.lifeClock >= (params.pace ?? 0.45)) {
      sim.lifeClock = 0
      sim.pulse = stepLife(sim)
      sim.steps += 1
    }
    sim.counter = sim.steps
  }
  if (id === 'turing') {
    stepGrayScott(sim, params.feed ?? 0.037)
    sim.steps += 1
    sim.counter = sim.steps
  }
}

function stepLife(sim: Sim): number | null {
  const { life, lifeNext, lifeW, lifeH } = sim
  let births = 0
  for (let y = 0; y < lifeH; y++) {
    for (let x = 0; x < lifeW; x++) {
      let n = 0
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue
          const xx = (x + ox + lifeW) % lifeW
          const yy = (y + oy + lifeH) % lifeH
          n += life[yy * lifeW + xx]
        }
      }
      const alive = life[y * lifeW + x] === 1
      const next = alive ? n === 2 || n === 3 : n === 3
      lifeNext[y * lifeW + x] = next ? 1 : 0
      if (!alive && next) births += 1
    }
  }
  life.set(lifeNext)
  return births > 0 ? 320 + births * 18 : null
}

function stepGrayScott(sim: Sim, feed: number) {
  const { u, v, gw, gh } = sim
  const kill = 0.06
  const nextU = new Float32Array(u.length)
  const nextV = new Float32Array(v.length)
  const lap = (grid: Float32Array, x: number, y: number) => {
    const i = y * gw + x
    const l = grid[y * gw + ((x + gw - 1) % gw)]
    const r = grid[y * gw + ((x + 1) % gw)]
    const up = grid[((y + gh - 1) % gh) * gw + x]
    const dn = grid[((y + 1) % gh) * gw + x]
    return l + r + up + dn - 4 * grid[i]
  }
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x
      const uvv = u[i] * v[i] * v[i]
      nextU[i] = u[i] + (0.16 * lap(u, x, y) - uvv + feed * (1 - u[i]))
      nextV[i] = v[i] + (0.08 * lap(v, x, y) + uvv - (feed + kill) * v[i])
    }
  }
  sim.u = nextU
  sim.v = nextV
}

export function drawFigure(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  id: FigureId,
  params: Record<string, number>,
  sim: Sim,
) {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#08090d'
  ctx.fillRect(0, 0, w, h)
  const t = sim.t
  if (id === 'pythagoras') drawPythagoras(ctx, w, h, params, sim, t)
  else if (id === 'fibonacci') drawFibonacci(ctx, w, h, params, sim)
  else if (id === 'euclid') drawEuclid(ctx, w, h, params, sim, t)
  else if (id === 'newton') drawNewton(ctx, w, h, params, t)
  else if (id === 'euler') drawEuler(ctx, w, h, params, sim, t)
  else if (id === 'gauss') drawGauss(ctx, w, h, params, t)
  else if (id === 'fourier') drawFourier(ctx, w, h, params, t)
  else if (id === 'riemann') drawRiemann(ctx, w, h, params, t)
  else if (id === 'sierpinski') drawSierpinski(ctx, w, h, params, t)
  else if (id === 'cantor') drawCantor(ctx, w, h, params, sim, t)
  else if (id === 'pascal') drawPascal(ctx, w, h, params, t)
  else if (id === 'koch') drawKoch(ctx, w, h, params, t)
  else if (id === 'mandelbrot') drawMandelbrot(ctx, w, h, params, t)
  else if (id === 'lorenz') drawLorenz(ctx, w, h, sim)
  else if (id === 'voronoi') drawVoronoi(ctx, w, h, params, t)
  else if (id === 'hilbert') drawHilbert(ctx, w, h, params, t)
  else if (id === 'penrose') drawPenrose(ctx, w, h, params, sim, t)
  else if (id === 'lissajous') drawLissajous(ctx, w, h, params, t)
  else if (id === 'conway') drawConway(ctx, w, h, sim)
  else if (id === 'turing') drawTuring(ctx, w, h, sim)
  else if (id === 'binary') drawBinary(ctx, w, h, params, sim)
  else if (id === 'fir') drawFir(ctx, w, h, params, sim)
  else if (id === 'tree3d') drawTree3d(ctx, w, h, params, sim, t)
  else if (id === 'brownian') drawBrownian(ctx, w, h, sim)
}

function hue(i: number, n: number): string {
  return `hsl(${Math.round((i / Math.max(1, n)) * 300)} 80% 62%)`
}

function drawPythagoras(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim, t: number) {
  const depth = 5
  const alpha = ((params.alpha ?? 45) * Math.PI) / 180
  const breath = 1 + Math.sin(t * 1.4) * 0.04
  let drawn = 0
  const square = (x: number, y: number, size: number, rot: number, level: number) => {
    if (level > depth || size < 1.2) return
    drawn += 1
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.fillStyle = hue(level, depth)
    ctx.globalAlpha = 0.88
    ctx.fillRect(-size / 2, -size, size, size)
    ctx.restore()
    const topX = x - Math.sin(rot) * size
    const topY = y - Math.cos(rot) * size
    const left = size * Math.cos(alpha)
    const right = size * Math.sin(alpha)
    square(topX - Math.cos(rot) * (size / 2 - left * Math.cos(alpha)), topY + Math.sin(rot) * (size / 2), left * breath, rot - alpha, level + 1)
    square(topX + Math.cos(rot) * (size / 2 - right * Math.sin(alpha)), topY + Math.sin(rot) * (size / 2), right * breath, rot + (Math.PI / 2 - alpha), level + 1)
  }
  square(w / 2, h * 0.92, Math.min(w, h) * 0.22 * breath, 0, 0)
  sim.counter = drawn || pythagorasSquareCount(depth)
}

function drawFibonacci(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim) {
  const n = Math.round(params.count ?? 280)
  const cx = w / 2
  const cy = h / 2
  const scale = Math.min(w, h) / (2.3 * Math.sqrt(n))
  for (let i = 0; i < n; i++) {
    const a = (i * GOLDEN_ANGLE * Math.PI) / 180
    const r = scale * Math.sqrt(i)
    ctx.fillStyle = hue(i, n)
    ctx.beginPath()
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(1.4, scale * 0.42), 0, Math.PI * 2)
    ctx.fill()
  }
  sim.counter = n
}

function drawEuclid(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim, t: number) {
  const cx = w / 2
  const cy = h / 2 + 6
  const pulse = 1 + Math.sin(t * (params.pulse ?? 1) * 3) * 0.06
  for (let i = 5; i >= 1; i--) {
    const r = (Math.min(w, h) * 0.42 * i) / 5 * pulse
    ctx.strokeStyle = hue(i, 6)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3 + t * 0.15
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      if (k === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2)
    ctx.stroke()
  }
  sim.counter = 5
}

function drawNewton(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const spread = params.spread ?? 1
  ctx.fillStyle = 'rgba(244,240,232,0.85)'
  ctx.fillRect(8, h * 0.46, w * 0.28, 3)
  ctx.beginPath()
  ctx.moveTo(w * 0.38, h * 0.22)
  ctx.lineTo(w * 0.52, h * 0.78)
  ctx.lineTo(w * 0.28, h * 0.78)
  ctx.closePath()
  ctx.strokeStyle = 'rgba(244,240,232,0.7)'
  ctx.stroke()
  const colors = ['#7a3cff', '#2f6bff', '#19c2c8', '#3dcc62', '#f0d24a', '#ff5a32']
  colors.forEach((color, i) => {
    const y = h * 0.28 + i * h * 0.08 * spread + Math.sin(t * 2 + i) * 2
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(w * 0.46, h * 0.5)
    ctx.lineTo(w * 0.92, y)
    ctx.stroke()
  })
}

function drawEuler(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim, t: number) {
  const theta = t * (params.speed ?? 0.8)
  sim.counter = Number(theta.toFixed(2))
  ctx.strokeStyle = '#7ad7ff'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (let i = 0; i < 180; i++) {
    const a = theta + i * 0.08
    const x = w * 0.5 + Math.cos(a) * w * 0.28
    const y = h * 0.55 + Math.sin(a) * h * 0.16 - i * 0.35
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  const hx = w * 0.5 + Math.cos(theta) * w * 0.28
  const hy = h * 0.55 + Math.sin(theta) * h * 0.16
  ctx.fillStyle = '#ffe08a'
  ctx.beginPath()
  ctx.arc(hx, hy, 4, 0, Math.PI * 2)
  ctx.fill()
}

function drawGauss(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const sigma = params.sigma ?? 0.7
  for (let layer = 0; layer < 5; layer++) {
    ctx.strokeStyle = hue(layer, 5)
    ctx.beginPath()
    for (let x = 0; x < w; x++) {
      const nx = (x / w - 0.5) * 6
      const y = h * 0.72 - Math.exp(-(nx * nx) / (2 * sigma * sigma)) * h * 0.42 - layer * 6 + Math.sin(t * 2 + layer) * 3
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

function drawFourier(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const harmonics = Math.round(params.harmonics ?? 4)
  const odds = [1, 3, 5, 7, 9].slice(0, harmonics)
  let x = w * 0.32
  let y = h * 0.5
  ctx.strokeStyle = 'rgba(244,240,232,0.35)'
  odds.forEach((k, i) => {
    const r = (h * 0.28) / k
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    const nx = x + Math.cos(t * k) * r
    const ny = y + Math.sin(t * k) * r
    ctx.strokeStyle = hue(i, odds.length)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(nx, ny)
    ctx.stroke()
    x = nx
    y = ny
    ctx.strokeStyle = 'rgba(244,240,232,0.35)'
  })
  ctx.fillStyle = '#ffe08a'
  ctx.beginPath()
  ctx.arc(x, y, 3, 0, Math.PI * 2)
  ctx.fill()
}

function drawRiemann(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const flow = params.flow ?? 1
  for (let y = 0; y < h; y += 4) {
    ctx.strokeStyle = `hsla(${(y + t * 40 * flow) % 360} 70% 60% / 0.55)`
    ctx.beginPath()
    for (let x = 0; x < w; x += 3) {
      const yy = y + Math.sin(x * 0.04 + t * flow + y * 0.02) * 6
      if (x === 0) ctx.moveTo(x, yy)
      else ctx.lineTo(x, yy)
    }
    ctx.stroke()
  }
  ZETA_ZEROS.forEach((zero, i) => {
    const x = ((zero * 7 + t * 12 * flow) % (w + 20)) - 10
    const y = h * (0.18 + (i % 5) * 0.16)
    ctx.fillStyle = '#fff4c8'
    ctx.beginPath()
    ctx.arc(x, y, 3.2, 0, Math.PI * 2)
    ctx.fill()
  })
}

function sierpinski(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, depth: number, t: number) {
  if (depth === 0) {
    ctx.fillStyle = `hsla(${(t * 40 + x) % 360} 80% 64% / 0.9)`
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + size, y)
    ctx.lineTo(x + size / 2, y - size * 0.86)
    ctx.closePath()
    ctx.fill()
    return
  }
  const half = size / 2
  sierpinski(ctx, x, y, half, depth - 1, t)
  sierpinski(ctx, x + half, y, half, depth - 1, t)
  sierpinski(ctx, x + half / 2, y - half * 0.86, half, depth - 1, t)
}

function drawSierpinski(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const depth = Math.round(params.depth ?? 5)
  const size = Math.min(w * 0.86, h * 0.9)
  sierpinski(ctx, (w - size) / 2, h * 0.9, size, depth, t)
}

function drawCantor(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim, t: number) {
  const levels = 7
  const shift = (params.shift ?? 0.2) + Math.sin(t) * 0.04
  const bar = (x: number, width: number, level: number) => {
    if (level > levels || width < 1) return
    const y = 10 + level * ((h - 16) / (levels + 1))
    ctx.fillStyle = hue(level, levels)
    ctx.fillRect(x + shift * 8, y, width, 6)
    bar(x, width / 3, level + 1)
    bar(x + (2 * width) / 3, width / 3, level + 1)
  }
  bar(8, w - 16, 0)
  sim.counter = cantorBarCount(levels)
}

function drawPascal(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const mod = Math.round(params.mod ?? 2)
  const rows = 12
  const phase = Math.floor(t) % mod
  for (let n = 0; n < rows; n++) {
    for (let k = 0; k <= n; k++) {
      const value = pascalValue(n, k) % mod
      const x = w / 2 + (k - n / 2) * (w / 14)
      const y = 12 + n * ((h - 20) / rows)
      ctx.fillStyle = value === ((phase + n) % mod) ? hue(value + 1, mod + 1) : 'rgba(244,240,232,0.12)'
      ctx.fillRect(x, y, w / 16, h / 16)
    }
  }
}

function kochLine(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, depth: number) {
  if (depth === 0) {
    ctx.lineTo(x2, y2)
    return
  }
  const dx = (x2 - x1) / 3
  const dy = (y2 - y1) / 3
  const ax = x1 + dx
  const ay = y1 + dy
  const bx = x1 + 2 * dx
  const by = y1 + 2 * dy
  const px = ax + dx * 0.5 - dy * Math.sqrt(3) * 0.5
  const py = ay + dy * 0.5 + dx * Math.sqrt(3) * 0.5
  kochLine(ctx, x1, y1, ax, ay, depth - 1)
  kochLine(ctx, ax, ay, px, py, depth - 1)
  kochLine(ctx, px, py, bx, by, depth - 1)
  kochLine(ctx, bx, by, x2, y2, depth - 1)
}

function drawKoch(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const depth = Math.round(params.depth ?? 3)
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate(t * 0.15)
  ctx.strokeStyle = '#9be7ff'
  ctx.lineWidth = 1.2
  const r = Math.min(w, h) * 0.32
  for (let plate = 0; plate < 3; plate++) {
    ctx.save()
    ctx.rotate((plate * Math.PI) / 9)
    ctx.scale(1 - plate * 0.18, 1 - plate * 0.18)
    ctx.beginPath()
    const pts = [0, 1, 2].map((i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3
      return { x: Math.cos(a) * r, y: Math.sin(a) * r }
    })
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 0; i < 3; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % 3]
      kochLine(ctx, a.x, a.y, b.x, b.y, depth)
    }
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

function drawMandelbrot(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const zoom = params.zoom ?? 1
  const cols = 72
  const rows = 42
  const cw = w / cols
  const ch = h / rows
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cr = ((x / cols) * 3.2 - 2.2) / zoom
      const ci = ((y / rows) * 2.4 - 1.2) / zoom + Math.sin(t * 0.4) * 0.02
      let zr = 0
      let zi = 0
      let i = 0
      while (zr * zr + zi * zi <= 4 && i < 28) {
        const next = zr * zr - zi * zi + cr
        zi = 2 * zr * zi + ci
        zr = next
        i += 1
      }
      ctx.fillStyle = i === 28 ? '#120c18' : `hsl(${(i * 14 + t * 20) % 360} 75% ${30 + i}%)`
      ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5)
    }
  }
}

function drawLorenz(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim) {
  ctx.strokeStyle = '#ffb15a'
  ctx.beginPath()
  sim.trail.forEach((point, i) => {
    const x = w / 2 + point.x * w * 0.018
    const y = h * 0.72 - point.y * h * 0.012
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.stroke()
}

function drawVoronoi(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const sites = Math.round(params.sites ?? 8)
  const pts = Array.from({ length: sites }, (_, i) => ({
    x: w * (0.5 + 0.38 * Math.sin(t * 0.4 + i * 1.7)),
    y: h * (0.5 + 0.36 * Math.cos(t * 0.33 + i * 1.3)),
  }))
  const step = 6
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      let best = 0
      let bestD = Infinity
      pts.forEach((p, i) => {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2
        if (d < bestD) {
          bestD = d
          best = i
        }
      })
      ctx.fillStyle = hue(best, sites)
      ctx.globalAlpha = 0.8
      ctx.fillRect(x, y, step, step)
    }
  }
  ctx.globalAlpha = 1
}

function drawHilbert(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const order = Math.round(params.order ?? 4)
  const pts = hilbertPoints(order)
  const n = 2 ** order
  const scale = Math.min(w, h) * 0.82 / n
  const ox = (w - scale * n) / 2
  const oy = (h - scale * n) / 2
  ctx.lineWidth = 1.4
  ctx.beginPath()
  pts.forEach((p, i) => {
    const x = ox + p.x * scale
    const y = oy + p.y * scale
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.strokeStyle = 'rgba(244,240,232,0.35)'
  ctx.stroke()
  const head = Math.floor((t * 40) % pts.length)
  const p = pts[head]
  ctx.fillStyle = hue(head, pts.length)
  ctx.beginPath()
  ctx.arc(ox + p.x * scale, oy + p.y * scale, 4, 0, Math.PI * 2)
  ctx.fill()
}

function drawPenrose(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim, t: number) {
  const tiles = penroseTiles()
  sim.counter = tiles.length
  const pulse = 0.75 + Math.sin(t * (params.pulse ?? 0.7) * 2) * 0.2
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.scale(Math.min(w, h) * 0.045 * pulse, Math.min(w, h) * 0.045 * pulse)
  tiles.forEach((tile, i) => {
    ctx.beginPath()
    tile.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
    ctx.closePath()
    ctx.fillStyle = i % 2 ? 'rgba(255, 196, 120, 0.8)' : 'rgba(120, 196, 255, 0.8)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(8,9,13,0.55)'
    ctx.stroke()
  })
  ctx.restore()
}

let penroseCache: { x: number; y: number }[][] | null = null

function penroseTiles(): { x: number; y: number }[][] {
  if (penroseCache) return penroseCache
  const tiles: { x: number; y: number }[][] = []
  const dirs = Array.from({ length: 5 }, (_, k) => ({ x: Math.cos((2 * Math.PI * k) / 5), y: Math.sin((2 * Math.PI * k) / 5) }))
  const gamma = [0.2, -0.1, 0.35, -0.25, -0.2]
  for (let r = 0; r < 5; r++) {
    for (let s = r + 1; s < 5; s++) {
      for (let kr = -4; kr <= 4; kr++) {
        for (let ks = -4; ks <= 4; ks++) {
          const a = kr + gamma[r]
          const b = ks + gamma[s]
          const det = dirs[r].x * dirs[s].y - dirs[r].y * dirs[s].x
          if (Math.abs(det) < 1e-6) continue
          const x = (a * dirs[s].y - b * dirs[r].y) / det
          const y = (dirs[r].x * b - dirs[s].x * a) / det
          if (x * x + y * y > 36) continue
          const p0 = { x, y }
          const p1 = { x: x + dirs[r].x, y: y + dirs[r].y }
          const p2 = { x: x + dirs[r].x + dirs[s].x, y: y + dirs[r].y + dirs[s].y }
          const p3 = { x: x + dirs[s].x, y: y + dirs[s].y }
          tiles.push([p0, p1, p2, p3])
        }
      }
    }
  }
  penroseCache = tiles
  return tiles
}

function drawLissajous(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, t: number) {
  const a = params.a ?? 3
  const b = params.b ?? 2
  const delta = params.delta ?? 0.6
  ctx.strokeStyle = '#ffd27a'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (let i = 0; i <= 240; i++) {
    const u = (i / 240) * Math.PI * 2 + t
    const x = w / 2 + Math.sin(a * u + delta) * w * 0.36
    const y = h / 2 + Math.sin(b * u) * h * 0.34
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function drawConway(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim) {
  const cw = w / sim.lifeW
  const ch = h / sim.lifeH
  for (let y = 0; y < sim.lifeH; y++) {
    for (let x = 0; x < sim.lifeW; x++) {
      if (!sim.life[y * sim.lifeW + x]) continue
      ctx.fillStyle = hue(x + y, 20)
      ctx.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2)
    }
  }
}

function drawTuring(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim) {
  const cw = w / sim.gw
  const ch = h / sim.gh
  for (let y = 0; y < sim.gh; y++) {
    for (let x = 0; x < sim.gw; x++) {
      const v = sim.v[y * sim.gw + x]
      ctx.fillStyle = `hsl(${200 + v * 140} 70% ${12 + v * 50}%)`
      ctx.fillRect(x * cw, y * ch, cw + 0.4, ch + 0.4)
    }
  }
}

function drawBinary(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim) {
  const depth = Math.round(params.depth ?? 6)
  const angle = ((params.angle ?? 28) * Math.PI) / 180
  let drawn = 0
  const branch = (x: number, y: number, len: number, rot: number, level: number) => {
    if (level > depth || drawn >= sim.grown) return
    drawn += 1
    const x2 = x + Math.sin(rot) * len
    const y2 = y - Math.cos(rot) * len
    ctx.strokeStyle = hue(level, depth)
    ctx.lineWidth = Math.max(1, 4 - level * 0.4)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    branch(x2, y2, len * 0.72, rot - angle, level + 1)
    branch(x2, y2, len * 0.72, rot + angle, level + 1)
  }
  branch(w / 2, h * 0.94, h * 0.22, 0, 0)
  sim.counter = drawn
}

function drawFir(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim) {
  const depth = Math.round(params.depth ?? 5)
  let drawn = 0
  const stick = (x1: number, y1: number, x2: number, y2: number, level: number) => {
    if (drawn >= sim.grown) return
    drawn += 1
    ctx.strokeStyle = hue(level, depth)
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  stick(w / 2, h * 0.92, w / 2, h * 0.18, 0)
  for (let level = 1; level <= depth; level++) {
    const y = h * 0.86 - level * (h * 0.1)
    const reach = w * 0.08 * level
    stick(w / 2, y, w / 2 - reach, y + reach * 0.45, level)
    stick(w / 2, y, w / 2 + reach, y + reach * 0.45, level)
  }
  sim.counter = drawn
}

function drawTree3d(ctx: CanvasRenderingContext2D, w: number, h: number, params: Record<string, number>, sim: Sim, t: number) {
  const depth = Math.round(params.depth ?? 5)
  const turn = (params.turn ?? 0.7) + t * 0.15
  let drawn = 0
  const branch = (x: number, y: number, z: number, len: number, yaw: number, pitch: number, level: number) => {
    if (level > depth || drawn >= sim.grown) return
    drawn += 1
    const x2 = x + Math.sin(yaw) * Math.cos(pitch) * len
    const y2 = y - Math.sin(pitch) * len
    const z2 = z + Math.cos(yaw) * Math.cos(pitch) * len
    const persp = 180 / (180 + z2)
    ctx.strokeStyle = hue(level, depth)
    ctx.beginPath()
    ctx.moveTo(w / 2 + x * persp, h * 0.78 + y * persp)
    ctx.lineTo(w / 2 + x2 * persp, h * 0.78 + y2 * persp)
    ctx.stroke()
    branch(x2, y2, z2, len * 0.7, yaw + 0.7, pitch + 0.35, level + 1)
    branch(x2, y2, z2, len * 0.7, yaw - 0.7, pitch + 0.35, level + 1)
  }
  branch(0, 0, 0, 46, turn, 1.15, 0)
  sim.counter = drawn
}

function drawBrownian(ctx: CanvasRenderingContext2D, w: number, h: number, sim: Sim) {
  const scale = Math.min(w, h) / 100
  sim.brown.forEach((p, i) => {
    const tip = i > sim.brown.length - 4
    ctx.fillStyle = tip ? '#ffb15a' : '#7ad7ff'
    ctx.fillRect(w / 2 + (p.x - 48) * scale, h / 2 + (p.y - 48) * scale, Math.max(1.5, scale), Math.max(1.5, scale))
  })
  sim.counter = sim.brown.length
}

export function counterText(id: FigureId, sim: Sim, params: Record<string, number>): string {
  if (id === 'euler') return sim.counter.toFixed(2)
  if (id === 'gauss') return (params.sigma ?? 0.7).toFixed(2)
  if (id === 'fourier') return String(Math.round(params.harmonics ?? 4))
  if (id === 'riemann') return '10'
  if (id === 'newton') return '6'
  if (id === 'sierpinski') return String(sierpinskiTriangleCount(Math.round(params.depth ?? 5)))
  if (id === 'koch') return String(kochSegmentCount(Math.round(params.depth ?? 3)))
  if (id === 'hilbert') return String(Math.round(params.order ?? 4))
  if (id === 'lissajous') return `${Math.round(params.a ?? 3)}:${Math.round(params.b ?? 2)}`
  if (id === 'pascal') return '78'
  if (id === 'voronoi') return String(Math.round(params.sites ?? 8))
  if (id === 'mandelbrot') return (params.zoom ?? 1).toFixed(2)
  if (id === 'fibonacci') return String(Math.round(params.count ?? 280))
  return String(sim.counter)
}
