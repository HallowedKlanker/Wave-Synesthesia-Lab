import type { FigureId } from './soundFigures'

export type FormulaMode = 'waveform' | 'parametric' | 'iterative'
export type ModMode = 'off' | 'fm' | 'ring' | 'morph'

export type ModifierRack = {
  depth: number
  decay: number
  multiplier: number
  chaos: number
  modulator: FigureId | 'off'
  modMode: ModMode
  modDepth: number
  colorWash: boolean
}

export type SandboxEquation = {
  id: string
  name: string
  mode: FormulaMode
  formula: string
  formulaY: string
  vars: Record<string, number>
  rack: ModifierRack
  baseFigure: FigureId | null
}

export const DEFAULT_RACK: ModifierRack = {
  depth: 0,
  decay: 0.55,
  multiplier: 2,
  chaos: 2.8,
  modulator: 'off',
  modMode: 'off',
  modDepth: 0.35,
  colorWash: false,
}

export const LIBRARY_KEY = 'wsl-equation-library'

export function logisticStep(x: number, r: number): number {
  return r * x * (1 - x)
}

export function logisticOrbit(r: number, steps = 64, seed = 0.42): number[] {
  let x = seed
  const out: number[] = []
  for (let i = 0; i < steps; i++) {
    x = logisticStep(x, r)
    out.push(x)
  }
  return out
}

/** Rough period label from the logistic parameter, for the readout. */
export function bifurcationLabel(r: number): string {
  if (r < 3) return 'steady'
  if (r < 3.45) return 'period-2'
  if (r < 3.54) return 'period-4'
  return 'chaos'
}

export type FractalLayer = { scale: number; gain: number; freqMul: number }

export function fractalLayers(depth: number, decay: number, multiplier: number): FractalLayer[] {
  const layers = Math.max(0, Math.min(5, Math.floor(depth)))
  const fade = Math.min(0.85, Math.max(0.2, decay))
  const mul = multiplier > 0 ? multiplier : 2
  const out: FractalLayer[] = [{ scale: 1, gain: 1, freqMul: 1 }]
  for (let i = 1; i <= layers; i++) {
    out.push({ scale: 1 / mul ** i, gain: fade ** i, freqMul: mul ** i })
  }
  return out
}

export function defaultSandbox(): SandboxEquation {
  return {
    id: 'draft',
    name: 'New equation',
    mode: 'waveform',
    formula: 'sin(2*pi*f*t) + a*sin(k*2*pi*f*t)',
    formulaY: 'sin(b*t)',
    vars: { a: 0.4, k: 2, f: 220, b: 3, p: 0.4, r: 3.7 },
    rack: { ...DEFAULT_RACK },
    baseFigure: null,
  }
}

export function forkPreset(id: FigureId, title: string): SandboxEquation {
  const draft = defaultSandbox()
  draft.name = `${title} fork`
  draft.baseFigure = id
  if (id === 'lissajous' || id === 'euler' || id === 'hilbert') {
    draft.mode = 'parametric'
    draft.formula = 'sin(a*t + p)'
    draft.formulaY = 'sin(b*t)'
  } else if (id === 'lorenz' || id === 'mandelbrot' || id === 'turing') {
    draft.mode = 'iterative'
    draft.formula = 'r*x*(1-x)'
  }
  return draft
}

export function serializeEquation(equation: SandboxEquation): string {
  return JSON.stringify(equation)
}

export function parseEquation(raw: string): SandboxEquation | null {
  try {
    const value = JSON.parse(raw) as SandboxEquation
    if (!value || typeof value.formula !== 'string' || typeof value.name !== 'string') return null
    if (value.mode !== 'waveform' && value.mode !== 'parametric' && value.mode !== 'iterative') return null
    return {
      ...defaultSandbox(),
      ...value,
      vars: value.vars && typeof value.vars === 'object' ? value.vars : {},
      rack: { ...DEFAULT_RACK, ...(value.rack ?? {}) },
    }
  } catch {
    return null
  }
}

export function encodeShare(equation: SandboxEquation): string {
  const json = serializeEquation(equation)
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function decodeShare(token: string): SandboxEquation | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return parseEquation(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

export function shareHash(equation: SandboxEquation): string {
  return `#soundeq?s=${encodeShare(equation)}`
}

export function readShareFromHash(hash: string): SandboxEquation | null {
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : ''
  const token = new URLSearchParams(query).get('s')
  return token ? decodeShare(token) : null
}

export function loadLibrary(): SandboxEquation[] {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.map((item) => parseEquation(JSON.stringify(item))).filter((item): item is SandboxEquation => item !== null)
  } catch {
    return []
  }
}

export function saveLibrary(items: SandboxEquation[]): void {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(items))
}
