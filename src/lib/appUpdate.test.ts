import { describe, expect, it } from 'vitest'
import { changelogSnippet, compareSemver, isNewerRelease, pickReleaseApk } from './appUpdate'

describe('app updates', () => {
  it('compares versions with or without a leading v', () => {
    expect(compareSemver('4.3.0', '4.2.0')).toBe(1)
    expect(compareSemver('v4.2.0', '4.2.0')).toBe(0)
    expect(compareSemver('4.2.0', '4.3.0')).toBe(-1)
    expect(compareSemver('4.10.0', '4.9.0')).toBe(1)
    expect(isNewerRelease('v4.3.0', '4.2.0')).toBe(true)
    expect(isNewerRelease('v4.2.0', '4.2.0')).toBe(false)
  })

  it('selects the release APK and never the debug APK', () => {
    const assets = [
      { name: 'wave-synesthesia-lab-android-debug-v4.3.apk', browser_download_url: 'https://example.test/debug.apk' },
      { name: 'wave-synesthesia-lab-site-v4.3.zip', browser_download_url: 'https://example.test/site.zip' },
      { name: 'wave-synesthesia-lab-android-release-v4.3.apk', browser_download_url: 'https://example.test/release.apk' },
    ]
    expect(pickReleaseApk(assets)?.name).toBe('wave-synesthesia-lab-android-release-v4.3.apk')
    expect(pickReleaseApk(assets.slice(0, 2))).toBeNull()
  })

  it('shortens release notes for the banner', () => {
    expect(changelogSnippet('Tuning fork and updater.')).toBe('Tuning fork and updater.')
    expect(changelogSnippet('x'.repeat(200)).endsWith('…')).toBe(true)
  })
})
