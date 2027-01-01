import { useEffect, useMemo, useState } from 'react'
import type { EquationEnsemble } from '../audio/equationAudio'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { collectVariables, compileExpression } from '../lib/expr'
import {
  DEFAULT_RACK,
  bifurcationLabel,
  defaultSandbox,
  forkPreset,
  loadLibrary,
  logisticOrbit,
  readShareFromHash,
  saveLibrary,
  shareHash,
  type FormulaMode,
  type SandboxEquation,
} from '../lib/equationSandbox'
import type { ModifierRack as RackState } from '../lib/equationSandbox'
import { FIGURES, figureById, type FigureId } from '../lib/soundFigures'
import { soundToLight } from '../lib/spectrum'

export function EquationSandbox({
  ensemble,
  seed,
  onSeedUsed,
}: {
  ensemble: EquationEnsemble
  seed: SandboxEquation | null
  onSeedUsed: () => void
}) {
  const [draft, setDraft] = useState<SandboxEquation>(() => readShareFromHash(window.location.hash) ?? defaultSandbox())
  const [library, setLibrary] = useState<SandboxEquation[]>(() => loadLibrary())
  const [error, setError] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pitch, setPitch] = useState(220)

  useEffect(() => {
    if (!seed) return
    setDraft(seed)
    onSeedUsed()
  }, [seed, onSeedUsed])

  const variables = useMemo(() => {
    const names = collectVariables(`${draft.formula} ${draft.formulaY}`)
    return names
  }, [draft.formula, draft.formulaY])

  useEffect(() => {
    try {
      compileExpression(draft.formula)
      if (draft.mode === 'parametric') compileExpression(draft.formulaY)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That formula is not complete yet.')
    }
  }, [draft.formula, draft.formulaY, draft.mode])

  useEffect(() => {
    if (!playing || error) return
    ensemble.updateCustom(draft)
    const hz = draft.vars.f ?? 220
    setPitch(hz)
  }, [draft, playing, error, ensemble])

  const light = soundToLight(Math.max(40, pitch))
  const hex = rgbToHex(wavelengthToRgb(light.wavelengthNm))

  function patch(partial: Partial<SandboxEquation>) {
    setDraft((current) => ({ ...current, ...partial }))
  }

  async function toggle() {
    if (playing) {
      ensemble.muteCustom()
      setPlaying(false)
      return
    }
    if (error) return
    await ensemble.playCustom(draft)
    setPlaying(true)
  }

  function save() {
    const item = { ...draft, id: draft.id === 'draft' ? `eq-${Date.now()}` : draft.id }
    const next = [item, ...library.filter((entry) => entry.id !== item.id)].slice(0, 40)
    setLibrary(next)
    saveLibrary(next)
    setDraft(item)
  }

  return (
    <section className="eq-sandbox" aria-label="Equation sandbox">
      <div className="eq-sandbox-head">
        <h2>Custom sandbox</h2>
        <div className="eq-actions">
          <button type="button" className={playing ? 'btn btn-primary' : 'btn'} onClick={() => void toggle()}>
            {playing ? 'Mute' : 'Play'}
          </button>
          <button type="button" className="btn" onClick={save}>
            Save to My Equations
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const hash = shareHash(draft)
              window.history.replaceState(null, '', hash)
              void navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}${hash}`)
            }}
          >
            Copy share link
          </button>
        </div>
      </div>
      <div className="chips">
        {(['waveform', 'parametric', 'iterative'] as FormulaMode[]).map((mode) => (
          <button key={mode} type="button" className={draft.mode === mode ? 'chip active' : 'chip'} onClick={() => patch({ mode })}>
            {mode === 'waveform' ? 'Waveform y(t)' : mode === 'parametric' ? 'Parametric 2D' : 'Iterative map'}
          </button>
        ))}
      </div>
      <label className="field">
        <span className="field-label">Name</span>
        <input value={draft.name} onChange={(event) => patch({ name: event.target.value })} />
      </label>
      <label className="field">
        <span className="field-label">{draft.mode === 'parametric' ? 'x(t)' : draft.mode === 'iterative' ? 'Next value' : 'y(t)'}</span>
        <textarea value={draft.formula} spellCheck={false} onChange={(event) => patch({ formula: event.target.value })} />
      </label>
      {draft.mode === 'parametric' && (
        <label className="field">
          <span className="field-label">y(t)</span>
          <textarea value={draft.formulaY} spellCheck={false} onChange={(event) => patch({ formulaY: event.target.value })} />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <div className="eq-sliders">
        <label className="synth-slider">
          <span>
            Frequency f <em>{(draft.vars.f ?? 220).toFixed(0)}</em>
          </span>
          <input
            type="range"
            min={60}
            max={880}
            step={1}
            value={draft.vars.f ?? 220}
            onChange={(event) => patch({ vars: { ...draft.vars, f: Number(event.target.value) } })}
          />
        </label>
        {variables.map((name) => (
          <label key={name} className="synth-slider">
            <span>
              {name} <em>{(draft.vars[name] ?? 1).toFixed(2)}</em>
            </span>
            <input
              type="range"
              min={name === 'r' ? 2.8 : 0}
              max={name === 'r' ? 3.99 : 4}
              step={0.01}
              value={draft.vars[name] ?? 1}
              onChange={(event) => patch({ vars: { ...draft.vars, [name]: Number(event.target.value) } })}
            />
          </label>
        ))}
      </div>
      <FormulaPlot draft={draft} color={draft.rack.colorWash ? hex : undefined} />
      <ModifierRack rack={draft.rack} onChange={(rack) => patch({ rack })} />
      <ColorReadout hz={pitch} hex={hex} nm={light.wavelengthNm} wash={draft.rack.colorWash} />
      <LibraryList
        items={library}
        onEdit={(item) => setDraft(item)}
        onDuplicate={(item) => {
          const copy = { ...item, id: `eq-${Date.now()}`, name: `${item.name} copy` }
          const next = [copy, ...library]
          setLibrary(next)
          saveLibrary(next)
        }}
        onDelete={(id) => {
          const next = library.filter((item) => item.id !== id)
          setLibrary(next)
          saveLibrary(next)
        }}
      />
    </section>
  )
}

export function ModifierRack({ rack, onChange }: { rack: RackState; onChange: (rack: RackState) => void }) {
  function set<K extends keyof RackState>(key: K, value: RackState[K]) {
    onChange({ ...rack, [key]: value })
  }
  return (
    <div className="eq-rack">
      <h3>Modifier rack</h3>
      <div className="eq-sliders">
        <Slider label="Doubling depth" value={rack.depth} min={0} max={5} step={1} onChange={(value) => set('depth', value)} />
        <Slider label="Amplitude decay" value={rack.decay} min={0.2} max={0.85} step={0.01} onChange={(value) => set('decay', value)} />
        <Slider label="Frequency multiplier" value={rack.multiplier} min={1.2} max={3} step={0.001} onChange={(value) => set('multiplier', value)} />
        <Slider label={`Bifurcation r · ${bifurcationLabel(rack.chaos)}`} value={rack.chaos} min={2.8} max={3.99} step={0.01} onChange={(value) => set('chaos', value)} />
        <Slider label="Mod depth" value={rack.modDepth} min={0} max={1} step={0.01} onChange={(value) => set('modDepth', value)} />
      </div>
      <div className="chips">
        <button type="button" className={rack.multiplier === 2 ? 'chip active' : 'chip'} onClick={() => set('multiplier', 2)}>
          Octave 2.0
        </button>
        <button type="button" className={Math.abs(rack.multiplier - 1.618) < 0.001 ? 'chip active' : 'chip'} onClick={() => set('multiplier', 1.618)}>
          Golden 1.618
        </button>
        {(['off', 'fm', 'ring', 'morph'] as const).map((mode) => (
          <button key={mode} type="button" className={rack.modMode === mode ? 'chip active' : 'chip'} onClick={() => set('modMode', mode)}>
            {mode === 'off' ? 'Mod off' : mode === 'fm' ? 'FM' : mode === 'ring' ? 'Ring mod' : 'Morph'}
          </button>
        ))}
        <button type="button" className={rack.colorWash ? 'chip active' : 'chip'} onClick={() => set('colorWash', !rack.colorWash)}>
          Color wash
        </button>
      </div>
      <label className="field">
        <span className="field-label">Modulator</span>
        <select value={rack.modulator} onChange={(event) => set('modulator', event.target.value as RackState['modulator'])}>
          <option value="off">Off</option>
          {FIGURES.map((figure) => (
            <option key={figure.id} value={figure.id}>
              {figure.title}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export function ColorReadout({ hz, hex, nm, wash }: { hz: number; hex: string; nm: number; wash: boolean }) {
  return (
    <div className="eq-color" style={wash ? { background: hex, color: '#1b1714' } : undefined}>
      <span className="eq-swatch" style={{ background: hex }} />
      <div>
        <strong>{hz.toFixed(1)} Hz</strong>
        <span>
          {nm.toFixed(1)} nm · {hex}
        </span>
      </div>
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  return (
    <label className="synth-slider">
      <span>
        {label} <em>{Number(value).toFixed(step < 1 ? 2 : 0)}</em>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  )
}

function FormulaPlot({ draft, color }: { draft: SandboxEquation; color?: string }) {
  const points = useMemo(() => plotPoints(draft), [draft])
  return (
    <svg className="eq-plot" viewBox="0 0 320 140" role="img" aria-label="Custom equation plot" style={color ? { background: color } : undefined}>
      <polyline fill="none" stroke="#f0c27a" strokeWidth="1.5" points={points} />
    </svg>
  )
}

function plotPoints(draft: SandboxEquation): string {
  try {
    if (draft.mode === 'iterative') {
      const orbit = logisticOrbit(draft.vars.r ?? 3.7, 48)
      return orbit.map((value, index) => `${(index / 47) * 320},${130 - value * 110}`).join(' ')
    }
    const xExpr = compileExpression(draft.formula)
    const yExpr = draft.mode === 'parametric' ? compileExpression(draft.formulaY) : null
    const pts: string[] = []
    for (let i = 0; i <= 80; i++) {
      const t = (i / 80) * Math.PI * 2
      const ctx = { ...draft.vars, t, f: draft.vars.f ?? 220, x: 0.4, n: i }
      if (yExpr) {
        const x = xExpr(ctx)
        const y = yExpr(ctx)
        pts.push(`${160 + x * 50},${70 - y * 50}`)
      } else {
        const y = xExpr({ ...ctx, t: i / 80 })
        pts.push(`${(i / 80) * 320},${70 - y * 40}`)
      }
    }
    return pts.join(' ')
  } catch {
    return ''
  }
}

function LibraryList({
  items,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  items: SandboxEquation[]
  onEdit: (item: SandboxEquation) => void
  onDuplicate: (item: SandboxEquation) => void
  onDelete: (id: string) => void
}) {
  return (
    <div className="eq-library">
      <h3>My Equations</h3>
      {items.length === 0 && <p className="hint">Saved equations stay on this device. Fork a figure or write a formula, then save it.</p>}
      {items.map((item) => (
        <div key={item.id} className="eq-library-row">
          <button type="button" className="btn" onClick={() => onEdit(item)}>
            {item.name}
          </button>
          <button type="button" className="chip" onClick={() => onDuplicate(item)}>
            Duplicate
          </button>
          <button type="button" className="chip" onClick={() => onDelete(item.id)}>
            Delete
          </button>
        </div>
      ))}
    </div>
  )
}

export function forkFromFigure(id: FigureId): SandboxEquation {
  return forkPreset(id, figureById(id).title)
}

export { DEFAULT_RACK }
