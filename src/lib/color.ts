import { VISIBLE_NM_MAX, VISIBLE_NM_MIN } from './constants'

export type RGB = { r: number; g: number; b: number }

/**
 * Wavelength to sRGB, after the approximation popularized by Dan Bruton.
 * Channels are raised to gamma 0.8, and intensity falls off toward the
 * edges of vision. The original red falloff ends at 780 nm; here it is
 * refit so 750 nm, the lab's red edge, is still a dim red rather than black.
 * Deep reds from about 645 nm to 700 nm collapse to the same sRGB red.
 * Magenta, white, and grey are not on this curve.
 */
export function wavelengthToRgb(wavelengthNm: number): RGB {
  const w = Math.min(VISIBLE_NM_MAX, Math.max(VISIBLE_NM_MIN, wavelengthNm))
  let r = 0
  let g = 0
  let b = 0
  if (w < 440) {
    r = -(w - 440) / (440 - 380)
    b = 1
  } else if (w < 490) {
    g = (w - 440) / (490 - 440)
    b = 1
  } else if (w < 510) {
    g = 1
    b = -(w - 510) / (510 - 490)
  } else if (w < 580) {
    r = (w - 510) / (580 - 510)
    g = 1
  } else if (w < 645) {
    r = 1
    g = -(w - 645) / (645 - 580)
  } else {
    r = 1
  }

  let factor: number
  if (w < 420) factor = 0.3 + (0.7 * (w - 380)) / (420 - 380)
  else if (w < 701) factor = 1
  else factor = 0.3 + (0.7 * (750 - w)) / (750 - 701)

  const gamma = 0.8
  const channel = (value: number) => {
    const raised = 255 * Math.pow(Math.max(0, value * factor), gamma)
    return Math.round(Math.min(255, Math.max(0, raised)))
  }
  return { r: channel(r), g: channel(g), b: channel(b) }
}

const SPECTRAL_TABLE: RGB[] = []
for (let nm = VISIBLE_NM_MIN; nm <= VISIBLE_NM_MAX; nm++) {
  SPECTRAL_TABLE.push(wavelengthToRgb(nm))
}

export function rgbToHex(rgb: RGB): string {
  const hex = (n: number) => n.toString(16).padStart(2, '0')
  return `#${hex(rgb.r)}${hex(rgb.g)}${hex(rgb.b)}`
}

export function rgbCss(rgb: RGB): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`
}

export function hexToRgb(hex: string): RGB | null {
  const raw = hex.trim().replace(/^#/, '')
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

function srgbToLinear(channel: number): number {
  const s = channel / 255
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(channel: number): number {
  const s = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055
  return Math.round(Math.min(255, Math.max(0, s * 255)))
}

function lerpLinear(a: RGB, b: RGB, t: number): RGB {
  const mix = (c1: number, c2: number) => srgbToLinear(c1) * (1 - t) + srgbToLinear(c2) * t
  return {
    r: linearToSrgb(mix(a.r, b.r)),
    g: linearToSrgb(mix(a.g, b.g)),
    b: linearToSrgb(mix(a.b, b.b)),
  }
}

/** Additive mix, averaged in linear light. This is how superposed display colors behave. */
export function blendLinear(colors: RGB[]): RGB {
  if (colors.length === 0) return { r: 0, g: 0, b: 0 }
  let r = 0
  let g = 0
  let b = 0
  for (const color of colors) {
    r += srgbToLinear(color.r)
    g += srgbToLinear(color.g)
    b += srgbToLinear(color.b)
  }
  const n = colors.length
  return { r: linearToSrgb(r / n), g: linearToSrgb(g / n), b: linearToSrgb(b / n) }
}

export type SpectralMatch = {
  nm: number
  /** Euclidean distance in 0–255 sRGB. */
  distance: number
  /** False for whites, greys, magentas, and other non-spectral colors. */
  faithful: boolean
}

/**
 * Nearest spectral wavelength to an sRGB color.
 * Flat stretches of the curve (pure red, especially) share one RGB value,
 * so the reported wavelength is the middle of that plateau.
 */
export function closestSpectralWavelength(rgb: RGB): SpectralMatch {
  let best = Number.POSITIVE_INFINITY
  const distances: number[] = []
  for (let i = 0; i < SPECTRAL_TABLE.length; i++) {
    const sample = SPECTRAL_TABLE[i]
    const distance =
      (sample.r - rgb.r) ** 2 + (sample.g - rgb.g) ** 2 + (sample.b - rgb.b) ** 2
    distances.push(distance)
    if (distance < best) best = distance
  }
  const slack = best + 4
  const matches: number[] = []
  for (let i = 0; i < distances.length; i++) {
    if (distances[i] <= slack) matches.push(VISIBLE_NM_MIN + i)
  }
  const nm = matches[Math.floor(matches.length / 2)] ?? VISIBLE_NM_MIN
  const distance = Math.sqrt(best)
  return { nm, distance, faithful: distance <= 36 }
}

export function spectralName(nm: number): string {
  if (nm < 400) return 'Violet'
  if (nm < 430) return 'Blue-violet'
  if (nm < 470) return 'Blue'
  if (nm < 495) return 'Cyan'
  if (nm < 530) return 'Green'
  if (nm < 565) return 'Yellow-green'
  if (nm < 585) return 'Yellow'
  if (nm < 610) return 'Orange'
  if (nm < 645) return 'Red-orange'
  return 'Red'
}

export const NAMED_COLORS: { name: string; nm: number }[] = [
  { name: 'Violet', nm: 410 },
  { name: 'Blue', nm: 460 },
  { name: 'Cyan', nm: 490 },
  { name: 'Green', nm: 520 },
  { name: 'Yellow', nm: 575 },
  { name: 'Orange', nm: 600 },
  { name: 'Red', nm: 650 },
]

export function scaleRgb(color: RGB, gain: number): RGB {
  const g = Math.max(0, gain)
  return {
    r: Math.round(Math.min(255, color.r * g)),
    g: Math.round(Math.min(255, color.g * g)),
    b: Math.round(Math.min(255, color.b * g)),
  }
}

/** Palette used by the fractal view. Index 0 is dark; the last index is pale. */
export function buildPalette(stops: RGB[], size = 256): Uint8ClampedArray {
  const colors = stops.length > 0 ? stops : [{ r: 226, g: 106, b: 58 }]
  const out = new Uint8ClampedArray(size * 3)
  for (let i = 0; i < size; i++) {
    const t = size === 1 ? 0 : i / (size - 1)
    const idx = t * (colors.length - 1)
    const i0 = Math.min(colors.length - 1, Math.max(0, Math.floor(idx)))
    const i1 = Math.min(colors.length - 1, i0 + 1)
    const f = colors.length === 1 ? 0 : idx - i0
    const base = lerpLinear(colors[i0], colors[i1], f)
    let shaped: RGB
    if (t < 0.14) shaped = scaleRgb(base, t / 0.14)
    else if (t > 0.86) shaped = lerpLinear(base, { r: 255, g: 246, b: 236 }, (t - 0.86) / 0.14)
    else shaped = base
    out[i * 3] = shaped.r
    out[i * 3 + 1] = shaped.g
    out[i * 3 + 2] = shaped.b
  }
  return out
}
