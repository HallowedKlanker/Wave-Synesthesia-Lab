import { useEffect, useState } from 'react'
import { Piano } from '../components/Piano'
import { Panel, Stat } from '../components/ui'
import { OctaveLadder, Orb, Spectrum, SpectrumBar, Waveform } from '../components/viz'
import type { PianoKey } from '../lib/notes'
import {
  describeCents,
  formatHz,
  frequencyToNearestNote,
  noteToFrequency,
  parseNote,
  prettifyNote,
} from '../lib/notes'
import { rgbToHex, spectralName, wavelengthToRgb } from '../lib/color'
import { soundToLight } from '../lib/spectrum'
import { detectPitch } from '../lib/pitch'
import { useLab } from '../state/LabContext'

const EXAMPLES = ['A4', 'C#4', 'F#5', 'C4', 'E5']

export function SoundToLight() {
  const { primary, setPrimary, engine, stopToken } = useLab()
  const [noteText, setNoteText] = useState(primary.label)
  const [freqText, setFreqText] = useState(primary.frequency.toFixed(2))
  const [error, setError] = useState<string | null>(null)
  const [listening, setListening] = useState(false)
  const [micAnalyser, setMicAnalyser] = useState<AnalyserNode | null>(null)
  const [micStatus, setMicStatus] = useState<string | null>(null)
  const [liveAnalyser, setLiveAnalyser] = useState<AnalyserNode | null>(null)

  function apply(frequency: number, label?: string) {
    const nearest = frequencyToNearestNote(frequency)
    const name = label ?? nearest.label
    setNoteText(name)
    setFreqText(frequency >= 100 ? frequency.toFixed(2) : frequency.toFixed(3))
    setError(null)
    setPrimary(frequency, name)
  }

  useEffect(() => {
    setListening(false)
    setMicAnalyser(null)
    setMicStatus(null)
  }, [stopToken])

  useEffect(() => {
    return () => {
      engine.stopMic()
    }
  }, [engine])

  useEffect(() => {
    if (!listening || !micAnalyser) return
    let frame = 0
    let last = 0
    let lastHz = 0
    const buffer = new Float32Array(micAnalyser.fftSize)
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - last < 140) return
      last = now
      micAnalyser.getFloatTimeDomainData(buffer)
      const hz = detectPitch(buffer, micAnalyser.context.sampleRate)
      if (!hz) {
        setMicStatus('Listening… no stable pitch yet')
        return
      }
      if (Math.abs(hz - lastHz) < 0.4) return
      lastHz = hz
      const nearest = frequencyToNearestNote(hz)
      setMicStatus(`${prettifyNote(nearest.label)} · ${describeCents(nearest.cents)}`)
      apply(hz, nearest.label)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // apply is recreated each render; the loop should keep the latest setter via closure restart when listening flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, micAnalyser])

  const light = soundToLight(primary.frequency)
  const rgb = wavelengthToRgb(light.wavelengthNm)
  const nearest = frequencyToNearestNote(primary.frequency)
  const activeMidi = nearest.midi >= 48 && nearest.midi <= 72 ? [nearest.midi] : []

  async function toggleMic() {
    if (listening) {
      engine.stopMic()
      setListening(false)
      setMicAnalyser(null)
      setMicStatus(null)
      return
    }
    try {
      const analyser = await engine.startMic()
      setMicAnalyser(analyser)
      setLiveAnalyser(analyser)
      setListening(true)
      setMicStatus('Listening…')
      setError(null)
    } catch {
      setError('Microphone permission was blocked. You can still play the keyboard.')
      setListening(false)
    }
  }

  function commitNote() {
    const parsed = parseNote(noteText)
    if (!parsed) {
      setError('Use a note like C#4, Db3, or F#5.')
      return
    }
    apply(parsed.frequency, parsed.label)
  }

  function commitFreq() {
    const frequency = Number(freqText)
    if (!(frequency > 0) || frequency > 40000) {
      setError('Enter a frequency between 1 Hz and 40 kHz.')
      return
    }
    apply(frequency)
  }

  return (
    <div className="view" data-view="sound">
      <header className="view-head">
        <div className="kicker">01 — sound to light</div>
        <h1>A note, lifted by octaves, becomes a color.</h1>
        <p className="lede">
          Pick a pitch. The lab multiplies its frequency by powers of two until it sits in the visible band, about 400–790 THz, then paints that wavelength.
        </p>
      </header>

      <div className="hero-grid">
        <Panel kicker="Source" title="Pitch">
          <div className="field-row">
            <label className="field">
              <span className="field-label">Note</span>
              <input
                data-testid="note-input"
                value={noteText}
                spellCheck={false}
                onChange={(event) => setNoteText(event.target.value)}
                onBlur={commitNote}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitNote()
                }}
                aria-label="Note name"
              />
            </label>
            <label className="field">
              <span className="field-label">Frequency, Hz</span>
              <input
                data-testid="freq-input"
                value={freqText}
                inputMode="decimal"
                onChange={(event) => setFreqText(event.target.value)}
                onBlur={commitFreq}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitFreq()
                }}
                aria-label="Frequency in hertz"
              />
            </label>
          </div>
          <div className="chips">
            {EXAMPLES.map((name) => (
              <button
                key={name}
                type="button"
                className={primary.label === name ? 'chip active' : 'chip'}
                onClick={() => apply(noteToFrequency(name), name)}
              >
                {prettifyNote(name)}
              </button>
            ))}
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              data-testid="play-tone"
              onClick={() => {
                void engine.playTone('primary', primary.frequency, { duration: 1.6 }).then(() => {
                  setLiveAnalyser(engine.getAnalyser())
                })
              }}
            >
              Play tone
            </button>
            <button type="button" className={listening ? 'btn btn-primary' : 'btn'} data-testid="mic-toggle" onClick={() => void toggleMic()}>
              {listening ? 'Stop microphone' : 'Use microphone'}
            </button>
          </div>
          {micStatus && <p className="hint">{micStatus}</p>}
          {error && <p className="error">{error}</p>}
          <p className="formula">
            f<sub>light</sub> = {primary.frequency.toFixed(2)} × 2<sup>{light.octaves}</sup>
            {light.clamped ? ' , then pinned' : ''} = {formatHz(light.targetHz)}
          </p>
        </Panel>

        <Panel kicker="Visible band" title={spectralName(light.wavelengthNm)} className="hero-panel">
          <Orb rgb={rgb} title={prettifyNote(nearest.sharpLabel)} caption={describeCents(nearest.cents)} />
          {nearest.sharpLabel !== nearest.flatLabel && (
            <p className="enharmonic">
              also {prettifyNote(nearest.flatLabel)}
            </p>
          )}
          <div className="stats" aria-live="polite">
            <Stat label="Heard as" value={prettifyNote(nearest.sharpLabel)} sub={describeCents(nearest.cents)} testId="stat-note" />
            <Stat label="Frequency" value={formatHz(primary.frequency)} sub={`equal temperament ${formatHz(nearest.frequency)}`} testId="stat-hz" />
            <Stat label="Octaves shifted" value={`${light.octaves >= 0 ? '+' : ''}${light.octaves}`} sub={light.clamped ? 'pinned to the edge' : 'exact powers of two'} testId="stat-octaves" />
            <Stat label="Light frequency" value={formatHz(light.targetHz)} testId="stat-thz" />
            <Stat label="Wavelength" value={`${light.wavelengthNm.toFixed(1)} nm`} sub={rgbToHex(rgb)} testId="stat-nm" />
            <Stat label="Hue" value={spectralName(light.wavelengthNm)} sub="sRGB approximation" />
          </div>
        </Panel>
      </div>

      <SpectrumBar nm={light.wavelengthNm} />
      <OctaveLadder
        fromLabel="sound"
        fromHz={formatHz(primary.frequency)}
        octaves={light.octaves}
        toLabel="light"
        toHz={formatHz(light.targetHz)}
        extra={`${light.wavelengthNm.toFixed(1)} nm`}
        clamped={light.clamped}
      />
      {light.clamped && (
        <p className="warn">
          This pitch falls in the narrow crack between the red and violet edges. The visible window is a little short of one octave, so the color is pinned to the nearer edge.
        </p>
      )}

      <Piano
        activeMidis={activeMidi}
        onAttack={(key: PianoKey) => {
          apply(key.frequency, key.name)
          void engine.playTone('piano', key.frequency).then(() => setLiveAnalyser(engine.getAnalyser()))
        }}
        onRelease={() => engine.stopTone('piano')}
      />

      <div className="viz-grid">
        <figure className="canvas-frame">
          <figcaption>Waveform</figcaption>
          <Waveform frequencies={[primary.frequency]} color={rgbToHex(rgb)} analyser={liveAnalyser} live />
        </figure>
        <figure className="canvas-frame">
          <figcaption>Spectrum</figcaption>
          <Spectrum frequencies={[primary.frequency]} analyser={liveAnalyser} live />
        </figure>
      </div>
    </div>
  )
}
