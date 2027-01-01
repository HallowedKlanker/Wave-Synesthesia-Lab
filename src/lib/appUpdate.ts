export type ReleaseAsset = {
  name: string
  browser_download_url: string
}

export type LatestRelease = {
  tag_name: string
  body: string | null
  assets: ReleaseAsset[]
}

/** Compare dotted versions. A leading v is ignored. Returns 1 if a is newer, -1 if older, 0 if equal. */
export function compareSemver(a: string, b: string): number {
  const left = parts(a)
  const right = parts(b)
  const n = Math.max(left.length, right.length)
  for (let i = 0; i < n; i++) {
    const delta = (left[i] ?? 0) - (right[i] ?? 0)
    if (delta > 0) return 1
    if (delta < 0) return -1
  }
  return 0
}

function parts(version: string): number[] {
  return version
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((piece) => {
      const value = Number.parseInt(piece, 10)
      return Number.isFinite(value) ? value : 0
    })
}

export function versionLabel(version: string): string {
  return version.trim().replace(/^v/i, '')
}

/** Pick the signed release APK. Debug builds are never selected. */
export function pickReleaseApk(assets: ReleaseAsset[]): ReleaseAsset | null {
  const releases = assets.filter((asset) => {
    const name = asset.name.toLowerCase()
    return name.endsWith('.apk') && name.includes('release') && !name.includes('debug')
  })
  return releases[0] ?? null
}

export function changelogSnippet(body: string | null | undefined, max = 180): string {
  const text = (body ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return 'A newer version is ready.'
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trim()}…`
}

export function isNewerRelease(tag: string, current: string): boolean {
  return compareSemver(tag, current) > 0
}
