/** In-place radix-2 FFT. `real` and `imag` must share a power-of-two length. */
export function fft(real: Float64Array, imag: Float64Array): void {
  const n = real.length
  if (n !== imag.length || n < 2 || (n & (n - 1)) !== 0) {
    throw new Error('FFT size must be a power of two')
  }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const tr = real[i]
      real[i] = real[j]
      real[j] = tr
      const ti = imag[i]
      imag[i] = imag[j]
      imag[j] = ti
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len
    const wlenRe = Math.cos(angle)
    const wlenIm = Math.sin(angle)
    const half = len >> 1
    for (let i = 0; i < n; i += len) {
      let wRe = 1
      let wIm = 0
      for (let j = 0; j < half; j++) {
        const uRe = real[i + j]
        const uIm = imag[i + j]
        const vRe = real[i + j + half] * wRe - imag[i + j + half] * wIm
        const vIm = real[i + j + half] * wIm + imag[i + j + half] * wRe
        real[i + j] = uRe + vRe
        imag[i + j] = uIm + vIm
        real[i + j + half] = uRe - vRe
        imag[i + j + half] = uIm - vIm
        const nextRe = wRe * wlenRe - wIm * wlenIm
        wIm = wRe * wlenIm + wIm * wlenRe
        wRe = nextRe
      }
    }
  }
}

/** Magnitude of a real signal after a Hann window and mean removal. Length must be a power of two. */
export function magnitudeSpectrum(samples: Float32Array): Float64Array {
  const n = samples.length
  const real = new Float64Array(n)
  const imag = new Float64Array(n)
  let mean = 0
  for (let i = 0; i < n; i++) mean += samples[i]
  mean /= n
  for (let i = 0; i < n; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)))
    real[i] = (samples[i] - mean) * window
  }
  fft(real, imag)
  const mags = new Float64Array(n / 2)
  for (let i = 0; i < mags.length; i++) mags[i] = Math.hypot(real[i], imag[i])
  return mags
}

export type SpectralPeak = { hz: number; magnitude: number }

function interpolatePeak(mags: Float64Array, bin: number, binHz: number): SpectralPeak {
  const a = mags[bin - 1] ?? mags[bin]
  const b = mags[bin]
  const c = mags[bin + 1] ?? mags[bin]
  const denom = a - 2 * b + c
  const delta = denom === 0 ? 0 : (0.5 * (a - c)) / denom
  return { hz: (bin + delta) * binHz, magnitude: b }
}

export function spectralPeaks(
  samples: Float32Array,
  sampleRate: number,
  count = 3,
  minHz = 30,
  maxHz = 5000,
): SpectralPeak[] {
  const mags = magnitudeSpectrum(samples)
  const binHz = sampleRate / samples.length
  const start = Math.max(1, Math.ceil(minHz / binHz))
  const end = Math.min(mags.length - 2, Math.floor(maxHz / binHz))
  const peaks: { bin: number; magnitude: number }[] = []
  for (let i = start; i <= end; i++) {
    if (mags[i] >= mags[i - 1] && mags[i] > mags[i + 1]) {
      peaks.push({ bin: i, magnitude: mags[i] })
    }
  }
  peaks.sort((p, q) => q.magnitude - p.magnitude)
  const strongest = peaks[0]?.magnitude ?? 0
  const kept: SpectralPeak[] = []
  for (const peak of peaks) {
    if (kept.length >= count) break
    if (strongest > 0 && peak.magnitude < strongest * 0.12) continue
    if (kept.some((item) => Math.abs(item.hz - peak.bin * binHz) < binHz * 3)) continue
    kept.push(interpolatePeak(mags, peak.bin, binHz))
  }
  return kept
}

export function dominantFrequency(
  samples: Float32Array,
  sampleRate: number,
  minHz = 20,
  maxHz = 5000,
): SpectralPeak {
  const peaks = spectralPeaks(samples, sampleRate, 1, minHz, maxHz)
  if (peaks.length === 0) return { hz: 0, magnitude: 0 }
  return peaks[0]
}
