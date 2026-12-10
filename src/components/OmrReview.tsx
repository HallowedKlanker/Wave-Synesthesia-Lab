import { useEffect, useRef, useState } from 'react'
import { rgbCss } from '../lib/color'
import { pitchColor } from '../lib/colorAggregate'
import { omrToMusicXml } from '../lib/musicxmlExport'
import { midiToFrequency } from '../lib/notes'
import {
  cycleDuration,
  makeRest,
  retouch,
  setAccidental,
  setDuration,
  setKeySignature,
  setStaffClef,
  shiftDiatonic,
  spell,
  type OmrNote,
  type OmrResult,
  type OmrStaff,
} from '../lib/omr'

type Props = {
  result: OmrResult
  notes: OmrNote[]
  staves: OmrStaff[]
  title: string
  onChange: (notes: OmrNote[], staves: OmrStaff[]) => void
}

export function OmrReview({ result, notes, staves, title, onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [selected, setSelected] = useState<string | null>(notes[0]?.id ?? null)
  const note = notes.find((item) => item.id === selected) ?? null

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const image = result.image
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const pixels = ctx.createImageData(image.width, image.height)
    for (let i = 0, p = 0; i < image.gray.length; i++, p += 4) {
      const light = 255 - image.gray[i]
      pixels.data[p] = light
      pixels.data[p + 1] = light
      pixels.data[p + 2] = light
      pixels.data[p + 3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
    for (const item of notes) {
      const radius = Math.max(5, (staves[item.staffIndex]?.spacing ?? 12) * 0.42)
      ctx.beginPath()
      if (item.kind === 'rest') {
        ctx.rect(item.x - radius, item.y - radius * 0.45, radius * 2, radius * 0.9)
        ctx.fillStyle = item.id === selected ? '#f4f0e8' : '#8d887f'
      } else {
        ctx.arc(item.x, item.y, radius, 0, Math.PI * 2)
        ctx.fillStyle = rgbCss(pitchColor(midiToFrequency(item.midi)))
      }
      ctx.globalAlpha = item.id === selected ? 0.95 : 0.72
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.lineWidth = item.id === selected ? 2.5 : 1
      ctx.strokeStyle = item.id === selected ? '#fff8e8' : 'rgba(0,0,0,0.55)'
      ctx.stroke()
    }
  }, [result, notes, staves, selected])

  function choose(event: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * result.image.width
    const y = ((event.clientY - rect.top) / rect.height) * result.image.height
    let best: OmrNote | null = null
    let bestDist = 22
    for (const item of notes) {
      const dist = Math.hypot(item.x - x, item.y - y)
      if (dist < bestDist) {
        best = item
        bestDist = dist
      }
    }
    if (best) {
      setSelected(best.id)
      return
    }
    let staff = staves[0]
    if (!staff) return
    let near = Infinity
    for (const candidate of staves) {
      const dist = Math.abs(y - (candidate.top + candidate.spacing * 2))
      if (dist < near) {
        near = dist
        staff = candidate
      }
    }
    if (near > staff.spacing * 4) return
    const stepFromTop = (y - staff.top) / (staff.spacing / 2)
    const spelled = spell(staff.clef, stepFromTop, 0)
    const added: OmrNote = {
      id: `omr-add-${Date.now()}`,
      staffIndex: staff.index,
      stepFromTop,
      accidental: 0,
      durationBeats: 1,
      x,
      y,
      midi: spelled.midi,
      clef: staff.clef,
      system: staff.system,
    }
    onChange([...notes, added], staves)
    setSelected(added.id)
  }

  function update(next: OmrNote) {
    onChange(retouch(notes.map((item) => (item.id === next.id ? next : item)), staves), staves)
  }

  function download() {
    const xml = omrToMusicXml(notes, staves, title)
    const blob = new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = (title || 'scanned-score').replace(/\s+/g, '-').toLowerCase() + '.musicxml'
    link.click()
    URL.revokeObjectURL(url)
  }

  const spelled = note ? spell(note.clef, note.stepFromTop, note.accidental) : null
  const accidental = note ? (note.accidental < 0 ? 'b' : note.accidental > 0 ? '#' : '') : ''

  return (
    <section className="omr" data-testid="omr-review">
      <div className="omr-stage">
        <canvas ref={canvasRef} data-testid="omr-stage" onClick={choose} />
      </div>
      <p
        className="hint"
        data-testid="omr-readout"
        data-midis={notes.filter((item) => (item.kind ?? 'note') !== 'rest').map((item) => item.midi).join(',')}
        data-fifths={staves.map((staff) => staff.fifths ?? 0).join(',')}
      >
        {notes.length} notes on the page
        {result.angle ? ` · deskewed ${result.angle.toFixed(1)}°` : ''}
        {note?.kind === 'rest'
          ? ` · selected rest, ${note.durationBeats} beats`
          : spelled
            ? ` · selected ${spelled.step}${accidental}${spelled.octave}, ${note?.durationBeats} beats`
            : ' · click a colored dot, or click the staff to add a note'}
        {staves[0] ? ` · key ${staves[0].fifths ?? 0} · ${staves[0].beats ?? 4}/${staves[0].beatType ?? 4}` : ''}
      </p>
      <div className="chips">
        <button type="button" className="chip" data-testid="omr-pitch-up" disabled={!note} onClick={() => note && update(shiftDiatonic(note, 1))}>
          Pitch up
        </button>
        <button type="button" className="chip" data-testid="omr-pitch-down" disabled={!note} onClick={() => note && update(shiftDiatonic(note, -1))}>
          Pitch down
        </button>
        <button type="button" className="chip" data-testid="omr-flat" disabled={!note} onClick={() => note && update(setAccidental(note, -1))}>
          Flat
        </button>
        <button type="button" className="chip" data-testid="omr-natural" disabled={!note} onClick={() => note && update(setAccidental(note, 0))}>
          Natural
        </button>
        <button type="button" className="chip" data-testid="omr-sharp" disabled={!note} onClick={() => note && update(setAccidental(note, 1))}>
          Sharp
        </button>
        <button type="button" className="chip" data-testid="omr-duration" disabled={!note} onClick={() => note && update(cycleDuration(note))}>
          Duration
        </button>
        {([0.25, 0.5, 1, 2, 4] as const).map((beats) => (
          <button key={beats} type="button" className="chip" disabled={!note} onClick={() => note && update(setDuration(note, beats))}>
            {beats === 0.25 ? '1/16' : beats === 0.5 ? '1/8' : beats === 1 ? '1/4' : beats === 2 ? '1/2' : '1'}
          </button>
        ))}
        <button
          type="button"
          className="chip"
          data-testid="omr-dot"
          disabled={!note}
          onClick={() => note && update(setDuration(note, Math.round(note.durationBeats * 1.5 * 4) / 4))}
        >
          Dot
        </button>
        <label className="chip">
          Key
          <select
            data-testid="omr-key"
            value={String(staves[note?.staffIndex ?? 0]?.fifths ?? 0)}
            onChange={(event) => {
              const system = staves[note?.staffIndex ?? 0]?.system ?? 0
              const next = setKeySignature(notes, staves, system, Number(event.target.value))
              onChange(next.notes, next.staves)
            }}
          >
            {[-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map((fifths) => (
              <option key={fifths} value={fifths}>
                {fifths === 0 ? 'no sharps or flats' : fifths > 0 ? `${fifths} sharp${fifths > 1 ? 's' : ''}` : `${-fifths} flat${fifths < -1 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="chip"
          data-testid="omr-rest"
          disabled={!staves.length}
          onClick={() => {
            const staff = staves[note?.staffIndex ?? 0] ?? staves[0]
            const rest = makeRest(staff, (note?.x ?? staff.left) + staff.spacing * 3, note?.durationBeats || 1)
            onChange([...notes, rest], staves)
            setSelected(rest.id)
          }}
        >
          Insert rest
        </button>
        <button
          type="button"
          className="chip"
          data-testid="omr-clef"
          disabled={!note}
          onClick={() => {
            if (!note) return
            const next = setStaffClef(notes, staves, note.staffIndex, note.clef === 'treble' ? 'bass' : 'treble')
            onChange(next.notes, next.staves)
          }}
        >
          Flip clef
        </button>
        <button
          type="button"
          className="chip"
          data-testid="omr-delete"
          disabled={!note}
          onClick={() => {
            if (!note) return
            const next = notes.filter((item) => item.id !== note.id)
            onChange(next, staves)
            setSelected(next[0]?.id ?? null)
          }}
        >
          Delete
        </button>
        <button type="button" className="btn btn-primary" data-testid="omr-export" onClick={download}>
          Export MusicXML
        </button>
      </div>
    </section>
  )
}
