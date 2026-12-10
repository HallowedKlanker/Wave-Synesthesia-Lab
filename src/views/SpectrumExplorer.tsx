import { useMemo, useState } from 'react'
import { Panel, Stat } from '../components/ui'
import { describeAnyWave, SPECTRUM_PRESETS, wavelengthInputToHz } from '../lib/bands'
import { rgbCss } from '../lib/color'
import { pitchColor } from '../lib/colorAggregate'
import { formatHz, frequencyToNearestNote, prettifyNote } from '../lib/notes'
import { useLab } from '../state/LabContext'

export function SpectrumExplorer() {
  const { engine, setLiveNotes, setPrimary } = useLab()
  const [hzText, setHzText] = useState('2.45e9')
  const [waveText, setWaveText] = useState('650')
  const [unit, setUnit] = useState<'nm' | 'um' | 'm'>('nm')
  const [active, setActive] = useState(SPECTRUM_PRESETS.find((item) => item.name === 'Wi-Fi 2.4 GHz')?.hz ?? 2.45e9)

  const wave = useMemo(() => describeAnyWave(active), [active])
  const color = pitchColor(active)
  const nearest = frequencyToNearestNote(wave.audible.targetHz)

  function play() {
    setPrimary(wave.audible.targetHz, nearest.label)
    setLiveNotes([{ frequency: wave.audible.targetHz, velocity: 0.8 }])
    void engine.playTone('spectrum', wave.audible.targetHz, { duration: 1.3 })
  }

  const rulerMin = 0
  const rulerMax = 22
  const mark = (hz: number) => ((Math.log10(Math.max(hz, 1)) - rulerMin) / (rulerMax - rulerMin)) * 100

  return (
    <div className="view" data-view="spectrum">
      <header className="view-head">
        <div className="kicker">Any wave</div>
        <h1>From a whisper of hertz to gamma rays.</h1>
        <p className="lede">
          Type a frequency or a wavelength, or pick a band. The lab shifts it by octaves until it sits in the visible window, and again until it sits in one audible octave. Radio is not light, and an X-ray is not a tone. The count of octaves is the whole claim.
        </p>
      </header>
      <div className="chips">
        {SPECTRUM_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className={active === preset.hz ? 'chip active' : 'chip'}
            onClick={() => setActive(preset.hz)}
          >
            {preset.name}
          </button>
        ))}
      </div>
      <div className="field-row">
        <label className="field">
          <span className="field-label">Frequency, Hz</span>
          <input
            value={hzText}
            onChange={(event) => setHzText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                const value = Number(hzText)
                if (value > 0) setActive(value)
              }
            }}
          />
        </label>
        <label className="field">
          <span className="field-label">Wavelength</span>
          <input
            value={waveText}
            onChange={(event) => setWaveText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                const value = Number(waveText)
                if (value > 0) setActive(wavelengthInputToHz(value, unit))
              }
            }}
          />
        </label>
        <div className="chips">
          {(['nm', 'um', 'm'] as const).map((item) => (
            <button key={item} type="button" className={unit === item ? 'chip active' : 'chip'} onClick={() => setUnit(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="spectrum-ruler" data-testid="spectrum-ruler">
        <i style={{ left: `${mark(active)}%`, background: rgbCss(color) }} />
        <span style={{ left: '2%' }}>1 Hz</span>
        <span style={{ left: '28%' }}>audio / radio</span>
        <span style={{ left: '62%' }}>light</span>
        <span style={{ left: '86%' }}>X / γ</span>
      </div>
      <div className="hero-grid">
        <Panel kicker="This wave" title={formatHz(active)}>
          <div className="orb" style={{ background: rgbCss(color), width: 120, height: 120 }} />
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={play}>
              Play the audible octave
            </button>
          </div>
        </Panel>
        <div className="stats">
          <Stat label="Input" value={formatHz(active)} />
          <Stat label="To light" value={`${wave.light.octaves > 0 ? '+' : ''}${wave.light.octaves} oct`} sub={formatHz(wave.light.targetHz)} />
          <Stat label="Wavelength" value={`${wave.light.wavelengthNm.toFixed(1)} nm`} />
          <Stat label="To sound" value={`${wave.audible.octaves > 0 ? '+' : ''}${wave.audible.octaves} oct`} sub={formatHz(wave.audible.targetHz)} />
          <Stat label="Nearest note" value={prettifyNote(nearest.label)} />
          <Stat label="Edge" value={wave.light.clamped ? 'pinned' : 'exact'} />
        </div>
      </div>
    </div>
  )
}
