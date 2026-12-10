export const GOLDEN = (1 + Math.sqrt(5)) / 2
export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

/** Ulam spiral coordinate for n starting at 1 in the center, first step to the right. */
export function ulamCoord(n: number): { x: number; y: number } {
  if (n <= 1) return { x: 0, y: 0 }
  let x = 0
  let y = 0
  let dx = 1
  let dy = 0
  let segment = 1
  let i = 1
  while (i < n) {
    for (let side = 0; side < 2 && i < n; side++) {
      for (let step = 0; step < segment && i < n; step++) {
        x += dx
        y += dy
        i += 1
      }
      const nextDx = -dy
      dy = dx
      dx = nextDx
    }
    segment += 1
  }
  return { x, y }
}

/** Sacks spiral: perfect squares land on the positive x-axis. */
export function sacksCoord(n: number): { x: number; y: number } {
  const radius = Math.sqrt(Math.max(0, n))
  const theta = 2 * Math.PI * radius
  return { x: radius * Math.cos(theta), y: radius * Math.sin(theta) }
}

export function isPrime(n: number): boolean {
  if (n < 2 || !Number.isInteger(n)) return false
  if (n % 2 === 0) return n === 2
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false
  }
  return true
}

export function fibonacciSequence(count: number): number[] {
  const out: number[] = []
  let a = 1
  let b = 1
  for (let i = 0; i < count; i++) {
    out.push(a)
    const next = a + b
    a = b
    b = next
  }
  return out
}

/** Successive Fibonacci ratios F(n+1)/F(n), which walk toward φ. */
export function fibonacciRatios(count: number): { left: number; right: number; ratio: number; centsFromPhi: number }[] {
  const seq = fibonacciSequence(count + 1)
  const rows = []
  for (let i = 1; i < seq.length; i++) {
    const ratio = seq[i] / seq[i - 1]
    rows.push({
      left: seq[i - 1],
      right: seq[i],
      ratio,
      centsFromPhi: 1200 * Math.log2(ratio / GOLDEN),
    })
  }
  return rows
}

export function phyllotaxis(index: number, scale = 1): { x: number; y: number } {
  const radius = scale * Math.sqrt(index)
  const theta = index * GOLDEN_ANGLE
  return { x: radius * Math.cos(theta), y: radius * Math.sin(theta) }
}

/** One chaos-game step: move `jump` of the way from here toward a vertex. 0.5 is the midpoint. */
export function chaosMove(x: number, y: number, vx: number, vy: number, jump: number): { x: number; y: number } {
  return { x: x + (vx - x) * jump, y: y + (vy - y) * jump }
}

export function circlePoint(index: number, count: number, radius: number): { x: number; y: number } {
  const theta = -Math.PI / 2 + (index / count) * Math.PI * 2
  return { x: radius * Math.cos(theta), y: radius * Math.sin(theta) }
}

/** Circle-of-fifths names, clockwise from C at the top. */
export const FIFTHS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const
