import { useEffect, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { changelogSnippet, isNewerRelease, pickReleaseApk, versionLabel, type LatestRelease } from '../lib/appUpdate'
import { APP_VERSION } from '../version'
const RELEASES = 'https://api.github.com/repos/HallowedKlanker/Wave-Synesthesia-Lab/releases/latest'
const SNOOZE_KEY = 'wsl-update-snooze'
const CHECK_MS = 30 * 60 * 1000

type AppUpdatePlugin = {
  canInstall(): Promise<{ allowed: boolean }>
  openInstallSettings(): Promise<void>
  downloadAndInstall(options: { url: string }): Promise<void>
  addListener(event: 'progress', listener: (event: { loaded: number; total: number }) => void): Promise<{ remove: () => void }>
}

const AppUpdate = registerPlugin<AppUpdatePlugin>('AppUpdate')

type Offer = {
  version: string
  notes: string
  apkUrl: string | null
  web: boolean
}

export function UpdateBanner() {
  const [offer, setOffer] = useState<Offer | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)

  useEffect(() => {
    let cancelled = false
    const check = () => {
      void checkForUpdate().then((next) => {
        if (!cancelled && next) setOffer(next.offer)
        if (!cancelled && next?.waiting) setWaiting(next.waiting)
      })
    }
    check()
    const onFocus = () => check()
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(check, CHECK_MS)
    const onManual = () => check()
    window.addEventListener('wsl-check-updates', onManual)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
      window.removeEventListener('wsl-check-updates', onManual)
    }
  }, [])

  if (!offer) return null

  async function updateNow() {
    if (!offer) return
    if (offer.web) {
      const worker = waiting ?? (await navigator.serviceWorker.getRegistration())?.waiting
      if (!worker) {
        window.location.reload()
        return
      }
      const reload = () => window.location.reload()
      navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
      worker.postMessage({ type: 'SKIP_WAITING' })
      window.setTimeout(reload, 4000)
      return
    }
    if (!offer.apkUrl) {
      setStatus('This release has no installable APK. Open the release page to download it.')
      return
    }
    try {
      const permission = await AppUpdate.canInstall()
      if (!permission.allowed) {
        setStatus('Allow installs from this app, then tap Update now again.')
        await AppUpdate.openInstallSettings()
        return
      }
      setProgress(0)
      const handle = await AppUpdate.addListener('progress', (event) => {
        if (event.total > 0) setProgress(Math.round((event.loaded / event.total) * 100))
      })
      await AppUpdate.downloadAndInstall({ url: offer.apkUrl })
      await handle.remove()
      setStatus('Android will ask you to confirm the install.')
      setProgress(null)
    } catch (err) {
      setProgress(null)
      setStatus(err instanceof Error ? err.message : 'The update could not be downloaded.')
    }
  }

  return (
    <div className="update-banner" role="status">
      <div>
        <strong>Update available: v{offer.version}</strong>
        <span>{offer.notes}</span>
        {progress !== null && (
          <span className="update-progress" aria-label={`Download ${progress}%`}>
            <i style={{ width: `${progress}%` }} />
          </span>
        )}
        {status && <span>{status}</span>}
      </div>
      <div className="eq-actions">
        <button type="button" className="btn btn-primary" onClick={() => void updateNow()}>
          Update now
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            try {
              localStorage.setItem(SNOOZE_KEY, offer.version)
            } catch {
              /* private mode */
            }
            setOffer(null)
          }}
        >
          Later
        </button>
      </div>
    </div>
  )
}

export function UpdateFooter() {
  const [note, setNote] = useState(`Version ${APP_VERSION}`)
  return (
    <footer className="update-footer">
      <span>{note}</span>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setNote(`Version ${APP_VERSION} · checking…`)
          window.dispatchEvent(new Event('wsl-check-updates'))
          window.setTimeout(() => setNote(`Version ${APP_VERSION}`), 1200)
        }}
      >
        Check for updates
      </button>
    </footer>
  )
}

async function checkForUpdate(): Promise<{ offer: Offer; waiting: ServiceWorker | null } | null> {
  if (Capacitor.isNativePlatform()) return checkAndroid()
  return checkWeb()
}

async function checkWeb(): Promise<{ offer: Offer; waiting: ServiceWorker | null } | null> {
  if (!('serviceWorker' in navigator)) return null
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) return null
  await registration.update().catch(() => undefined)
  const installing = registration.installing
  if (installing) {
    await new Promise<void>((resolve) => {
      const done = () => {
        if (installing.state === 'installed' || installing.state === 'activated' || installing.state === 'redundant') resolve()
      }
      installing.addEventListener('statechange', done)
      window.setTimeout(resolve, 8000)
    })
  }
  const waiting = registration.waiting
  if (!waiting) return null
  let version = 'new'
  try {
    const response = await fetch(new URL('version.json', window.location.href), { cache: 'no-store' })
    if (response.ok) {
      const data = (await response.json()) as { version?: string }
      if (data.version) version = data.version
    }
  } catch {
    /* offline */
  }
  if (snoozed(version)) return null
  return {
    waiting,
    offer: {
      version,
      notes: 'A newer lab is ready. Update now reloads into it.',
      apkUrl: null,
      web: true,
    },
  }
}

async function checkAndroid(): Promise<{ offer: Offer; waiting: ServiceWorker | null } | null> {
  try {
    const response = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } })
    if (!response.ok) return null
    const release = (await response.json()) as LatestRelease
    const version = versionLabel(release.tag_name)
    if (!isNewerRelease(release.tag_name, APP_VERSION) || snoozed(version)) return null
    const apk = pickReleaseApk(release.assets ?? [])
    return {
      waiting: null,
      offer: {
        version,
        notes: changelogSnippet(release.body),
        apkUrl: apk?.browser_download_url ?? null,
        web: false,
      },
    }
  } catch {
    return null
  }
}

function snoozed(version: string): boolean {
  try {
    return localStorage.getItem(SNOOZE_KEY) === version
  } catch {
    return false
  }
}
