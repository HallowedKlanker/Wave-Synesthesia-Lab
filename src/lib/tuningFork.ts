import { frequencyToNearestNote, prettifyNote } from './notes'

export const FORK_PRESETS = [432, 440, 256, 528, 128] as const
export const FORK_HZ_MIN = 20
export const FORK_HZ_MAX = 20000
export const FORK_STORE = 'wsl-tuning-fork'

export function clampForkHz(hz: number): number {
  if (!Number.isFinite(hz)) return 432
  return Math.min(FORK_HZ_MAX, Math.max(FORK_HZ_MIN, hz))
}

/** Parse a typed frequency. Empty or non-numeric text returns null. */
export function parseForkHz(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return null
  return clampForkHz(value)
}

export function hzFromLogSlider(position: number): number {
  const t = Math.min(1, Math.max(0, position))
  return clampForkHz(FORK_HZ_MIN * (FORK_HZ_MAX / FORK_HZ_MIN) ** t)
}

export function logSliderFromHz(hz: number): number {
  const clamped = clampForkHz(hz)
  return Math.log(clamped / FORK_HZ_MIN) / Math.log(FORK_HZ_MAX / FORK_HZ_MIN)
}

export function nudgeHz(hz: number, delta: number): number {
  return clampForkHz(Math.round((hz + delta) * 10) / 10)
}

export function hzFromCents(hz: number, cents: number): number {
  const limited = Math.min(100, Math.max(-100, cents))
  return clampForkHz(hz * 2 ** (limited / 1200))
}

export type ForkShare = { a: number; b: number; compare: boolean }

export function encodeForkShare(state: ForkShare): string {
  const params = new URLSearchParams()
  params.set('a', String(clampForkHz(state.a)))
  params.set('b', String(clampForkHz(state.b)))
  if (state.compare) params.set('cmp', '1')
  return `#fork?${params.toString()}`
}

export function readForkShare(hash: string): ForkShare | null {
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : ''
  if (!query) return null
  const params = new URLSearchParams(query)
  const a = parseForkHz(params.get('a') ?? '')
  if (a === null) return null
  const b = parseForkHz(params.get('b') ?? '') ?? 440
  return { a, b, compare: params.get('cmp') === '1' }
}

/** Time for a struck fork to fall to 1% of its starting amplitude. */
export function forkEnvelope(elapsed: number, sustain: number, velocity: number): number {
  if (!(elapsed >= 0) || !(sustain > 0)) return 0
  const level = Math.min(1, Math.max(0, velocity))
  return level * Math.exp(Math.log(0.01) * (elapsed / sustain))
}

export function beatFrequency(a: number, b: number): number {
  return Math.abs(a - b)
}

/** Cents from the nearest equal-tempered note in A4 = 440 tuning. Positive means sharp. */
export function centsFromA440(frequency: number): { note: string; cents: number; noteHz: number } {
  const nearest = frequencyToNearestNote(frequency)
  return { note: prettifyNote(nearest.sharpLabel), cents: nearest.cents, noteHz: nearest.frequency }
}

export function strikeVelocity(tapY: number, height: number, slider: number): number {
  const fromTap = height > 0 ? 1 - Math.min(1, Math.max(0, tapY / height)) : 0.7
  const mixed = 0.35 * Math.min(1, Math.max(0, slider)) + 0.65 * fromTap
  return Math.min(1, Math.max(0.08, mixed))
}
