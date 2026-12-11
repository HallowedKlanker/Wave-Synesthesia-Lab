import coated from '../data/pantone-coated.json'
import type { RGB } from './color'
import { rgbToHex } from './color'
import { deltaE00, rgbToLab } from './deltae'

export type PantoneSwatch = { code: string; r: number; g: number; b: number }

export const PANTONE_COATED = coated as PantoneSwatch[]

export type PantoneMatch = {
  code: string
  rgb: RGB
  hex: string
  deltaE: number
}

const labs = PANTONE_COATED.map((swatch) => rgbToLab(swatch))

/** Nearest coated swatch in CIEDE2000. The table is an sRGB approximation, not a licensed chip. */
export function nearestPantone(rgb: RGB): PantoneMatch {
  const lab = rgbToLab(rgb)
  let best = 0
  let bestDelta = Infinity
  for (let i = 0; i < labs.length; i++) {
    const delta = deltaE00(lab, labs[i])
    if (delta < bestDelta) {
      bestDelta = delta
      best = i
    }
  }
  const swatch = PANTONE_COATED[best]
  return {
    code: swatch.code,
    rgb: { r: swatch.r, g: swatch.g, b: swatch.b },
    hex: rgbToHex(swatch),
    deltaE: bestDelta,
  }
}
