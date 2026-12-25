import { describe, expect, it } from 'vitest'
import { collectVariables, compileExpression, ExprError } from './expr'
import {
  bifurcationLabel,
  decodeShare,
  defaultSandbox,
  encodeShare,
  fractalLayers,
  logisticOrbit,
  logisticStep,
  parseEquation,
  serializeEquation,
} from './equationSandbox'

describe('sandbox math', () => {
  it('parses a waveform and rejects broken syntax', () => {
    const wave = compileExpression('sin(2*pi*f*t) + a*sin(k*2*pi*f*t)')
    expect(wave({ t: 0, f: 220, a: 0.5, k: 2 })).toBeCloseTo(0, 8)
    expect(() => compileExpression('sin(2*pi*')).toThrow(ExprError)
    expect(compileExpression('mod(7, 3)')({})).toBe(1)
  })

  it('detects slider variables and ignores reserved inputs', () => {
    expect(collectVariables('sin(2*pi*f*t) + a*sin(k*2*pi*f*t)')).toEqual(['a', 'k'])
    expect(collectVariables('sin(a*t + p)')).toEqual(['a', 'p'])
    expect(collectVariables('r*x*(1-x)')).toEqual(['r'])
  })

  it('builds octave layers and a logistic orbit', () => {
    const layers = fractalLayers(2, 0.5, 2)
    expect(layers).toHaveLength(3)
    expect(layers[1]).toEqual({ scale: 0.5, gain: 0.5, freqMul: 2 })
    expect(layers[2].freqMul).toBe(4)
    expect(logisticStep(0.5, 3.2)).toBeCloseTo(0.8)
    const orbit = logisticOrbit(3.2, 8)
    expect(orbit).toHaveLength(8)
    expect(orbit.every((value) => value > 0 && value < 1)).toBe(true)
    expect(bifurcationLabel(2.9)).toBe('steady')
    expect(bifurcationLabel(3.2)).toBe('period-2')
    expect(bifurcationLabel(3.5)).toBe('period-4')
    expect(bifurcationLabel(3.8)).toBe('chaos')
  })

  it('round-trips a share link and a saved equation', () => {
    const equation = defaultSandbox()
    equation.name = 'Shared sine'
    equation.rack.depth = 3
    equation.rack.multiplier = 1.618
    const restored = decodeShare(encodeShare(equation))
    expect(restored?.name).toBe('Shared sine')
    expect(restored?.rack.depth).toBe(3)
    expect(restored?.rack.multiplier).toBeCloseTo(1.618)
    expect(parseEquation(serializeEquation(equation))?.formula).toBe(equation.formula)
    expect(decodeShare('%%%')).toBeNull()
  })
})
