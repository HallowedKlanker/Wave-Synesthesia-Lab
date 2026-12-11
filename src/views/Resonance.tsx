import { useMemo, useState } from 'react'
import { ChladniPlate } from '../components/ChladniPlate'
import { Lissajous } from '../components/Lissajous'
import { ChordColor } from '../components/ChordColor'
import { Piano } from '../components/Piano'
import { Panel, Stat } from '../components/ui'
import { Orb, Spectrum, Waveform } from '../components/viz'
import { blendLinear, rgbToHex, wavelengthToRgb } from '../lib/color'
import {
  chordConsonance,
  consonanceWord,
  describeInterval,
  modeNumbers,
} from '../lib/consonance'
import { formatHz, frequencyToNearestNote, noteToFrequency, prettifyNote, type PianoKey } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import { useLab, type Tone } from '../state/LabContext'

function tone(label: string, frequency: number): Tone {
  return { id: `${label}@${frequency.toFixed(3)}`, frequency, label }
}

function named(label: string): Tone {
  return tone(label, noteToFrequency(label))
}

const PRESETS: { name: string; tones: Tone[] }[] = [
  { name: 'A major', tones: [named('A3'), named('C#4'), named('E4')] },
  { name: 'Just fifth', tones: [tone('A3', 220), tone('E4 just', 330)] },
  { name: 'Beating', tones: [tone('A4', 440), tone('442 Hz', 442)] },
  { name: 'Tritone', tones: [named('C4'), named('F#4')] },
  { name: 'Cluster', tones: [named('C4'), named('C#4'), named('D4')] },
]

export function Resonance() {
  const { chord, setChord, engine } = useLab()
  const [pairA, setPairA] = useState(0)
  const [pairB, setPairB] = useState(1)
  const [liveAnalyser, setLiveAnalyser] = useState<AnalyserNode | null>(null)

  const colors = chord.map((item) => wavelengthToRgb(soundToLight(item.frequency).wavelengthNm))
  const blend = blendLinear(colors)
  const score = chordConsonance(chord.map((item) => item.frequency))
  const pairs = useMemo(() => {
    const rows = []
    for (let i = 0; i < chord.length; i++) {
      for (let j = i + 1; j < chord.length; j++) {
        rows.push({ i, j, interval: describeInterval(chord[i].frequency, chord[j].frequency) })
      }
    }
    return rows
  }, [chord])

  const a = Math.min(pairA, Math.max(0, chord.length - 1))
  const b = Math.min(pairB, Math.max(0, chord.length - 1))
  const left = chord[a]
  const right = chord[b] && b !== a ? chord[b] : chord.find((_, index) => index !== a)
  const modes = left && right ? modeNumbers(left.frequency, right.frequency) : { n: 2, m: 1 }
  const activeMidis = chord
    .map((item) => frequencyToNearestNote(item.frequency))
    .filter((note) => Math.abs(note.cents) < 15)
    .map((note) => note.midi)

  function toggle(key: PianoKey) {
    const existing = chord.find((item) => Math.abs(item.frequency - key.frequency) < 0.05)
    if (existing) {
      setChord(chord.filter((item) => item !== existing))
      return
    }
    if (chord.length >= 6) return
    setChord([...chord, tone(key.name, key.frequency)])
  }

  return (
    <div className="view" data-view="resonance">
      <header className="view-head">
        <div className="kicker">03 — resonance</div>
        <h1>Notes interfere. So do their colors.</h1>
        <p className="lede">
          Stack pitches and watch the sum. Small-integer ratios line their harmonics up. The plate and the Lissajous figure are drawn from the same pair.
        </p>
      </header>

      <div className="chips">
        {PRESETS.map((preset) => (
          <button key={preset.name} type="button" className="chip" onClick={() => setChord(preset.tones)}>
            {preset.name}
          </button>
        ))}
        <button type="button" className="chip" onClick={() => setChord([])}>
          Clear
        </button>
      </div>

      <div className="hero-grid">
        <Panel kicker="Chord" title={`${chord.length} ${chord.length === 1 ? 'tone' : 'tones'}`}>
          <div className="tone-list">
            {chord.length === 0 && <p className="hint">Add notes from the keyboard. Up to six.</p>}
            {chord.map((item) => {
              const color = rgbToHex(wavelengthToRgb(soundToLight(item.frequency).wavelengthNm))
              return (
                <button
                  key={item.id}
                  type="button"
                  className="tone-pill"
                  onClick={() => setChord(chord.filter((other) => other.id !== item.id))}
                >
                  <span className="named-dot" style={{ background: color }} />
                  <span>{prettifyNote(item.label)}</span>
                  <small>{formatHz(item.frequency)}</small>
                  <span className="chip-x" aria-hidden="true">
                    ×
                  </span>
                </button>
              )
            })}
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={chord.length === 0}
              onClick={() => {
                void engine.playChord(chord.map((item) => item.frequency), 2.2).then(() => {
                  setLiveAnalyser(engine.getAnalyser())
                })
              }}
            >
              Play chord
            </button>
          </div>
          <p className="formula">s(t) = Σ sin(2π f t)</p>
        </Panel>

        <Panel kicker="Mixture" title={consonanceWord(score)} className="hero-panel">
          <div data-testid="chord-blend">
            <Orb rgb={blend} title={consonanceWord(score)} caption="linear-light average of the mapped colors" />
          </div>
          <div className="stats">
            <Stat label="Consonance" value={score.toFixed(2)} sub={consonanceWord(score)} />
            <Stat label="Voices" value={String(chord.length)} />
            <Stat label="Blend" value={rgbToHex(blend)} />
          </div>
          <div className="meter" aria-hidden="true">
            <div className="meter-fill" style={{ width: `${Math.round(score * 100)}%`, background: rgbToHex(blend) }} />
          </div>
        </Panel>
      </div>

      <ChordColor sources={chord.map((item) => ({ frequency: item.frequency, label: item.label }))} />
      <Piano
        activeMidis={activeMidis}
        onAttack={(key) => {
          toggle(key)
          void engine.playTone(`piano-${key.midi}`, key.frequency).then(() => setLiveAnalyser(engine.getAnalyser()))
        }}
        onRelease={(key) => engine.stopTone(`piano-${key.midi}`)}
      />

      <figure className="canvas-frame wide">
        <figcaption>Superposition</figcaption>
        <Waveform
          frequencies={chord.map((item) => item.frequency)}
          color={rgbToHex(blend)}
          analyser={liveAnalyser}
          live
        />
      </figure>

      {pairs.length > 0 && (
        <Panel kicker="Intervals" title="Ratios, cents, and beats">
          <div className="table-wrap">
            <table className="pair-table">
              <thead>
                <tr>
                  <th>Pair</th>
                  <th>Ratio</th>
                  <th>Interval</th>
                  <th>Error</th>
                  <th>Difference</th>
                  <th>Closest harmonics</th>
                </tr>
              </thead>
              <tbody>
                {pairs.map((row) => (
                  <tr key={`${row.i}-${row.j}`}>
                    <td>
                      {prettifyNote(chord[row.i].label)} + {prettifyNote(chord[row.j].label)}
                    </td>
                    <td>
                      {row.interval.numerator} : {row.interval.denominator}
                    </td>
                    <td>{row.interval.name}</td>
                    <td>
                      {row.interval.errorCents >= 0 ? '+' : ''}
                      {row.interval.errorCents.toFixed(1)}¢
                    </td>
                    <td>
                      {formatHz(row.interval.differenceHz)}
                      {row.interval.differenceHz < 25 ? ' · beats' : ''}
                    </td>
                    <td>
                      {row.interval.coincidence.harmonicLow}× / {row.interval.coincidence.harmonicHigh}×,{' '}
                      {row.interval.coincidence.beatHz < 0.05
                        ? 'coincident'
                        : `${row.interval.coincidence.beatHz.toFixed(2)} Hz apart`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {left && right && (
        <div className="split">
          <Panel
            kicker="Two frequencies"
            title={`${modes.n} : ${modes.m}`}
          >
            <div className="field-row">
              <label className="field">
                <span className="field-label">Horizontal</span>
                <select value={a} onChange={(event) => setPairA(Number(event.target.value))}>
                  {chord.map((item, index) => (
                    <option key={item.id} value={index}>
                      {prettifyNote(item.label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Vertical</span>
                <select
                  value={chord.indexOf(right)}
                  onChange={(event) => setPairB(Number(event.target.value))}
                >
                  {chord.map((item, index) => (
                    <option key={item.id} value={index}>
                      {prettifyNote(item.label)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="hint">
              Lissajous uses x = sin(2π f₁ t + φ), y = sin(2π f₂ t). The plate uses Chladni’s square mode cos(nπx)cos(mπy) − cos(mπx)cos(nπy), with n and m from the reduced ratio. Bright sand gathers on the nodal lines.
            </p>
          </Panel>
          <div className="split">
            <Lissajous
              f1={left.frequency}
              f2={right.frequency}
              color1={rgbToHex(wavelengthToRgb(soundToLight(left.frequency).wavelengthNm))}
              color2={rgbToHex(wavelengthToRgb(soundToLight(right.frequency).wavelengthNm))}
            />
            <ChladniPlate n={modes.n} m={modes.m} color={rgbToHex(blend)} />
          </div>
        </div>
      )}

      <figure className="canvas-frame">
        <figcaption>Spectrum of the chord</figcaption>
        <Spectrum frequencies={chord.map((item) => item.frequency)} analyser={liveAnalyser} live />
      </figure>
    </div>
  )
}
