/**
 * How many octaves were needed to lift a pitch into visible light
 * becomes the fractal's iteration depth, power, and zoom.
 * Forty octaves is the classic quadratic Julia (power 2). Forty-one goes deeper and sharper.
 */
export function driveFromOctaves(octaves: number): { iterations: number; power: number; zoom: number } {
  const steps = Math.min(2, Math.max(0, octaves - 40))
  return {
    iterations: Math.round(48 + steps * 40),
    power: 2 + steps,
    zoom: 2.6 - steps * 0.45,
  }
}

export function averageOctaves(values: number[]): number {
  if (values.length === 0) return 40
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
