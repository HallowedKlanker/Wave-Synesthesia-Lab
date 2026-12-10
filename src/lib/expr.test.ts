import { describe, expect, it } from 'vitest'
import { compileExpression, evaluateExpression, ExprError } from './expr'
import { dominantFrequency, spectralPeaks } from './fft'
import { sampleFunction } from './sonify'

describe('expression parser', () => {
  it('evaluates the lab example and pure powers', () => {
    const wave = compileExpression('sin(2*pi*440*t) + 0.5*sin(2*pi*660*t)')
    expect(wave({ t: 0 })).toBeCloseTo(0, 10)
    const quarter = 1 / 1760
    expect(wave({ t: quarter })).toBeCloseTo(1 + 0.5 * Math.sin((3 * Math.PI) / 4), 8)
    expect(evaluateExpression('2^3^2', {})).toBe(512)
    expect(evaluateExpression('-2^2', {})).toBe(-4)
    expect(evaluateExpression('(-2)^2', {})).toBe(4)
    expect(evaluateExpression('sqrt(2)', {})).toBeCloseTo(Math.SQRT2, 10)
    expect(evaluateExpression('hypot(3, 4)', {})).toBeCloseTo(5, 10)
    expect(evaluateExpression('min(3, 1, 2)', {})).toBe(1)
  })

  it('accepts unicode constants and rejects unknown syntax', () => {
    expect(evaluateExpression('sin(π/2)', {})).toBeCloseTo(1, 10)
    expect(() => evaluateExpression('2pi', {})).toThrow(ExprError)
    expect(() => evaluateExpression('', {})).toThrow(ExprError)
    expect(() => evaluateExpression('nope(1)', {})).toThrow(ExprError)
    expect(() => evaluateExpression('sin()', {})).toThrow(ExprError)
  })

  it('finds 440 Hz and 660 Hz in the summed sine', () => {
    const fn = compileExpression('sin(2*pi*440*t) + 0.5*sin(2*pi*660*t)')
    const samples = sampleFunction((t) => fn({ t }), 8192, 1)
    const dominant = dominantFrequency(samples, 8192)
    expect(dominant.hz).toBeCloseTo(440, 0)
    const peaks = spectralPeaks(samples, 8192, 3)
    expect(peaks.some((peak) => Math.abs(peak.hz - 660) < 2)).toBe(true)
  })
})
