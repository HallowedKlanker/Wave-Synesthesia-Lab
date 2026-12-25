import { describe, expect, it } from 'vitest'
import {
  FIGURES,
  ZETA_ZEROS,
  binaryBranchCount,
  cantorBarCount,
  ensembleGain,
  foldAudible,
  hilbertPoints,
  kochSegmentCount,
  lorenzStep,
  pascalValue,
  pythagorasSquareCount,
  sierpinskiTriangleCount,
  zetaChord,
} from './soundFigures'

describe('equations of sound catalog', () => {
  it('lists 24 figures with unique ids, a formula, and a counter', () => {
    expect(FIGURES).toHaveLength(24)
    expect(new Set(FIGURES.map((figure) => figure.id)).size).toBe(24)
    for (const figure of FIGURES) {
      expect(figure.formula.length).toBeGreaterThan(3)
      expect(figure.counter.length).toBeGreaterThan(0)
      expect(figure.params.length).toBeGreaterThan(0)
    }
    expect(FIGURES.filter((figure) => figure.growth).map((figure) => figure.id)).toEqual(['binary', 'fir', 'tree3d', 'brownian'])
  })

  it('counts the recursive figures', () => {
    expect(pythagorasSquareCount(0)).toBe(1)
    expect(pythagorasSquareCount(3)).toBe(15)
    expect(sierpinskiTriangleCount(4)).toBe(81)
    expect(cantorBarCount(0)).toBe(1)
    expect(cantorBarCount(3)).toBe(15)
    expect(kochSegmentCount(0)).toBe(3)
    expect(kochSegmentCount(2)).toBe(48)
    expect(binaryBranchCount(4)).toBe(31)
  })

  it('builds Pascal, Hilbert, Lorenz, and the zeta chord', () => {
    expect(pascalValue(5, 2)).toBe(10)
    expect(pascalValue(6, 0)).toBe(1)
    const points = hilbertPoints(3)
    expect(points).toHaveLength(64)
    expect(points[0]).toEqual({ x: 0, y: 0 })
    const next = lorenzStep({ x: 0.1, y: 0, z: 0 }, 0.01)
    expect(Number.isFinite(next.x + next.y + next.z)).toBe(true)
    expect(ZETA_ZEROS).toHaveLength(10)
    const chord = zetaChord()
    expect(chord).toHaveLength(10)
    expect(chord.every((hz) => hz >= 110 && hz <= 660)).toBe(true)
  })

  it('folds pitch and stages ensemble gain', () => {
    expect(foldAudible(20)).toBeGreaterThanOrEqual(90)
    expect(foldAudible(4000)).toBeLessThanOrEqual(720)
    expect(ensembleGain(1)).toBeCloseTo(0.72)
    expect(ensembleGain(4)).toBeCloseTo(0.36)
    expect(ensembleGain(4)).toBeLessThan(ensembleGain(1))
  })
})
