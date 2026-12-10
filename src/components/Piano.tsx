import { useEffect, useRef, type CSSProperties } from 'react'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { pianoKeys, prettifyNote, type PianoKey } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'

function keyStyle(key: PianoKey, activeMidis: number[]): CSSProperties | undefined {
  if (!activeMidis.includes(key.midi)) return undefined
  const color = rgbToHex(wavelengthToRgb(soundToLight(key.frequency).wavelengthNm))
  return { '--key': color } as CSSProperties
}

const KEYBOARD: Record<string, number> = {
  a: 60,
  w: 61,
  s: 62,
  e: 63,
  d: 64,
  f: 65,
  t: 66,
  g: 67,
  y: 68,
  h: 69,
  u: 70,
  j: 71,
  k: 72,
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
}: {
  activeMidis: number[]
  onAttack: (key: PianoKey) => void
  onRelease: (key: PianoKey) => void
}) {
  const keys = pianoKeys(48, 72)
  const byMidi = new Map(keys.map((key) => [key.midi, key]))
  const whites = keys.filter((key) => !key.black)
  const sounding = useRef<number | null>(null)
  const root = useRef<HTMLDivElement>(null)

  function attack(key: PianoKey) {
    if (sounding.current === key.midi) return
    sounding.current = key.midi
    onAttack(key)
  }

  function release(key: PianoKey) {
    if (sounding.current !== key.midi) return
    sounding.current = null
    onRelease(key)
  }

  function keyFromPoint(x: number, y: number): PianoKey | null {
    const el = document.elementFromPoint(x, y)
    const node = el instanceof Element ? el.closest('[data-midi]') : null
    if (!node) return null
    return byMidi.get(Number(node.getAttribute('data-midi'))) ?? null
  }

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || typingTarget(event.target)) return
      const midi = KEYBOARD[event.key.toLowerCase()]
      const key = midi ? byMidi.get(midi) : undefined
      if (!key) return
      event.preventDefault()
      attack(key)
    }
    function up(event: KeyboardEvent) {
      const midi = KEYBOARD[event.key.toLowerCase()]
      const key = midi ? byMidi.get(midi) : undefined
      if (!key) return
      release(key)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  return (
    <div className="piano-wrap">
      <div
        className="piano"
        ref={root}
        role="group"
        aria-label="Piano from C3 to C5"
        onPointerDown={(event) => {
          root.current?.setPointerCapture(event.pointerId)
          const key = keyFromPoint(event.clientX, event.clientY)
          if (key) attack(key)
        }}
        onPointerMove={(event) => {
          if (event.buttons !== 1) return
          const key = keyFromPoint(event.clientX, event.clientY)
          if (!key) return
          if (sounding.current !== null && sounding.current !== key.midi) {
            const prev = byMidi.get(sounding.current)
            if (prev) release(prev)
          }
          attack(key)
        }}
        onPointerUp={() => {
          if (sounding.current === null) return
          const key = byMidi.get(sounding.current)
          if (key) release(key)
        }}
        onPointerCancel={() => {
          if (sounding.current === null) return
          const key = byMidi.get(sounding.current)
          if (key) release(key)
        }}
      >
        {whites.map((white) => {
          const black = byMidi.get(white.midi + 1)
          const showBlack = black?.black === true
          return (
            <div className="white-slot" key={white.midi}>
              <button
                type="button"
                className={activeMidis.includes(white.midi) ? 'white-key active' : 'white-key'}
                data-midi={white.midi}
                aria-pressed={activeMidis.includes(white.midi)}
                title={`${white.name} · ${white.frequency.toFixed(2)} Hz`}
                style={keyStyle(white, activeMidis)}
              >
                <span className="key-name">{prettifyNote(white.name)}</span>
              </button>
              {showBlack && black && (
                <button
                  type="button"
                  className={activeMidis.includes(black.midi) ? 'black-key active' : 'black-key'}
                  data-midi={black.midi}
                  aria-pressed={activeMidis.includes(black.midi)}
                  title={`${black.name} · ${black.frequency.toFixed(2)} Hz`}
                  style={keyStyle(black, activeMidis)}
                >
                  <span className="key-name">{prettifyNote(black.name)}</span>
                </button>
              )}
            </div>
          )
        })}
      </div>
      <p className="hint">Keys A–K play C4 to C5. W E T Y U are the sharps. Drag across the keyboard to slide.</p>
    </div>
  )
}
