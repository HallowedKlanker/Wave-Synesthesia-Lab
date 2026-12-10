export function normalizePeak(samples: Float32Array, peak = 0.75): Float32Array {
  let max = 0
  for (let i = 0; i < samples.length; i++) max = Math.max(max, Math.abs(samples[i]))
  const out = new Float32Array(samples.length)
  if (max < 1e-9) return out
  const gain = peak / max
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i] * gain
    out[i] = value > 1 ? 1 : value < -1 ? -1 : value
  }
  return out
}

export function sampleFunction(
  fn: (t: number) => number,
  sampleRate: number,
  duration: number,
): Float32Array {
  const n = Math.max(1, Math.floor(sampleRate * duration))
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const value = fn(i / sampleRate)
    out[i] = Number.isFinite(value) ? value : 0
  }
  return out
}

/** One cycle of `frame(phase)` with phase in [0, 1), repeated at `frequency`. */
export function scanWavetable(
  frame: (phase: number) => number,
  frequency: number,
  sampleRate: number,
  duration: number,
): Float32Array {
  const n = Math.max(1, Math.floor(sampleRate * duration))
  const out = new Float32Array(n)
  const step = frequency / sampleRate
  let phase = 0
  for (let i = 0; i < n; i++) {
    const wrapped = phase - Math.floor(phase)
    const value = frame(wrapped)
    out[i] = Number.isFinite(value) ? value : 0
    phase += step
  }
  return out
}

const PENTATONIC = [0, 2, 4, 7, 9]

/**
 * Turn escape-time samples into a short pentatonic line rooted on `rootHz`.
 * Negative values are rests (points inside the set).
 */
export function melodyFromEscape(
  values: number[],
  rootHz: number,
  sampleRate: number,
  noteSeconds: number,
): Float32Array {
  const noteSamples = Math.max(1, Math.floor(sampleRate * noteSeconds))
  const out = new Float32Array(values.length * noteSamples)
  for (let i = 0; i < values.length; i++) {
    const value = values[i]
    if (value < 0) continue
    const degree = Math.floor(value) % (PENTATONIC.length * 3)
    const semis = PENTATONIC[degree % PENTATONIC.length] + 12 * Math.floor(degree / PENTATONIC.length) - 12
    const freq = rootHz * 2 ** (semis / 12)
    const offset = i * noteSamples
    for (let s = 0; s < noteSamples; s++) {
      const env = Math.sin((Math.PI * s) / noteSamples)
      out[offset + s] = Math.sin((2 * Math.PI * freq * s) / sampleRate) * env * 0.7
    }
  }
  return out
}
