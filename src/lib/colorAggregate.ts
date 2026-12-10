import type { RGB } from './color'
import { wavelengthToRgb } from './color'
import { soundToLight } from './spectrum'

export type ColorMode = 'note' | 'bar-average' | 'bar-blend' | 'section'

export type TimedNote = {
  frequency: number
  start: number
  duration: number
  /** Loudness from 0 to 1. */
  velocity: number
  measure: number
  section: string
}

export type ColorSpan = {
  start: number
  end: number
  color: RGB
  label: string
  mode: ColorMode
}

export function pitchColor(frequency: number): RGB {
  if (!(frequency > 0) || !Number.isFinite(frequency)) return { r: 36, g: 36, b: 40 }
  return wavelengthToRgb(soundToLight(frequency).wavelengthNm)
}

function srgbToLinear(channel: number): number {
  const s = channel / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(channel: number): number {
  const s = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055
  return Math.round(Math.min(255, Math.max(0, s * 255)))
}

/** Linear-light mix. Weights are duration, loudness, or any other positive amount. */
export function blendWeighted(entries: { color: RGB; weight: number }[]): RGB {
  let r = 0
  let g = 0
  let b = 0
  let total = 0
  for (const entry of entries) {
    const weight = entry.weight > 0 ? entry.weight : 0
    if (weight === 0) continue
    r += srgbToLinear(entry.color.r) * weight
    g += srgbToLinear(entry.color.g) * weight
    b += srgbToLinear(entry.color.b) * weight
    total += weight
  }
  if (total === 0) return { r: 0, g: 0, b: 0 }
  return {
    r: linearToSrgb(r / total),
    g: linearToSrgb(g / total),
    b: linearToSrgb(b / total),
  }
}

/** Each color casts one equal vote, ignoring how long the note was held. */
export function averageColors(colors: RGB[]): RGB {
  return blendWeighted(colors.map((color) => ({ color, weight: 1 })))
}

function usable(notes: TimedNote[]): TimedNote[] {
  return notes.filter((note) => note.frequency > 0 && note.duration > 0 && Number.isFinite(note.start))
}

/**
 * Collapse a performance into the color spans for one mode.
 * Note mode keeps every onset. Bar average gives each note in the measure an equal vote.
 * Bar blend and section blend weight by duration times loudness.
 */
export function colorTimeline(notes: TimedNote[], mode: ColorMode): ColorSpan[] {
  const list = usable(notes)
  if (list.length === 0) return []
  if (mode === 'note') {
    const ordered = [...list].sort((a, b) => a.start - b.start || a.frequency - b.frequency)
    const groups: TimedNote[][] = []
    for (const note of ordered) {
      const current = groups[groups.length - 1]
      if (current && Math.abs(current[0].start - note.start) < 0.03) current.push(note)
      else groups.push([note])
    }
    return groups.map((group) => {
      const start = group[0].start
      const end = Math.max(...group.map((note) => note.start + note.duration))
      return {
        start,
        end,
        color: blendWeighted(group.map((note) => ({ color: pitchColor(note.frequency), weight: Math.max(0.05, note.velocity) }))),
        label: 'note',
        mode,
      }
    })
  }

  const groups = new Map<string, TimedNote[]>()
  for (const note of list) {
    const key = mode === 'section' ? note.section || 'Piece' : String(note.measure)
    const found = groups.get(key)
    if (found) found.push(note)
    else groups.set(key, [note])
  }
  const spans: ColorSpan[] = []
  for (const [key, group] of groups) {
    const start = Math.min(...group.map((note) => note.start))
    const end = Math.max(...group.map((note) => note.start + note.duration))
    const color =
      mode === 'bar-average'
        ? averageColors(group.map((note) => pitchColor(note.frequency)))
        : blendWeighted(
            group.map((note) => ({
              color: pitchColor(note.frequency),
              weight: note.duration * Math.max(0.05, note.velocity),
            })),
          )
    spans.push({
      start,
      end,
      color,
      label: mode === 'section' ? key : `Bar ${key}`,
      mode,
    })
  }
  spans.sort((a, b) => a.start - b.start)
  return spans
}

/** Duration-and-loudness weighted color of a whole piece. */
export function pieceColor(notes: TimedNote[]): RGB {
  return blendWeighted(
    usable(notes).map((note) => ({
      color: pitchColor(note.frequency),
      weight: note.duration * Math.max(0.05, note.velocity),
    })),
  )
}

/** A few representative hues, heaviest (by duration and loudness) first. */
export function paletteFromNotes(notes: TimedNote[], count = 5): RGB[] {
  const bins = new Map<number, { weight: number; color: RGB }>()
  for (const note of usable(notes)) {
    const nm = soundToLight(note.frequency).wavelengthNm
    const bin = Math.round(nm / 12) * 12
    const weight = note.duration * Math.max(0.05, note.velocity)
    const prev = bins.get(bin)
    if (prev) prev.weight += weight
    else bins.set(bin, { weight, color: pitchColor(note.frequency) })
  }
  return [...bins.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, count)
    .map((bin) => bin.color)
}

export function colorDistance(a: RGB, b: RGB): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2)
}
