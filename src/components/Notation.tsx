import { Accidental, Formatter, Renderer, Stave, StaveNote, TabNote, TabStave } from 'vexflow'
import type { Score, ScoreNote } from '../lib/score'

function midiKey(midi: number): string {
  const names = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b']
  const pc = ((midi % 12) + 12) % 12
  const octave = Math.floor(midi / 12) - 1
  return `${names[pc]}/${octave}`
}

function vexDuration(quarters: number): { duration: string; dots: number } {
  const choices: [number, string, number][] = [
    [4, 'w', 0],
    [3, 'h', 1],
    [2, 'h', 0],
    [1.5, 'q', 1],
    [1, 'q', 0],
    [0.75, '8', 1],
    [0.5, '8', 0],
    [0.25, '16', 0],
  ]
  let best = choices[choices.length - 1]
  let distance = 99
  for (const choice of choices) {
    const delta = Math.abs(choice[0] - quarters)
    if (delta < distance) {
      distance = delta
      best = choice
    }
  }
  return { duration: best[1], dots: best[2] }
}

function groupsOf(notes: ScoreNote[]): ScoreNote[][] {
  const sorted = [...notes].sort((a, b) => a.start - b.start)
  const groups: ScoreNote[][] = []
  for (const note of sorted) {
    const last = groups[groups.length - 1]
    if (last && Math.abs(last[0].start - note.start) < 0.035) last.push(note)
    else groups.push([note])
  }
  return groups
}

export function drawNotation(host: HTMLDivElement, score: Score, colorOf: (note: ScoreNote) => string) {
  host.innerHTML = ''
  const width = Math.max(320, host.clientWidth || 700)
  const byMeasure = new Map<number, ScoreNote[]>()
  for (const note of score.notes) {
    const list = byMeasure.get(note.measure) ?? []
    list.push(note)
    byMeasure.set(note.measure, list)
  }
  const measures = [...byMeasure.keys()].sort((a, b) => a - b).slice(0, 16)
  if (measures.length === 0) return
  const perLine = Math.max(1, Math.floor(width / 300))
  const lineHeight = score.kind === 'tab' ? 150 : 130
  const height = lineHeight * Math.ceil(measures.length / perLine) + 16
  const renderer = new Renderer(host, Renderer.Backends.SVG)
  renderer.resize(width, height)
  const context = renderer.getContext()
  const quarter = 60 / score.tempoBpm
  measures.forEach((measure, index) => {
    const column = index % perLine
    const row = Math.floor(index / perLine)
    const x = 8 + column * (width / perLine)
    const y = 8 + row * lineHeight
    const staveWidth = width / perLine - 16
    const groups = groupsOf(byMeasure.get(measure) ?? [])
    const glyphs = groups.map((group, groupIndex) => {
      const next = groups[groupIndex + 1]
      const seconds = next ? Math.max(0.12, next[0].start - group[0].start) : Math.max(0.2, group[0].duration)
      const spec = vexDuration(seconds / quarter)
      const color = colorOf(group[0])
      if (score.kind === 'tab') {
        const tab = new TabNote({
          positions: group.map((note) => ({ str: note.stringNumber ?? 1, fret: note.fret ?? 0 })),
          duration: spec.duration,
          dots: spec.dots,
        })
        tab.setStyle({ fillStyle: color, strokeStyle: color })
        tab.setAttribute('id', group[0].id)
        return tab
      }
      const keys = group.map((note) => midiKey(note.midi))
      const staveNote = new StaveNote({ keys, duration: spec.duration, dots: spec.dots })
      keys.forEach((key, keyIndex) => {
        if (key.includes('#')) staveNote.addModifier(new Accidental('#'), keyIndex)
      })
      staveNote.setStyle({ fillStyle: color, strokeStyle: color })
      staveNote.setAttribute('id', group[0].id)
      return staveNote
    })
    if (glyphs.length === 0) return
    if (score.kind === 'tab') {
      const stave = new TabStave(x, y, staveWidth)
      if (column === 0) stave.addClef('tab')
      stave.setContext(context).draw()
      Formatter.FormatAndDraw(context, stave, glyphs)
    } else {
      const stave = new Stave(x, y, staveWidth)
      if (column === 0) {
        stave.addClef('treble').addTimeSignature(`${score.beatsPerMeasure}/${score.beatUnit}`)
      }
      stave.setContext(context).draw()
      Formatter.FormatAndDraw(context, stave, glyphs)
    }
  })
  host.querySelectorAll('path, line').forEach((node) => {
    const el = node as SVGElement
    const stroke = el.getAttribute('stroke')
    if (!stroke || stroke === '#000000' || stroke === '#000' || stroke === 'black') el.setAttribute('stroke', '#d9d3c7')
  })
  host.querySelectorAll('text').forEach((node) => {
    node.setAttribute('fill', '#f4f0e8')
  })
}

export function markPlaying(host: HTMLDivElement, id: string | null) {
  host.querySelectorAll('.is-playing').forEach((node) => node.classList.remove('is-playing'))
  if (!id) return
  const el = host.querySelector(`[id="${id}"]`)
  if (el) el.classList.add('is-playing')
}
