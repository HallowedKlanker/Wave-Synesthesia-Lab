import { describeInterval } from './consonance'
import type { TimedNote } from './colorAggregate'

/** Krumhansl–Kessler major and minor profiles, tonic at index 0. */
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export type ModeName = 'major' | 'minor' | 'unknown'
export type RegisterName = 'low' | 'middle' | 'high'

export type KeyGuess = {
  mode: ModeName
  tonic: number
  tonicName: string
  confidence: number
}

export type MoodReading = {
  word: string
  sentence: string
  valence: number
  energy: number
  mode: ModeName
  tonicName: string
  tempoBpm: number
  dissonance: number
  register: RegisterName
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function correlate(left: number[], right: number[]): number {
  const n = left.length
  let meanL = 0
  let meanR = 0
  for (let i = 0; i < n; i++) {
    meanL += left[i]
    meanR += right[i]
  }
  meanL /= n
  meanR /= n
  let num = 0
  let denL = 0
  let denR = 0
  for (let i = 0; i < n; i++) {
    const a = left[i] - meanL
    const b = right[i] - meanR
    num += a * b
    denL += a * a
    denR += b * b
  }
  if (denL === 0 || denR === 0) return 0
  return num / Math.sqrt(denL * denR)
}

/** Twelve pitch-class weights, index 0 = C. Rotates the major and minor profiles to find a key. */
export function inferMode(weights: number[]): KeyGuess {
  const hist = weights.length === 12 ? weights : Array.from({ length: 12 }, (_, i) => weights[i] ?? 0)
  const total = hist.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return { mode: 'unknown', tonic: 0, tonicName: 'C', confidence: 0 }
  let bestMode: ModeName = 'major'
  let bestTonic = 0
  let bestScore = -2
  let second = -2
  for (let tonic = 0; tonic < 12; tonic++) {
    const aligned = Array.from({ length: 12 }, (_, degree) => hist[(tonic + degree) % 12])
    const majorScore = correlate(aligned, MAJOR)
    const minorScore = correlate(aligned, MINOR)
    if (majorScore > bestScore) {
      second = bestScore
      bestScore = majorScore
      bestMode = 'major'
      bestTonic = tonic
    } else if (majorScore > second) second = majorScore
    if (minorScore > bestScore) {
      second = bestScore
      bestScore = minorScore
      bestMode = 'minor'
      bestTonic = tonic
    } else if (minorScore > second) second = minorScore
  }
  const confidence = bestScore - (second < -1 ? 0 : second)
  if (bestScore < 0.35 || confidence < 0.04) {
    return { mode: 'unknown', tonic: bestTonic, tonicName: NAMES[bestTonic], confidence }
  }
  return { mode: bestMode, tonic: bestTonic, tonicName: NAMES[bestTonic], confidence }
}

export function pitchClassWeights(notes: { frequency: number; duration: number }[]): number[] {
  const weights = Array.from({ length: 12 }, () => 0)
  for (const note of notes) {
    if (!(note.frequency > 0) || !(note.duration > 0)) continue
    const midi = Math.round(69 + 12 * Math.log2(note.frequency / 440))
    const pc = ((midi % 12) + 12) % 12
    weights[pc] += note.duration
  }
  return weights
}

/**
 * Mean (1 − consonance) over notes that sound together or follow each other closely.
 * 0 is calm agreement, 1 is harsh.
 */
export function meanDissonance(notes: TimedNote[]): number {
  const events = notes.filter((note) => note.frequency > 0 && note.duration > 0).sort((a, b) => a.start - b.start)
  let total = 0
  let count = 0
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const gap = events[j].start - events[i].start
      if (gap > 1.5) break
      const overlaps = events[j].start < events[i].start + events[i].duration - 0.01
      const follows = gap >= 0.02 && gap < events[i].duration + 0.35
      if (!overlaps && !follows) continue
      total += 1 - describeInterval(events[i].frequency, events[j].frequency).consonance
      count += 1
    }
  }
  if (count === 0) return 0
  return total / count
}

export function meanMidi(notes: { frequency: number; duration: number }[]): number {
  let weight = 0
  let sum = 0
  for (const note of notes) {
    if (!(note.frequency > 0) || !(note.duration > 0)) continue
    const midi = 69 + 12 * Math.log2(note.frequency / 440)
    sum += midi * note.duration
    weight += note.duration
  }
  return weight === 0 ? 60 : sum / weight
}

/**
 * A small, explicit mood estimate. Major keys lift valence, minor keys lower it,
 * tempo and register feed energy, and dissonance pulls the result toward restless or tense.
 */
export function scoreMood(input: {
  mode: ModeName
  tonicName?: string
  tempoBpm: number
  meanMidi: number
  dissonance: number
}): MoodReading {
  const modePull = input.mode === 'major' ? 0.62 : input.mode === 'minor' ? -0.48 : 0
  const tempoNudge = clamp((input.tempoBpm - 96) / 280, -0.18, 0.18)
  const valence = clamp(modePull + tempoNudge - input.dissonance * 0.55, -1, 1)
  const energy = clamp((clamp(input.tempoBpm / 200, 0, 1) * 0.75) + (clamp((input.meanMidi - 48) / 36, 0, 1) * 0.25), 0, 1)
  const register: RegisterName = input.meanMidi < 55 ? 'low' : input.meanMidi > 72 ? 'high' : 'middle'
  let word = 'wandering'
  if (input.dissonance > 0.55 && energy > 0.55) word = 'restless'
  else if (valence >= 0.25 && energy >= 0.55) word = 'lively'
  else if (valence >= 0.25) word = 'tender'
  else if (valence <= -0.2 && energy >= 0.55) word = 'tense'
  else if (valence <= -0.2) word = 'somber'
  else if (energy < 0.35) word = 'calm'
  const modeWords = input.mode === 'major' ? 'major' : input.mode === 'minor' ? 'minor' : 'modal'
  const sentence = `${word[0].toUpperCase()}${word.slice(1)}: a ${modeWords} line at about ${Math.round(input.tempoBpm)} bpm, sitting in the ${register} register.`
  return {
    word,
    sentence,
    valence,
    energy,
    mode: input.mode,
    tonicName: input.tonicName ?? '',
    tempoBpm: input.tempoBpm,
    dissonance: input.dissonance,
    register,
  }
}
