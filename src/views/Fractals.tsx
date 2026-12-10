import { useMemo, useState } from 'react'
import { LiveField } from '../components/LiveField'
import { Piano } from '../components/Piano'
import { driveFromOctaves } from '../lib/fractalDrive'
import { escapeAlongRow } from '../lib/fractal'
import { melodyFromEscape, normalizePeak } from '../lib/sonify'
import { soundToLight } from '../lib/spectrum'
import { useLab } from '../state/LabContext'
import type { PianoKey } from '../lib/notes'

export function Fractals() {
  const { primary, chord, liveNotes, engine, setPrimary, setLiveNotes } = useLab()
  const [julia, setJulia] = useState(true)
  const [follow, setFollow] = useState<'live' | 'chord' | 'note'>('live')
  const notes = useMemo(() => {
    if (follow === 'chord') return chord.map((tone) => ({ frequency: tone.frequency, velocity: 0.8 }))
    if (follow === 'note') return [{ frequency: primary.frequency, velocity: 0.8 }]
    if (liveNotes.length > 0) return liveNotes
    return [{ frequency: primary.frequency, velocity: 0.8 }]
  }, [chord, follow, liveNotes, primary.frequency])
  const octaves = soundToLight(notes[0]?.frequency || 440).octaves
  const drive = driveFromOctaves(octaves)

  async function sonify() {
    const values = escapeAlongRow(72, drive.iterations, julia ? 0 : -0.6, 0, drive.zoom, null)
    const samples = normalizePeak(melodyFromEscape(values, notes[0]?.frequency || 440, 22050, 0.08))
    await engine.playSamples(samples, 22050)
  }

  return (
    <div className="view" data-view="fractal">
      <header className="view-head">
        <div className="kicker">Living fractal</div>
        <h1>The set moves with the note.</h1>
        <p className="lede">
          Colors come from the notes being played. The octave count that lifts those notes into visible light sets the iteration depth, the power of z, and the zoom. Forty octaves is the ordinary quadratic map. A chord blends the Julia constant and the palette.
        </p>
      </header>
      <div className="chips">
        <button type="button" className={julia ? 'chip active' : 'chip'} onClick={() => setJulia(true)}>
          Julia
        </button>
        <button type="button" className={!julia ? 'chip active' : 'chip'} onClick={() => setJulia(false)}>
          Mandelbrot
        </button>
        <button type="button" className={follow === 'live' ? 'chip active' : 'chip'} onClick={() => setFollow('live')}>
          Follow what is playing
        </button>
        <button type="button" className={follow === 'note' ? 'chip active' : 'chip'} onClick={() => setFollow('note')}>
          Current note
        </button>
        <button type="button" className={follow === 'chord' ? 'chip active' : 'chip'} onClick={() => setFollow('chord')}>
          Chord
        </button>
        <button type="button" className="btn" onClick={() => void sonify()}>
          Sonify a path
        </button>
      </div>
      <p className="formula" data-testid="fractal-readout">
        {octaves} octaves → {drive.iterations} iterations, power {drive.power.toFixed(2)}, zoom {drive.zoom.toFixed(2)}
      </p>
      <div className="canvas-frame fractal">
        <LiveField notes={notes} julia={julia} />
      </div>
      <Piano
        activeMidis={[]}
        onAttack={(key: PianoKey) => {
          setPrimary(key.frequency, key.name)
          setLiveNotes([{ frequency: key.frequency, velocity: 0.85 }])
          void engine.playTone('piano', key.frequency)
        }}
        onRelease={() => {
          engine.stopTone('piano')
          setLiveNotes([])
        }}
      />
    </div>
  )
}
