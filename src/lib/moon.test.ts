import { describe, expect, it } from 'vitest'
import { moonState, nextFullMoon, nextNewMoon, SYNODIC_MONTH_DAYS } from './moon'

function minutesFrom(actual: Date, iso: string): number {
  return Math.abs(actual.getTime() - Date.parse(iso)) / 60000
}

describe('lunar phases', () => {
  it('finds the 2026 new and full moons within half an hour of the USNO times', () => {
    const start = new Date(Date.UTC(2026, 0, 1))
    expect(minutesFrom(nextFullMoon(start), '2026-01-03T10:03:00Z')).toBeLessThan(30)
    expect(minutesFrom(nextNewMoon(start), '2026-01-18T19:52:00Z')).toBeLessThan(30)
    expect(minutesFrom(nextFullMoon(new Date(Date.UTC(2026, 2, 1))), '2026-03-03T11:38:00Z')).toBeLessThan(30)
    expect(minutesFrom(nextNewMoon(new Date(Date.UTC(2026, 7, 1))), '2026-08-12T17:37:00Z')).toBeLessThan(30)
    expect(minutesFrom(nextFullMoon(new Date(Date.UTC(2026, 11, 1))), '2026-12-24T01:28:00Z')).toBeLessThan(30)
    expect(minutesFrom(nextNewMoon(new Date(Date.UTC(2026, 11, 1))), '2026-12-09T00:52:00Z')).toBeLessThan(30)
  })

  it('names a new moon and a full moon and maps the month by octaves', () => {
    const fresh = moonState(nextNewMoon(new Date(Date.UTC(2026, 0, 1))))
    expect(fresh.name).toBe('New')
    expect(fresh.illumination).toBeLessThan(0.02)
    expect(fresh.ageDays).toBeLessThan(0.05)

    const full = moonState(nextFullMoon(new Date(Date.UTC(2026, 0, 1))))
    expect(full.name).toBe('Full')
    expect(full.illumination).toBeGreaterThan(0.98)
    expect(full.ageDays).toBeGreaterThan(13)
    expect(full.ageDays).toBeLessThan(16)

    expect(full.cycleHz).toBeCloseTo(1 / (SYNODIC_MONTH_DAYS * 86400), 12)
    expect(full.audibleHz).toBeGreaterThan(110)
    expect(full.audibleHz).toBeLessThan(220)
    expect(full.light.wavelengthNm).toBeGreaterThan(380)
    expect(full.light.wavelengthNm).toBeLessThan(750)
    expect(full.light.octaves).toBeGreaterThan(40)
  })
})
