import { useEffect, useState } from 'react'
import { blendLinear, rgbToHex, wavelengthToRgb, type RGB } from '../lib/color'
import { frequencyToNearestNote, prettifyNote } from '../lib/notes'
import { nearestPantone } from '../lib/pantone'
import { soundToLight } from '../lib/spectrum'

export type ColorSource = { frequency: number; label?: string }

type SavedColor = {
  hex: string
  pantone: string
  deltaE: number
  notes: string
  at: string
}

const STORAGE_KEY = 'wsl-saved-colors'

function loadSaved(): SavedColor[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as SavedColor[]) : []
    return Array.isArray(parsed) ? parsed.slice(0, 12) : []
  } catch {
    return []
  }
}

export function ChordColor({ sources }: { sources: ColorSource[] }) {
  const colors = sources.map((source) => wavelengthToRgb(soundToLight(source.frequency).wavelengthNm))
  const blend: RGB = colors.length ? blendLinear(colors) : { r: 18, g: 18, b: 22 }
  const match = colors.length ? nearestPantone(blend) : null
  const [saved, setSaved] = useState<SavedColor[]>([])

  useEffect(() => {
    setSaved(loadSaved())
  }, [])

  function save() {
    if (!match) return
    const names = sources.map((source) => source.label ?? prettifyNote(frequencyToNearestNote(source.frequency).label))
    const next: SavedColor = {
      hex: rgbToHex(blend),
      pantone: match.code,
      deltaE: match.deltaE,
      notes: names.join(' '),
      at: new Date().toISOString(),
    }
    const list = [next, ...loadSaved()].slice(0, 12)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
    setSaved(list)
  }

  return (
    <div className="chord-color" data-testid="chord-color">
      <div className="blend-row">
        <div className="note-lights">
          {sources.length === 0 && <p className="hint">Hold keys, or sing. Each note keeps its own color.</p>}
          {sources.map((source, index) => {
            const hex = rgbToHex(colors[index])
            const name = source.label ?? prettifyNote(frequencyToNearestNote(source.frequency).label)
            return <span key={`${name}-${index}`} className="note-light" style={{ background: hex }} title={name} />
          })}
        </div>
        <div className="blend-swatch" data-testid="blend-swatch" style={{ background: rgbToHex(blend) }}>
          <span>Blend</span>
          <strong>{colors.length ? rgbToHex(blend) : '—'}</strong>
        </div>
        <div className="pantone-card" data-testid="pantone-match">
          <p className="hint">Approximate, nearest Pantone match</p>
          {match ? (
            <>
              <div className="pantone-swatch" style={{ background: match.hex }} />
              <strong>{match.code}</strong>
              <span>{match.hex}</span>
              <span>ΔE {match.deltaE.toFixed(2)}</span>
            </>
          ) : (
            <span>Play a chord</span>
          )}
        </div>
      </div>
      <div className="btn-row">
        <button type="button" className="btn" data-testid="save-color" disabled={!match} onClick={save}>
          Save color
        </button>
      </div>
      <p className="hint">
        Pantone is a trademark of Pantone LLC. This is not an official match. The coated colors are an MIT-licensed sRGB approximation from Radu Dragan’s color_library.
      </p>
      {saved.length > 0 && (
        <ul className="saved-colors" data-testid="saved-colors">
          {saved.map((item) => (
            <li key={item.at}>
              <i style={{ background: item.hex }} />
              <span>
                {item.pantone} · {item.hex}
              </span>
              <small>{item.notes}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
