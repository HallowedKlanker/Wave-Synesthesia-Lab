const NAMED: { n: number; d: number; name: string }[] = [
  { n: 1, d: 1, name: 'unison' },
  { n: 16, d: 15, name: 'minor second' },
  { n: 9, d: 8, name: 'major second' },
  { n: 6, d: 5, name: 'minor third' },
  { n: 5, d: 4, name: 'major third' },
  { n: 4, d: 3, name: 'perfect fourth' },
  { n: 45, d: 32, name: 'tritone' },
  { n: 7, d: 5, name: 'septimal tritone' },
  { n: 3, d: 2, name: 'perfect fifth' },
  { n: 8, d: 5, name: 'minor sixth' },
  { n: 5, d: 3, name: 'major sixth' },
  { n: 7, d: 4, name: 'harmonic seventh' },
  { n: 16, d: 9, name: 'minor seventh' },
  { n: 15, d: 8, name: 'major seventh' },
  { n: 2, d: 1, name: 'octave' },
]

const RANK: Record<string, number> = {
  unison: 1,
  octave: 0.97,
  'perfect fifth': 0.9,
  'perfect fourth': 0.84,
  'major sixth': 0.72,
  'major third': 0.7,
  'minor third': 0.64,
  'minor sixth': 0.6,
  'harmonic seventh': 0.5,
  'minor seventh': 0.36,
  'major second': 0.34,
  'septimal tritone': 0.3,
  tritone: 0.24,
  'major seventh': 0.2,
  'minor second': 0.16,
  complex: 0.12,
}

export type HarmonicCoincidence = {
  beatHz: number
  harmonicLow: number
  harmonicHigh: number
}

export type IntervalDescription = {
  lowHz: number
  highHz: number
  ratio: number
  numerator: number
  denominator: number
  /** Simple interval name, without a compound-octave suffix. */
  baseName: string
  name: string
  errorCents: number
  octavesBetween: number
  differenceHz: number
  coincidence: HarmonicCoincidence
  consonance: number
  faithful: boolean
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y) {
    const t = y
    y = x % y
    x = t
  }
  return x || 1
}

function nearestNamed(ratio: number): { n: number; d: number; name: string; errorCents: number } {
  let best = {
    n: 1,
    d: 1,
    name: 'unison',
    errorCents: 0,
    abs: Number.POSITIVE_INFINITY,
    rank: 1,
  }
  for (const item of NAMED) {
    const just = item.n / item.d
    const errorCents = 1200 * Math.log2(ratio / just)
    const abs = Math.abs(errorCents)
    const rank = item.n * item.d
    if (abs < best.abs - 1e-6 || (Math.abs(abs - best.abs) <= 1e-6 && rank < best.rank)) {
      best = { n: item.n, d: item.d, name: item.name, errorCents, abs, rank }
    }
  }
  return best
}

/** Closest pair of harmonics and how far apart they sit, in hertz. */
export function closestHarmonicBeat(f1: number, f2: number, maxHarmonic = 12): HarmonicCoincidence {
  const low = Math.min(f1, f2)
  const high = Math.max(f1, f2)
  let best: HarmonicCoincidence = { beatHz: Number.POSITIVE_INFINITY, harmonicLow: 1, harmonicHigh: 1 }
  for (let harmonicLow = 1; harmonicLow <= maxHarmonic; harmonicLow++) {
    for (let harmonicHigh = 1; harmonicHigh <= maxHarmonic; harmonicHigh++) {
      const beatHz = Math.abs(harmonicLow * low - harmonicHigh * high)
      if (beatHz < best.beatHz - 1e-6) {
        best = { beatHz, harmonicLow, harmonicHigh }
      }
    }
  }
  return best
}

/**
 * Name the interval between two frequencies by the nearest small-integer ratio.
 * `errorCents` is positive when the real interval is wider than that just ratio.
 */
export function describeInterval(f1: number, f2: number): IntervalDescription {
  if (!(f1 > 0) || !(f2 > 0)) throw new Error('Frequencies must be positive')
  const lowHz = Math.min(f1, f2)
  const highHz = Math.max(f1, f2)
  const ratio = highHz / lowHz
  let reduced = ratio
  let extraOctaves = 0
  while (reduced >= 2 - 1e-9) {
    reduced /= 2
    extraOctaves += 1
  }
  const best = nearestNamed(reduced)
  const faithful = Math.abs(best.errorCents) <= 35

  let numerator = best.n
  let denominator = best.d
  let baseName = faithful ? best.name : 'complex'
  let name = best.name
  let errorCents = best.errorCents

  if (best.name === 'unison' && extraOctaves > 0 && Math.abs(best.errorCents) < 5) {
    numerator = 2 ** extraOctaves
    denominator = 1
    baseName = 'octave'
    name = extraOctaves === 1 ? 'octave' : `${extraOctaves} octaves`
    errorCents = 1200 * Math.log2(ratio / numerator)
  } else if (best.name === 'octave') {
    numerator = 2
    denominator = 1
    name = 'octave'
  } else if (extraOctaves > 0) {
    numerator = best.n * 2 ** extraOctaves
    const divisor = gcd(numerator, best.d)
    numerator /= divisor
    denominator = best.d / divisor
    name = faithful ? `${best.name} (+${extraOctaves} oct)` : `complex (near ${best.name})`
  } else if (!faithful) {
    name = `complex (near ${best.name})`
  }

  const scoreName = baseName.startsWith(`${extraOctaves} octaves`) ? 'octave' : baseName
  const rank = RANK[scoreName] ?? RANK.complex
  const consonance = rank * Math.exp(-((errorCents / 40) ** 2))

  return {
    lowHz,
    highHz,
    ratio,
    numerator,
    denominator,
    baseName,
    name,
    errorCents,
    octavesBetween: Math.floor(Math.log2(ratio) + 1e-12),
    differenceHz: highHz - lowHz,
    coincidence: closestHarmonicBeat(lowHz, highHz),
    consonance,
    faithful,
  }
}

export function consonanceWord(score: number): string {
  if (score >= 0.85) return 'consonant'
  if (score >= 0.62) return 'warm'
  if (score >= 0.38) return 'tense'
  return 'dissonant'
}

export function chordConsonance(frequencies: number[]): number {
  const freqs = frequencies.filter((f) => f > 0)
  if (freqs.length < 2) return 1
  let total = 0
  let pairs = 0
  for (let i = 0; i < freqs.length; i++) {
    for (let j = i + 1; j < freqs.length; j++) {
      total += describeInterval(freqs[i], freqs[j]).consonance
      pairs += 1
    }
  }
  return pairs === 0 ? 1 : total / pairs
}

/** Integers n, m for a Chladni plate, taken from the interval's small-integer ratio. */
export function modeNumbers(f1: number, f2: number): { n: number; m: number } {
  const interval = describeInterval(f1, f2)
  let n = interval.numerator
  let m = interval.denominator
  if (n === m) return { n: 2, m: 1 }
  const cap = 9
  if (n > cap || m > cap) {
    const scale = Math.max(n, m) / cap
    n = Math.max(1, Math.round(n / scale))
    m = Math.max(1, Math.round(m / scale))
  }
  if (n === m || n < 1 || m < 1) return { n: 3, m: 2 }
  return { n, m }
}
