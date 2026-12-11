import { useEffect, useState } from 'react'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { formatHz, prettifyNote } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import { useLab } from '../state/LabContext'
import type { ColorMode } from '../lib/colorAggregate'
import { Equations } from '../views/Equations'
import { Fifths } from '../views/Fifths'
import { Fractals } from '../views/Fractals'
import { Home } from '../views/Home'
import { ImageSound } from '../views/ImageSound'
import { LightToSound } from '../views/LightToSound'
import { Patterns } from '../views/Patterns'
import { Resonance } from '../views/Resonance'
import { Schumann } from '../views/Schumann'
import { ScoreView } from '../views/ScoreView'
import { SoundToLight } from '../views/SoundToLight'
import { SpectrumExplorer } from '../views/SpectrumExplorer'
import { Theory } from '../views/Theory'
import { Voiceprint } from '../views/Voiceprint'

const VIEWS = [
  { id: 'home', index: '00', label: 'Home', hint: 'Start here' },
  { id: 'sound', index: '01', label: 'Sound → Light', hint: 'Note to color' },
  { id: 'light', index: '02', label: 'Light → Sound', hint: 'Color to tone' },
  { id: 'voice', index: '03', label: 'Voiceprint', hint: 'Timbre and birdsong' },
  { id: 'image', index: '04', label: 'Image → Sound', hint: 'Hue under the cursor' },
  { id: 'score', index: '05', label: 'Score', hint: 'XML, MIDI, ABC, tab' },
  { id: 'fractal', index: '06', label: 'Living fractal', hint: 'Moves with the notes' },
  { id: 'patterns', index: '07', label: 'Spirals', hint: 'Ulam, Sacks, Fibonacci' },
  { id: 'fifths', index: '08', label: 'Circle of fifths', hint: 'Keys and chaos game' },
  { id: 'schumann', index: '09', label: 'Schumann', hint: 'Sonogram and moon' },
  { id: 'spectrum', index: '10', label: 'Any wave', hint: 'ELF to gamma' },
  { id: 'resonance', index: '11', label: 'Resonance', hint: 'Chords and beats' },
  { id: 'equation', index: '12', label: 'Equations', hint: 'Plot and sonify' },
  { id: 'theory', index: '13', label: 'The mapping', hint: 'How it works' },
] as const

const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'note', label: 'Per note' },
  { id: 'bar-average', label: 'Average each bar' },
  { id: 'bar-blend', label: 'Blend each bar' },
  { id: 'section', label: 'Blend each section' },
]

type ViewId = (typeof VIEWS)[number]['id']

function readHash(): ViewId {
  const id = window.location.hash.replace('#', '')
  if (VIEWS.some((view) => view.id === id)) return id as ViewId
  return 'home'
}

function typingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function Shell() {
  const [view, setView] = useState<ViewId>(readHash)
  const { primary, volume, setVolume, stopAudio, colorMode, setColorMode, engine } = useLab()
  const light = soundToLight(primary.frequency)
  const hex = rgbToHex(wavelengthToRgb(light.wavelengthNm))
  const current = VIEWS.find((item) => item.id === view) ?? VIEWS[0]

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', hex)
    const raw = hex.replace('#', '')
    const r = Number.parseInt(raw.slice(0, 2), 16)
    const g = Number.parseInt(raw.slice(2, 4), 16)
    const b = Number.parseInt(raw.slice(4, 6), 16)
    document.documentElement.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`)
  }, [hex])

  useEffect(() => {
    document.title = `${current.label} · Wave Synesthesia Lab`
  }, [current.label])

  useEffect(() => {
    const unlock = () => {
      void engine.resume()
    }
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [engine])

  useEffect(() => {
    const sync = () => setView(readHash())
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (typingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      if (!/^[0-9]$/.test(event.key)) return
      const index = Number(event.key) - 1
      if (index < 0 || index >= VIEWS.length) return
      event.preventDefault()
      go(VIEWS[index].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function go(id: ViewId) {
    const next = `#${id}`
    if (window.location.hash !== next) {
      window.history.pushState(null, '', next)
    }
    setView(id)
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <svg className="logo" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <path
              d="M5 18c2.4 0 2.4-7 5-7s2.6 14 5.2 14 2.6-14 5.2-14 2.6 7 5.2 7"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <div className="brand-kicker">octave laboratory</div>
            <div className="brand-title">
              Wave
              <br />
              Synesthesia
              <br />
              Lab
            </div>
          </div>
        </div>
        <nav className="nav" aria-label="Sections">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={view === item.id ? 'nav-btn active' : 'nav-btn'}
              data-testid={`nav-${item.id}`}
              onClick={() => go(item.id)}
            >
              <span className="nav-index">{item.index}</span>
              <span className="nav-label">{item.label}</span>
              <span className="nav-hint">{item.hint}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-now">
          <span className="swatch" style={{ background: hex }} />
          <div>
            <div className="kicker">now in the lab</div>
            <div className="now-label">{prettifyNote(primary.label)}</div>
            <div className="hint">{formatHz(primary.frequency)}</div>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="topbar-title">{current.label}</div>
          <div className="topbar-actions">
            <label className="volume">
              <span>Level</span>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.01}
                value={volume}
                aria-label="Volume"
                onChange={(event) => setVolume(Number(event.target.value))}
              />
            </label>
            <label className="volume">
              <span>Color</span>
              <select
                data-testid="color-mode"
                value={colorMode}
                aria-label="Color over time"
                onChange={(event) => setColorMode(event.target.value as ColorMode)}
              >
                {COLOR_MODES.map((mode) => (
                  <option key={mode.id} value={mode.id}>
                    {mode.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn" data-testid="stop-audio" onClick={stopAudio}>
              Stop
            </button>
          </div>
        </header>
        <div className="stage">
          {view === 'home' && <Home onOpen={(id) => go(id as ViewId)} />}
          {view === 'sound' && <SoundToLight />}
          {view === 'light' && <LightToSound />}
          {view === 'voice' && <Voiceprint />}
          {view === 'image' && <ImageSound />}
          {view === 'score' && <ScoreView />}
          {view === 'fractal' && <Fractals />}
          {view === 'patterns' && <Patterns />}
          {view === 'fifths' && <Fifths />}
          {view === 'schumann' && <Schumann />}
          {view === 'spectrum' && <SpectrumExplorer />}
          {view === 'resonance' && <Resonance />}
          {view === 'equation' && <Equations />}
          {view === 'theory' && <Theory />}
        </div>
      </div>
    </div>
  )
}
