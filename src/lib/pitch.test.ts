import { describe, expect, it } from 'vitest'
import { escapeTime } from './fractal'
import { detectPitch } from './pitch'

describe('pitch detector', () => {
  it('finds a pure 440 Hz sine and stays quiet on silence', () => {
    const sampleRate = 44100
    const samples = new Float32Array(4096)
    for (let i = 0; i < samples.length; i++) {
      samples[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sampleRate)
    }
    const hz = detectPitch(samples, sampleRate)
    expect(hz).not.toBeNull()
    expect(hz!).toBeCloseTo(440, 0)
    expect(detectPitch(new Float32Array(4096), sampleRate)).toBeNull()
  })
})

describe('escape time', () => {
  it('keeps the origin inside the Mandelbrot set and lets a far point leave', () => {
    expect(escapeTime(0, 0, 80).inside).toBe(true)
    expect(escapeTime(-0.6, 0, 80).inside).toBe(true)
    const outside = escapeTime(2, 2, 80)
    expect(outside.inside).toBe(false)
    expect(outside.iterations).toBeLessThan(10)
    const julia = { re: -0.7269, im: 0.1889 }
    expect(escapeTime(0, 0, 80, julia).inside).toBe(true)
    expect(escapeTime(1.4, 1.4, 80, julia).inside).toBe(false)
  })
})
