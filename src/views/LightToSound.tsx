import { useMemo, useState } from 'react'
import { Panel, Stat } from '../components/ui'
import { OctaveLadder, Orb, Spectrum, SpectrumBar, Waveform } from '../components/viz'
import {
  NAMED_COLORS,
  closestSpectralWavelength,
  hexToRgb,
  rgbToHex,
  spectralName,
  wavelengthToRgb,
} from '../lib/color'
import { nmToHz } from '../lib/constants'
import { describeCents, formatHz, frequencyToNearestNote, prettifyNote } from '../lib/notes'
import { lightToSound } from '../lib/spectrum'
import { useLab } from '../state/LabContext'

function initialNm(): number {
  if (typeof window === 'undefined') return 650
  const value = Number(new URLSearchParams(window.location.search).get('nm'))
  if (value >= 380 && value <= 750) return value
  return 650
}

export function LightToSound() {
  const { engine, setPrimary } = useLab()
  const [nm, setNm] = useState(initialNm)
  const [octave, setOctave] = useState(4)
  const [picked, setPicked] = useState<string | null>(null)
  const [liveAnalyser, setLiveAnalyser] = useState<AnalyserNode | null>(null)

  const tone = useMemo(() => lightToSound(nmToHz(nm), octave), [nm, octave])
  const nearest = frequencyToNearestNote(tone.targetHz)
  const spectral = wavelengthToRgb(nm)
  const hex = rgbToHex(spectral)
  const match = picked ? closestSpectralWavelength(hexToRgb(picked) ?? spectral) : null

  function chooseNm(next: number) {
    setNm(next)
    setPicked(null)
  }

  function adopt() {
    setPrimary(tone.targetHz, nearest.label)
  }

  return (
    <div className="view" data-view="light">
      <header className="view-head">
        <div className="kicker">02 — light to sound</div>
        <h1>A color, halved by octaves, becomes a tone.</h1>
        <p className="lede">
          Pick a wavelength. The lab divides that light frequency by powers of two until it falls into one musical octave, then names the nearest note and the cents left over.
        </p>
      </header>

      <div className="hero-grid">
        <Panel kicker="Source" title="Wavelength">
          <label className="field">
            <span className="field-label">{nm.toFixed(0)} nm · {spectralName(nm)}</span>
            <input
              className="spectrum-range"
              data-testid="wavelength-slider"
              type="range"
              min={380}
              max={750}
              step={1}
              value={nm}
              aria-label="Wavelength in nanometres"
              onChange={(event) => chooseNm(Number(event.target.value))}
            />
          </label>
          <div className="named-row">
            {NAMED_COLORS.map((color) => {
              const swatch = rgbToHex(wavelengthToRgb(color.nm))
              return (
                <button
                  key={color.name}
                  type="button"
                  className={nm === color.nm && !picked ? 'named active' : 'named'}
                  data-testid={color.name === 'Red' ? 'named-red' : undefined}
                  onClick={() => chooseNm(color.nm)}
                >
                  <span className="named-dot" style={{ background: swatch }} />
                  {color.name}
                  <small>{color.nm}</small>
                </button>
              )
            })}
          </div>
          <label className="field picker-field">
            <span className="field-label">Any color, matched to the nearest wavelength</span>
            <input
              data-testid="color-picker"
              type="color"
              value={picked ?? hex}
              aria-label="Color picker"
              onChange={(event) => {
                const rgb = hexToRgb(event.target.value)
                if (!rgb) return
                const found = closestSpectralWavelength(rgb)
                setNm(found.nm)
                setPicked(found.faithful ? null : event.target.value)
              }}
            />
          </label>
          {match && !match.faithful && (
            <p className="warn">
              That color is not a single wavelength (distance {match.distance.toFixed(0)}). The tone uses the nearest spectral hue, {match.nm} nm.
            </p>
          )}
          <div className="field">
            <span className="field-label">Fold into octave</span>
            <div className="chips">
              {[2, 3, 4, 5, 6].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={octave === value ? 'chip active' : 'chip'}
                  onClick={() => setOctave(value)}
                >
                  C{value}
                </button>
              ))}
            </div>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              data-testid="play-color"
              onClick={() => {
                adopt()
                void engine.playTone('color', tone.targetHz, { duration: 1.8 }).then(() => {
                  setLiveAnalyser(engine.getAnalyser())
                })
              }}
            >
              Play this color
            </button>
            <button type="button" className="btn" onClick={adopt}>
              Use in the lab
            </button>
          </div>
        </Panel>

        <Panel kicker="Audible" title={spectralName(nm)} className="hero-panel">
          <Orb rgb={spectral} title={prettifyNote(nearest.sharpLabel)} caption={describeCents(nearest.cents)} />
          <p className="big-note" data-testid="result-note">
            {prettifyNote(nearest.sharpLabel)}
          </p>
          {nearest.sharpLabel !== nearest.flatLabel && (
            <p className="enharmonic">enharmonic {prettifyNote(nearest.flatLabel)}</p>
          )}
          <p className="cents-read" data-testid="result-cents">
            {describeCents(nearest.cents)} of {formatHz(nearest.frequency)}
          </p>
          <div className="stats" aria-live="polite">
            <Stat label="Wavelength" value={`${nm.toFixed(1)} nm`} />
            <Stat label="Light frequency" value={formatHz(nmToHz(nm))} />
            <Stat label="Octaves down" value={String(Math.abs(tone.octaves))} sub={`into octave ${octave}`} />
            <Stat label="Tone" value={formatHz(tone.targetHz)} testId="stat-hz" />
            <Stat label="Nearest note" value={prettifyNote(nearest.sharpLabel)} testId="stat-note" />
            <Stat label="Cents" value={describeCents(nearest.cents)} testId="result-cents-stat" />
          </div>
        </Panel>
      </div>

      <SpectrumBar nm={nm} />
      <OctaveLadder
        fromLabel="light"
        fromHz={formatHz(nmToHz(nm))}
        octaves={tone.octaves}
        toLabel="sound"
        toHz={formatHz(tone.targetHz)}
        extra={prettifyNote(nearest.sharpLabel)}
        clamped={tone.clamped}
      />

      <div className="viz-grid">
        <figure className="canvas-frame">
          <figcaption>Waveform of the tone</figcaption>
          <Waveform frequencies={[tone.targetHz]} color={hex} analyser={liveAnalyser} live />
        </figure>
        <figure className="canvas-frame">
          <figcaption>Spectrum</figcaption>
          <Spectrum frequencies={[tone.targetHz]} analyser={liveAnalyser} live />
        </figure>
      </div>
    </div>
  )
}
