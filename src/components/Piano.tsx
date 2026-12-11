import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { pianoKeys, prettifyNote, type PianoKey } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'

export type KeyExpression = { bendCents: number; timbre: number }

function keyColor(key: PianoKey): string {
  return rgbToHex(wavelengthToRgb(soundToLight(key.frequency).wavelengthNm))
}

function keyStyle(key: PianoKey, active: boolean): CSSProperties | undefined {
  if (!active) return undefined
  return { '--key': keyColor(key) } as CSSProperties
}

/** A row is C4–C5. Number row is C5–A5. [ and ] transpose both by an octave. */
const COMPUTER: Record<string, number> = {
  a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72,
  '1': 72, '2': 73, '3': 74, '4': 75, '5': 76, '6': 77, '7': 78, '8': 79, '9': 80, '0': 81,
}

function midiForKey(eventKey: string): number | null {
  const key = eventKey.length === 1 ? eventKey.toLowerCase() : eventKey
  return COMPUTER[key] ?? null
}

function typingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function Piano({
  activeMidis,
  onAttack,
  onRelease,
  onExpression,
}: {
  activeMidis: number[]
  onAttack: (key: PianoKey, expression: KeyExpression) => void
  onRelease: (key: PianoKey) => void
  onExpression?: (key: PianoKey, expression: KeyExpression) => void
}) {
  const keys = pianoKeys(36, 84)
  const byMidi = new Map(keys.map((key) => [key.midi, key]))
  const whites = keys.filter((key) => !key.black)
  const pointers = useRef(new Map<number, { midi: number; x: number }>())
  const keyboard = useRef(new Set<number>())
  const scroller = useRef<HTMLDivElement>(null)
  const octave = useRef(0)

  function expressionFrom(event: ReactPointerEvent, midi: number, originX: number): KeyExpression {
    const node = scroller.current?.querySelector(`[data-midi="${midi}"]`)
    const rect = node?.getBoundingClientRect()
    const timbre = rect ? 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)) : 0.55
    const bendCents = rect ? Math.max(-200, Math.min(200, ((event.clientX - originX) / rect.width) * 180)) : 0
    return { bendCents, timbre }
  }

  function attack(key: PianoKey, expression: KeyExpression) {
    onAttack(key, expression)
  }

  function releaseMidi(midi: number) {
    const key = byMidi.get(midi)
    if (key) onRelease(key)
  }

  function keyFromPoint(x: number, y: number): PianoKey | null {
    const stack = document.elementsFromPoint(x, y)
    for (const el of stack) {
      const node = el instanceof Element ? el.closest('[data-midi]') : null
      if (!node) continue
      const key = byMidi.get(Number(node.getAttribute('data-midi')))
      if (key) return key
    }
    return null
  }

  function scrollToOctave(scientific: number) {
    const midi = (scientific + 1) * 12
    const node = scroller.current?.querySelector(`[data-midi="${midi}"]`)
    node?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'smooth' })
  }

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || typingTarget(event.target)) return
      if (event.key === '[' || event.key === ']') {
        octave.current = Math.max(-1, Math.min(1, octave.current + (event.key === ']' ? 1 : -1)))
        scrollToOctave(4 + octave.current)
        return
      }
      const midi = midiForKey(event.key)
      if (midi === null) return
      const shifted = midi + octave.current * 12
      const key = byMidi.get(shifted)
      if (!key || keyboard.current.has(shifted)) return
      event.preventDefault()
      keyboard.current.add(shifted)
      attack(key, { bendCents: 0, timbre: 0.62 })
    }
    function up(event: KeyboardEvent) {
      const midi = midiForKey(event.key)
      if (midi === null) return
      const shifted = midi + octave.current * 12
      if (!keyboard.current.has(shifted)) return
      keyboard.current.delete(shifted)
      releaseMidi(shifted)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  function pointerDown(event: ReactPointerEvent) {
    const key = keyFromPoint(event.clientX, event.clientY)
    if (!key) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { midi: key.midi, x: event.clientX })
    attack(key, expressionFrom(event, key.midi, event.clientX))
  }

  function pointerMove(event: ReactPointerEvent) {
    const held = pointers.current.get(event.pointerId)
    if (!held) return
    const next = keyFromPoint(event.clientX, event.clientY)
    if (next && next.midi !== held.midi) {
      releaseMidi(held.midi)
      pointers.current.set(event.pointerId, { midi: next.midi, x: event.clientX })
      attack(next, expressionFrom(event, next.midi, event.clientX))
      return
    }
    const key = byMidi.get(held.midi)
    if (!key || !onExpression) return
    onExpression(key, expressionFrom(event, held.midi, held.x))
  }

  function pointerUp(event: ReactPointerEvent) {
    const held = pointers.current.get(event.pointerId)
    pointers.current.delete(event.pointerId)
    if (held) releaseMidi(held.midi)
  }

  const lit = new Set(activeMidis)

  return (
    <div className="piano-wrap">
      <div className="octave-row">
        {[2, 3, 4, 5, 6].map((value) => (
          <button key={value} type="button" className="chip" data-testid={`octave-${value}`} onClick={() => scrollToOctave(value)}>
            C{value}
          </button>
        ))}
      </div>
      <div className="piano-scroll" ref={scroller}>
        <div
          className="piano"
          role="group"
          aria-label="Piano from C2 to C6"
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
        >
          {whites.map((white) => {
            const black = byMidi.get(white.midi + 1)
            const showBlack = black?.black === true
            const whiteOn = lit.has(white.midi)
            return (
              <div className="white-slot" key={white.midi}>
                <button
                  type="button"
                  className={whiteOn ? 'white-key active' : 'white-key'}
                  data-midi={white.midi}
                  aria-pressed={whiteOn}
                  title={`${white.name} · ${white.frequency.toFixed(2)} Hz`}
                  style={keyStyle(white, whiteOn)}
                >
                  <span className="key-name">{white.pc === 0 || whiteOn ? prettifyNote(white.name) : ''}</span>
                </button>
                {showBlack && black && (
                  <button
                    type="button"
                    className={lit.has(black.midi) ? 'black-key active' : 'black-key'}
                    data-midi={black.midi}
                    aria-pressed={lit.has(black.midi)}
                    title={`${black.name} · ${black.frequency.toFixed(2)} Hz`}
                    style={keyStyle(black, lit.has(black.midi))}
                  >
                    <span className="key-name">{lit.has(black.midi) ? prettifyNote(black.name) : ''}</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <p className="hint">
        C2 to C6. Hold several keys. Slide up a key to open the filter, sideways to bend. Computer: A W S E D F T G Y H U J K is C4 to C5, 1–0 continues upward. [ and ] shift that map by an octave.
      </p>
    </div>
  )
}
