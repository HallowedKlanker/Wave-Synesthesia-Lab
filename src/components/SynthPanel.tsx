import { useEffect, useRef } from 'react'
import { SYNTH_PRESETS, type FilterMode, type LfoTarget, type SynthSettings } from '../audio/synth'

export function SynthPanel({
  settings,
  onChange,
}: {
  settings: SynthSettings
  onChange: (partial: Partial<SynthSettings>) => void
}) {
  const pad = useRef<HTMLDivElement>(null)
  const orbit = useRef(0)
  const dragging = useRef(false)

  useEffect(() => {
    let frame = 0
    let last = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (dragging.current || now - last < 90) return
      last = now
      orbit.current += 0.08
      const morph = 0.5 + Math.cos(orbit.current) * 0.35
      const cutoff = 700 + (0.5 + Math.sin(orbit.current * 0.7)) * 1800
      onChange({ morph, cutoff })
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // The orbit keeps moving the morph. onChange is stable enough for this panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function setFromPad(clientX: number, clientY: number) {
    const rect = pad.current?.getBoundingClientRect()
    if (!rect) return
    const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
    onChange({ morph: x, cutoff: 200 + (1 - y) * 5000 })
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
      <div className="chips">
        {SYNTH_PRESETS.map((preset) => (
          <button key={preset.name} type="button" className="chip" onClick={() => onChange(preset.settings)}>
            {preset.name}
          </button>
        ))}
      </div>
      <div className="synth-grid">
        <div
          className="xy-pad"
          data-testid="xy-pad"
          ref={pad}
          onPointerDown={(event) => {
            dragging.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
            setFromPad(event.clientX, event.clientY)
          }}
          onPointerMove={(event) => {
            if (!dragging.current) return
            setFromPad(event.clientX, event.clientY)
          }}
          onPointerUp={() => {
            dragging.current = false
          }}
        >
          <i style={{ left: `${settings.morph * 100}%`, top: `${(1 - (settings.cutoff - 200) / 5000) * 100}%` }} />
          <span>Wavetable ← → · filter ↑</span>
        </div>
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
        </div>
      </div>
    </div>
  )
}
