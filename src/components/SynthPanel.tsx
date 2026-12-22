import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { SYNTH_PRESETS, type FilterMode, type LfoTarget, type SynthSettings } from '../audio/synth'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { formatHz, frequencyToNearestNote, midiToFrequency, prettifyNote } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import { useLab } from '../state/LabContext'

/** C3 through C6, so a short drag is a musical interval, not a tiny step. */
const PAD_LOW = 48
const PAD_HIGH = 84

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function pitchFromPad(x: number): number {
  return midiToFrequency(PAD_LOW + clamp01(x) * (PAD_HIGH - PAD_LOW))
}

function yFromCutoff(cutoff: number): number {
  return clamp01(1 - (cutoff - 200) / 5000)
}

export function SynthPanel({
  settings,
  onChange,
}: {
  settings: SynthSettings
  onChange: (partial: Partial<SynthSettings>) => void
}) {
  const { engine, setPrimary } = useLab()
  const pad = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const pos = useRef({ x: settings.morph, y: yFromCutoff(settings.cutoff) })
  const [controlsOpen, setControlsOpen] = useState(false)
  const frequency = pitchFromPad(settings.morph)
  const nearest = frequencyToNearestNote(frequency)
  const hex = rgbToHex(wavelengthToRgb(soundToLight(frequency).wavelengthNm))

  useEffect(() => {
    if (dragging.current) return
    pos.current = { x: settings.morph, y: yFromCutoff(settings.cutoff) }
  }, [settings.morph, settings.cutoff])

  useEffect(() => {
    return () => {
      engine.stopTone('scratch')
    }
  }, [engine])

  function apply(x: number, y: number, hear: boolean) {
    const nx = clamp01(x)
    const ny = clamp01(y)
    pos.current = { x: nx, y: ny }
    onChange({ morph: nx, cutoff: 200 + (1 - ny) * 5000 })
    if (!hear) return
    const hz = pitchFromPad(nx)
    const note = frequencyToNearestNote(hz)
    setPrimary(hz, note.label)
    void engine.glideTone('scratch', hz, 0.08 + (1 - ny) * 0.22)
  }

  function setFromPad(clientX: number, clientY: number) {
    const rect = pad.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return
    const x = (clientX - rect.left) / rect.width
    const y = (clientY - rect.top) / rect.height
    apply(x, y, true)
  }

  function endDrag() {
    dragging.current = false
    engine.stopTone('scratch')
  }

  function nudge(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.06 : 0.02
    const dir =
      event.key === 'ArrowRight'
        ? [step, 0]
        : event.key === 'ArrowLeft'
          ? [-step, 0]
          : event.key === 'ArrowUp'
            ? [0, -step]
            : event.key === 'ArrowDown'
              ? [0, step]
              : null
    if (!dir) return
    event.preventDefault()
    apply(pos.current.x + dir[0], pos.current.y + dir[1], true)
  }

  function slider(label: string, key: keyof SynthSettings, min: number, max: number, step: number) {
    const value = settings[key]
    return (
      <label className="synth-slider">
        <span>
          {label} <em>{typeof value === 'number' ? value.toFixed(2) : String(value)}</em>
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={Number(value)}
          onChange={(event) => onChange({ [key]: Number(event.target.value) })}
        />
      </label>
    )
  }

  return (
    <div className="synth" data-testid="synth-panel">
      <p className="scratch-label" id="scratch-label">
        Scratch pad — drag across the glass to glide the pitch and its color. Left is lower, right is higher, up is louder.
      </p>
      <p className="scratch-now">
        <i style={{ background: hex }} />
        <strong>{prettifyNote(nearest.label)}</strong>
        <span>{formatHz(frequency)}</span>
      </p>
      <div className="chips">
        {SYNTH_PRESETS.map((preset) => (
          <button key={preset.name} type="button" className="chip" onClick={() => onChange(preset.settings)}>
            {preset.name}
          </button>
        ))}
      </div>
      <div
        className="xy-pad"
        data-testid="xy-pad"
        ref={pad}
        role="application"
        tabIndex={0}
        aria-roledescription="scratch pad"
        aria-label={`Scratch pad, ${prettifyNote(nearest.label)}, ${formatHz(frequency)}. Drag, or use the arrow keys. Left is lower, right is higher, up is louder.`}
        style={{ ['--pad' as string]: hex }}
        onPointerDown={(event) => {
          dragging.current = true
          event.currentTarget.setPointerCapture(event.pointerId)
          setFromPad(event.clientX, event.clientY)
        }}
        onPointerMove={(event) => {
          if (!dragging.current) return
          setFromPad(event.clientX, event.clientY)
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={nudge}
        onKeyUp={(event) => {
          if (event.key.startsWith('Arrow')) engine.stopTone('scratch')
        }}
      >
        <i style={{ left: `${settings.morph * 100}%`, top: `${yFromCutoff(settings.cutoff) * 100}%` }} />
        <span>Pitch → · louder ↑</span>
      </div>
      <button
        type="button"
        className="btn"
        aria-expanded={controlsOpen}
        onClick={() => setControlsOpen((open) => !open)}
      >
        {controlsOpen ? 'Hide tone controls' : 'Tone controls'}
      </button>
      {controlsOpen && (
        <div className="synth-sliders">
          {slider('Detune', 'detune', 0, 30, 0.1)}
          {slider('Attack', 'attack', 0.005, 1.2, 0.005)}
          {slider('Decay', 'decay', 0.02, 1.5, 0.01)}
          {slider('Sustain', 'sustain', 0, 1, 0.01)}
          {slider('Release', 'release', 0.03, 2, 0.01)}
          {slider('Resonance', 'resonance', 0.2, 18, 0.1)}
          {slider('LFO Hz', 'lfoRate', 0.05, 12, 0.05)}
          {slider('LFO depth', 'lfoDepth', 0, 2000, 10)}
          {slider('Glide', 'glide', 0, 0.4, 0.01)}
          {slider('Unison', 'unison', 0, 20, 1)}
          {slider('Delay', 'delay', 0, 1, 0.01)}
          {slider('Reverb', 'reverb', 0, 1, 0.01)}
          <label className="synth-slider">
            <span>Filter</span>
            <select value={settings.filterType} onChange={(event) => onChange({ filterType: event.target.value as FilterMode })}>
              <option value="lowpass">Low pass</option>
              <option value="bandpass">Band pass</option>
              <option value="highpass">High pass</option>
            </select>
          </label>
          <label className="synth-slider">
            <span>LFO target</span>
            <select value={settings.lfoTarget} onChange={(event) => onChange({ lfoTarget: event.target.value as LfoTarget })}>
              <option value="filter">Filter</option>
              <option value="pitch">Pitch</option>
              <option value="amp">Amplitude</option>
            </select>
          </label>
          <p className="hint">Up and down on the pad also opens the keyboard filter. These sliders shape the keys, not the scratch tone.</p>
        </div>
      )}
    </div>
  )
}
