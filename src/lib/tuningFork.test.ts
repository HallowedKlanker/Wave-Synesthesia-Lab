import { describe, expect, it } from 'vitest'
import {
  beatFrequency,
  centsFromA440,
  clampForkHz,
  encodeForkShare,
  forkEnvelope,
  hzFromCents,
  hzFromLogSlider,
  logSliderFromHz,
  nudgeHz,
  parseForkHz,
  readForkShare,
  strikeVelocity,
} from './tuningFork'

describe('tuning fork math', () => {
  it('reports the 8 Hz beat between 432 and 440', () => {
    expect(beatFrequency(432, 440)).toBe(8)
    expect(beatFrequency(440, 432)).toBe(8)
  })

  it('measures cents against A4 = 440 tuning', () => {
    const concert = centsFromA440(440)
    expect(concert.note).toBe('A4')
    expect(concert.cents).toBeCloseTo(0, 5)
    const low = centsFromA440(432)
    expect(low.note).toBe('A4')
    expect(low.cents).toBeCloseTo(1200 * Math.log2(432 / 440), 5)
    expect(low.cents).toBeLessThan(-30)
  })

  it('decays exponentially and scales with strike strength', () => {
    expect(forkEnvelope(0, 7, 1)).toBeCloseTo(1)
    expect(forkEnvelope(7, 7, 1)).toBeCloseTo(0.01, 5)
    expect(forkEnvelope(3.5, 7, 1)).toBeCloseTo(0.1, 5)
    expect(forkEnvelope(0, 7, 0.4)).toBeCloseTo(0.4)
    expect(forkEnvelope(2, 7, 0.5)).toBeLessThan(forkEnvelope(1, 7, 0.5))
    expect(strikeVelocity(0, 100, 1)).toBeGreaterThan(strikeVelocity(100, 100, 0.2))
  })

  it('clamps and parses any fork frequency', () => {
    expect(clampForkHz(12)).toBe(20)
    expect(clampForkHz(25000)).toBe(20000)
    expect(clampForkHz(432.1)).toBe(432.1)
    expect(parseForkHz('432.1')).toBe(432.1)
    expect(parseForkHz(' 256 ')).toBe(256)
    expect(parseForkHz('12')).toBe(20)
    expect(parseForkHz('nope')).toBeNull()
    expect(parseForkHz('')).toBeNull()
    expect(hzFromLogSlider(0)).toBeCloseTo(20)
    expect(hzFromLogSlider(1)).toBeCloseTo(20000)
    expect(logSliderFromHz(hzFromLogSlider(0.4))).toBeCloseTo(0.4, 5)
    expect(nudgeHz(432.1, 0.1)).toBe(432.2)
    expect(nudgeHz(20, -0.1)).toBe(20)
    expect(hzFromCents(440, 100)).toBeCloseTo(440 * 2 ** (100 / 1200), 6)
    const share = readForkShare(encodeForkShare({ a: 432.1, b: 440, compare: true }))
    expect(share).toEqual({ a: 432.1, b: 440, compare: true })
  })
})
