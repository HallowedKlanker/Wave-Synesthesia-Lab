import { useEffect, useState } from 'react'
import { Stat } from '../components/ui'
import { pitchColor } from '../lib/colorAggregate'
import { rgbCss } from '../lib/color'
import { schumannModel, type SchumannReading } from '../lib/bands'
import { formatHz } from '../lib/notes'
import { useLab } from '../state/LabContext'

export function Schumann() {
  const { engine, setLiveNotes } = useLab()
  const [rows, setRows] = useState<SchumannReading[]>(() => schumannModel(Date.now() / 1000))

  useEffect(() => {
    const id = window.setInterval(() => setRows(schumannModel(Date.now() / 1000)), 400)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="view" data-view="schumann">
      <header className="view-head">
        <div className="kicker">Schumann resonance</div>
        <h1>A model of the cavity, not a feed.</h1>
        <p className="lede">
          The Earth–ionosphere cavity has a fundamental near 7.83 Hz and a stack of overtones. Those frequencies are the textbook modes. The moving bars are a slow function of the clock: a daily swell plus a flutter. They are not readings from a magnetometer. This page does not contact a live source, and it does not invent one.
        </p>
      </header>
      <div className="monitor" data-testid="schumann-monitor">
        {rows.map((row) => {
          const color = pitchColor(row.hz)
          return (
            <button
              key={row.name}
              type="button"
              className="monitor-row"
              onClick={() => {
                setLiveNotes([{ frequency: row.audibleHz, velocity: row.amplitude }])
                void engine.playTone(`schumann-${row.name}`, row.audibleHz, {
                  duration: 1.4,
                  gain: 0.12 + row.amplitude * 0.12,
                })
              }}
            >
              <span>{row.name}</span>
              <strong>{row.hz.toFixed(2)} Hz</strong>
              <span className="monitor-bar">
                <i style={{ width: `${row.amplitude * 100}%`, background: rgbCss(color) }} />
              </span>
              <em>
                +{row.audibleOctaves} oct → {formatHz(row.audibleHz)} · {row.light.wavelengthNm.toFixed(0)} nm
              </em>
            </button>
          )
        })}
      </div>
      <div className="stats">
        <Stat label="What this is" value="Simulation" sub="clock model, not live data" />
        <Stat label="Fundamental" value="7.83 Hz" sub="heard after octave shifts" />
        <Stat label="Color" value="Octave map" sub="same map as a musical note" />
      </div>
    </div>
  )
}
