import { useEffect, useMemo, useRef, useState } from 'react'
import { SYNTH_PRESETS, Synth, type SynthSettings } from '../audio/synth'
import { ChordColor, type ColorSource } from '../components/ChordColor'
import { Piano, type KeyExpression } from '../components/Piano'
import { SynthPanel } from '../components/SynthPanel'
import { Panel, Stat } from '../components/ui'
import { OctaveLadder, Orb, Spectrum, SpectrumBar, Waveform } from '../components/viz'
import type { PianoKey } from '../lib/notes'
import {
  describeCents,
  formatHz,
  frequencyToMidi,
  frequencyToNearestNote,
  noteToFrequency,
  parseNote,
  prettifyNote,
} from '../lib/notes'
import { rgbToHex, spectralName, wavelengthToRgb } from '../lib/color'
import { soundToLight } from '../lib/spectrum'
import { detectNotePitches } from '../lib/pitch'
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
  const [held, setHeld] = useState<{ midi: number; frequency: number; label: string }[]>([])
  const [micNotes, setMicNotes] = useState<number[]>([])
  const [synthSettings, setSynthSettings] = useState<SynthSettings>(() => ({
    ...SYNTH_PRESETS[0].settings,
    morph: Math.min(1, Math.max(0, (frequencyToMidi(primary.frequency) - 48) / 36)),
  }))
  const synth = useRef<Synth | null>(null)
  if (!synth.current) synth.current = new Synth(engine)
  useEffect(() => {
    synth.current?.set(synthSettings)
    // Apply the opening preset once. Later edits go through onChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    setNoteText(primary.label)
    setFreqText(primary.frequency >= 100 ? primary.frequency.toFixed(2) : primary.frequency.toFixed(3))
  }, [primary.label, primary.frequency])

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
    setMicNotes([])
    synth.current?.stopAll()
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
      const notes = detectNotePitches(buffer, micAnalyser.context.sampleRate)
      setMicNotes(notes)
      const hz = notes[0]
      if (!hz) {
        setMicStatus('Listening… no stable pitch yet')
        return
      }
      if (Math.abs(hz - lastHz) < 0.4) return
      lastHz = hz
      const nearest = frequencyToNearestNote(hz)
      const extra = notes.length > 1 ? ` · ${notes.length} pitches` : ''
      setMicStatus(`${prettifyNote(nearest.label)} · ${describeCents(nearest.cents)}${extra}`)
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
  const heldMidis = held.map((note) => note.midi)
  const micMidis = micNotes
    .map((hz) => frequencyToNearestNote(hz).midi)
    .filter((midi) => midi >= 36 && midi <= 84)
  const activeMidi = [...new Set([...heldMidis, ...micMidis])]
  const colorSources: ColorSource[] = useMemo(() => {
    const fromKeys = held.map((note) => ({ frequency: note.frequency, label: note.label }))
    const fromMic = micNotes.map((hz) => ({ frequency: hz, label: prettifyNote(frequencyToNearestNote(hz).label) }))
    return [...fromKeys, ...fromMic]
  }, [held, micNotes])

  async function toggleMic() {
    if (listening) {
      engine.stopMic()
      setListening(false)
      setMicAnalyser(null)
      setMicStatus(null)
      setMicNotes([])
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
      setError('Microphone permission was blocked. Allow it from the lock icon in the address bar, or keep playing the keyboard. Nothing is uploaded.')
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
    <div className="view view-sound" data-view="sound">
      <header className="view-head compact sound-top">
        <div>
          <div className="kicker">01 — sound to light</div>
          <h1>Tap a key. See its color.</h1>
          <p className="lede">Keyboard first. Drag the scratch pad under the wave to glide a pitch and its color.</p>
        </div>
        <div className="now-chip" style={{ background: rgbToHex(rgb) }}>
          <strong>{prettifyNote(nearest.sharpLabel)}</strong>
          <span>{light.wavelengthNm.toFixed(0)} nm</span>
        </div>
      </header>

      <div className="sound-stage">
        <div className="sound-play">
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
            <button
              type="button"
              className={listening ? 'btn btn-primary' : 'btn'}
              data-testid="mic-toggle"
              title="The microphone stays in this browser. Nothing is recorded or uploaded."
              onClick={() => void toggleMic()}
            >
              {listening ? 'Stop microphone' : 'Use microphone'}
            </button>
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
          {micStatus && <p className="hint">{micStatus}</p>}
          {error && <p className="error">{error}</p>}
          <div data-testid="keyboard-stage">
            <Piano
              activeMidis={activeMidi}
              onAttack={(key: PianoKey, expression: KeyExpression) => {
                apply(key.frequency, key.name)
                setHeld((current) =>
                  current.some((note) => note.midi === key.midi)
                    ? current
                    : [...current, { midi: key.midi, frequency: key.frequency, label: key.name }],
                )
                void synth.current?.noteOn(key.midi, key.frequency, expression.timbre).then(() => setLiveAnalyser(engine.getAnalyser()))
              }}
              onExpression={(key, expression) => {
                synth.current?.express(key.midi, expression.bendCents, expression.timbre)
              }}
              onRelease={(key) => {
                setHeld((current) => current.filter((note) => note.midi !== key.midi))
                synth.current?.noteOff(key.midi)
              }}
            />
          </div>
        </div>
        <div className="sound-waves">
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

      <SynthPanel
        settings={synthSettings}
        onChange={(partial) => {
          setSynthSettings((current) => {
            const next = { ...current, ...partial }
            synth.current?.set(next)
            return next
          })
        }}
      />

      <ChordColor sources={colorSources} />

      <details className="fold">
        <summary>How this note becomes a color</summary>
        <p className="lede">
          The lab multiplies the pitch by powers of two until it sits in the visible band, about 400–790 THz, then paints that wavelength.
        </p>
        <p className="formula">
          f<sub>light</sub> = {primary.frequency.toFixed(2)} × 2<sup>{light.octaves}</sup>
          {light.clamped ? ' , then pinned' : ''} = {formatHz(light.targetHz)}
        </p>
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
        <Panel kicker="Visible band" title={spectralName(light.wavelengthNm)}>
          <Orb rgb={rgb} title={prettifyNote(nearest.sharpLabel)} caption={describeCents(nearest.cents)} />
          {nearest.sharpLabel !== nearest.flatLabel && <p className="enharmonic">also {prettifyNote(nearest.flatLabel)}</p>}
          <div className="stats" aria-live="polite">
            <Stat label="Heard as" value={prettifyNote(nearest.sharpLabel)} sub={describeCents(nearest.cents)} testId="stat-note" />
            <Stat label="Frequency" value={formatHz(primary.frequency)} sub={`equal temperament ${formatHz(nearest.frequency)}`} testId="stat-hz" />
            <Stat label="Octaves shifted" value={`${light.octaves >= 0 ? '+' : ''}${light.octaves}`} sub={light.clamped ? 'pinned to the edge' : 'exact powers of two'} testId="stat-octaves" />
            <Stat label="Light frequency" value={formatHz(light.targetHz)} testId="stat-thz" />
            <Stat label="Wavelength" value={`${light.wavelengthNm.toFixed(1)} nm`} sub={rgbToHex(rgb)} testId="stat-nm" />
            <Stat label="Hue" value={spectralName(light.wavelengthNm)} sub="sRGB approximation" />
          </div>
        </Panel>
      </details>
    </div>
  )
}
