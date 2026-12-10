import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { createRequire } from 'node:module'
import { firefox } from '/tmp/pw/node_modules/playwright-core/index.mjs'
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'

const require = createRequire(resolve(dirname(fileURLToPath(import.meta.url)), '../package.json'))
const { PNG } = require('pngjs')
const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../src/samples/fixtures')
mkdirSync(outDir, { recursive: true })

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

function pitch(midi, fifths = 1) {
  const pc = ((midi % 12) + 12) % 12
  const octave = Math.floor(midi / 12) - 1
  const name = fifths < 0 ? FLATS[pc] : SHARPS[pc]
  const step = name[0]
  const alter = name.length > 1 ? (fifths < 0 ? -1 : 1) : 0
  return { step, alter, octave }
}

function noteXml(item, divisions) {
  const duration = Math.round(item.beats * divisions)
  const type = item.beats >= 4 ? 'whole' : item.beats >= 2 ? 'half' : item.beats >= 1.5 ? 'quarter' : item.beats >= 1 ? 'quarter' : item.beats >= 0.5 ? 'eighth' : '16th'
  const dot = item.beats === 1.5 || item.beats === 3 || item.beats === 0.75 ? '<dot/>' : ''
  const staff = item.staff === 1 ? '<staff>2</staff>' : item.staves > 1 ? '<staff>1</staff>' : ''
  if (item.rest) return `<note>${staff}<rest/><duration>${duration}</duration><type>${type}</type>${dot}</note>`
  if (item.step) {
    const alter = item.alter == null ? '' : `<alter>${item.alter}</alter>`
    const shown = item.show === 'sharp' ? '<accidental>sharp</accidental>' : item.show === 'flat' ? '<accidental>flat</accidental>' : item.show === 'natural' ? '<accidental>natural</accidental>' : ''
    return `<note>${staff}<pitch><step>${item.step}</step>${alter}<octave>${item.octave}</octave></pitch><duration>${duration}</duration><type>${type}</type>${dot}${shown}</note>`
  }
  const p = item.inKey
    ? { step: ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'][((item.midi % 12) + 12) % 12], alter: 0, octave: Math.floor(item.midi / 12) - 1 }
    : pitch(item.midi, item.fifths ?? 1)
  const alter = item.printed != null ? `<alter>${item.printed}</alter>` : p.alter ? `<alter>${p.alter}</alter>` : ''
  const chord = item.chord ? '<chord/>' : ''
  const accidental = item.printed === 0 ? '<accidental>natural</accidental>' : ''
  return `<note>${chord}${staff}<pitch><step>${p.step}</step>${alter}<octave>${p.octave}</octave></pitch><duration>${duration}</duration><type>${type}</type>${dot}${accidental}</note>`
}

function measureXml(items, divisions, attrs) {
  const body = items.map((item) => noteXml({ ...item, staves: attrs.staves }, divisions)).join('')
  return `<measure number="${items[0].measure}"><attributes>${attrs.head}</attributes>${body}</measure>`.replace(
    '<attributes></attributes>',
    '',
  )
}

function scoreXml(spec) {
  const divisions = 4
  const staves = spec.staves
  const head = `<divisions>${divisions}</divisions><key><fifths>${spec.fifths}</fifths></key><time><beats>${spec.beats}</beats><beat-type>${spec.beatType}</beat-type></time>${
    staves === 2
      ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
      : '<clef><sign>G</sign><line>2</line></clef>'
  }`
  const measures = []
  const numbers = [...new Set(spec.notes.map((note) => note.measure))]
  numbers.forEach((number, index) => {
    const items = spec.notes.filter((note) => note.measure === number)
    const attrs = index === 0 ? head : ''
    const body = items.map((item) => noteXml({ ...item, staves }, divisions)).join('')
    measures.push(`<measure number="${number}">${index === 0 ? `<attributes>${attrs}</attributes>` : ''}${body}</measure>`)
  })
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${spec.title}</work-title></work><part-list><score-part id="P1"><part-name print-object="no">Music</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`
}

const melody = {
  id: 'g-major-beams',
  title: 'G major beams',
  fifths: 1,
  beats: 4,
  beatType: 4,
  staves: 1,
  notes: [
    { staff: 0, measure: 1, midi: 67, beats: 1 },
    { staff: 0, measure: 1, midi: 69, beats: 1 },
    { staff: 0, measure: 1, midi: 71, beats: 0.5 },
    { staff: 0, measure: 1, midi: 72, beats: 0.5 },
    { staff: 0, measure: 1, midi: 74, beats: 1 },
    { staff: 0, measure: 2, midi: 66, beats: 1 },
    { staff: 0, measure: 2, midi: 67, beats: 0.25 },
    { staff: 0, measure: 2, midi: 69, beats: 0.25 },
    { staff: 0, measure: 2, midi: 71, beats: 0.25 },
    { staff: 0, measure: 2, midi: 72, beats: 0.25 },
    { staff: 0, measure: 2, midi: 67, beats: 1 },
    { staff: 0, measure: 2, rest: true, beats: 1 },
    { staff: 0, measure: 3, midi: 65, beats: 1.5, printed: 0 },
    { staff: 0, measure: 3, midi: 67, beats: 0.5 },
    { staff: 0, measure: 3, midi: 69, beats: 2 },
  ],
}

const piano = {
  id: 'piano-f-major',
  title: 'Piano in F',
  fifths: -1,
  beats: 4,
  beatType: 4,
  staves: 2,
  notes: [
    { staff: 0, measure: 1, midi: 72, beats: 1 },
    { staff: 0, measure: 1, midi: 76, beats: 1, chord: true },
    { staff: 0, measure: 1, midi: 79, beats: 1, chord: true },
    { staff: 0, measure: 1, midi: 81, beats: 1 },
    { staff: 0, measure: 1, midi: 82, beats: 1 },
    { staff: 0, measure: 1, midi: 81, beats: 1 },
    { staff: 1, measure: 1, midi: 53, beats: 2 },
    { staff: 1, measure: 1, midi: 48, beats: 2 },
    { staff: 0, measure: 2, midi: 72, beats: 2 },
    { staff: 0, measure: 2, midi: 74, beats: 1 },
    { staff: 0, measure: 2, midi: 72, beats: 1 },
    { staff: 1, measure: 2, midi: 45, beats: 2 },
    { staff: 1, measure: 2, midi: 53, beats: 2 },
  ],
}

function backupMeasures(spec) {
  if (spec.staves < 2) return spec
  const divisions = 4
  const measureBeats = spec.beats * (4 / spec.beatType)
  const notes = []
  const numbers = [...new Set(spec.notes.map((note) => note.measure))]
  for (const number of numbers) {
    const treble = spec.notes.filter((note) => note.measure === number && note.staff === 0)
    const bass = spec.notes.filter((note) => note.measure === number && note.staff === 1)
    notes.push(...treble)
    if (bass.length) {
      notes.push({ staff: 0, measure: number, backup: measureBeats * divisions })
      notes.push(...bass)
    }
  }
  return { ...spec, notes }
}

function scoreXmlWithBackup(spec) {
  const divisions = 4
  const ordered = spec.staves === 2 ? backupMeasures(spec).notes : spec.notes
  const numbers = [...new Set(spec.notes.map((note) => note.measure))]
  const measures = numbers.map((number, index) => {
    const items = ordered.filter((note) => note.measure === number)
    let body = ''
    for (const item of items) {
      if (item.backup) {
        body += `<backup><duration>${item.backup}</duration></backup>`
        continue
      }
      body += noteXml({ ...item, staves: spec.staves, fifths: spec.fifths }, divisions)
    }
    const head =
      index === 0
        ? `<attributes><divisions>${divisions}</divisions><key><fifths>${spec.fifths}</fifths></key><time><beats>${spec.beats}</beats><beat-type>${spec.beatType}</beat-type></time>${
            spec.staves === 2
              ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
              : spec.clef === 'bass'
                ? '<clef><sign>F</sign><line>4</line></clef>'
                : '<clef><sign>G</sign><line>2</line></clef>'
          }</attributes>`
        : ''
    return `<measure number="${number}">${head}${body}</measure>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${spec.title}</work-title></work><part-list><score-part id="P1"><part-name print-object="no">Music</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`
}

function rotatePng(png, degrees) {
  const rad = (degrees * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const out = new PNG({ width: png.width, height: png.height })
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) out.data[(y * png.width + x) * 4 + 3] = 255
  }
  const cx = png.width / 2
  const cy = png.height / 2
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const dx = x - cx
      const dy = y - cy
      const sx = Math.round(cx + dx * cos + dy * sin)
      const sy = Math.round(cy - dx * sin + dy * cos)
      const o = (y * png.width + x) * 4
      if (sx < 0 || sy < 0 || sx >= png.width || sy >= png.height) {
        out.data[o] = out.data[o + 1] = out.data[o + 2] = 255
        out.data[o + 3] = 255
        continue
      }
      const s = (sy * png.width + sx) * 4
      out.data[o] = png.data[s]
      out.data[o + 1] = png.data[s + 1]
      out.data[o + 2] = png.data[s + 2]
      out.data[o + 3] = 255
      if ((x * 13 + y * 17) % 61 === 0) {
        out.data[o] = out.data[o + 1] = out.data[o + 2] = out.data[o] > 128 ? 40 : 220
      }
    }
  }
  return out
}

function pngToPdf(png) {
  const rgb = Buffer.alloc(png.width * png.height * 3)
  for (let i = 0, p = 0; i < png.width * png.height; i++, p += 4) {
    rgb[i * 3] = png.data[p]
    rgb[i * 3 + 1] = png.data[p + 1]
    rgb[i * 3 + 2] = png.data[p + 2]
  }
  const image = deflateSync(rgb)
  const content = Buffer.from(`q ${png.width} 0 0 ${png.height} 0 0 cm /Im1 Do Q`)
  let pdf = Buffer.from('%PDF-1.4\n')
  const offsets = [0]
  const push = (text) => {
    offsets.push(pdf.length)
    pdf = Buffer.concat([pdf, Buffer.from(text)])
  }
  push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`)
  push(`2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n`)
  push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${png.width} ${png.height}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>\nendobj\n`)
  push(`4 0 obj\n<< /Length ${content.length} >>\nstream\n`)
  pdf = Buffer.concat([pdf, content, Buffer.from('\nendstream\nendobj\n')])
  offsets.push(pdf.length)
  pdf = Buffer.concat([
    pdf,
    Buffer.from(
      `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${png.width} /Height ${png.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${image.length} >>\nstream\n`,
    ),
    image,
    Buffer.from('\nendstream\nendobj\n'),
  ])
  const xref = pdf.length
  let xrefBody = 'xref\n0 6\n0000000000 65535 f \n'
  for (let i = 1; i <= 5; i++) xrefBody += String(offsets[i]).padStart(10, '0') + ' 00000 n \n'
  xrefBody += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.concat([pdf, Buffer.from(xrefBody)])
}

const mod = await createVerovioModule()
const tk = new VerovioToolkit(mod)
tk.setOptions({ scale: 70, pageWidth: 1700, pageHeight: 900, adjustPageHeight: true, header: 'none', footer: 'none', spacingLinear: 0.25 })
const browser = await firefox.launch()
const page = await browser.newPage()

async function engrave(spec) {
  const xml = scoreXmlWithBackup(spec)
  writeFileSync(resolve(outDir, spec.id + '.musicxml'), xml)
  tk.loadData(xml)
  const svg = tk.renderToSVG(1)
  const size = svg.match(/width="(\d+)px" height="(\d+)px"/)
  const width = Number(size[1])
  const height = Number(size[2])
  await page.setViewportSize({ width: width + 8, height: height + 8 })
  await page.setContent(`<style>html,body{margin:0;background:#fff}</style>${svg}`)
  const pngBytes = await page.screenshot({ type: 'png', omitBackground: false })
  const png = PNG.sync.read(pngBytes)
  writeFileSync(resolve(outDir, spec.id + '.png'), PNG.sync.write(png))
  const sounding = spec.notes.filter((note) => !note.rest && !note.backup)
  writeFileSync(
    resolve(outDir, spec.id + '.json'),
    JSON.stringify(
      {
        title: spec.title,
        fifths: spec.fifths,
        beats: spec.beats,
        beatType: spec.beatType,
        staves: spec.staves,
        notes: sounding.map((note) => ({ staff: note.staff, measure: note.measure, midi: note.midi, beats: note.beats })),
        rests: spec.notes.filter((note) => note.rest).length,
      },
      null,
      2,
    ),
  )
  console.log(spec.id, png.width, png.height, 'sounding', sounding.length)
  return png
}

function keyPage(clef, fifths) {
  const name = `${clef}-${fifths < 0 ? `${-fifths}b` : `${fifths}s`}`
  const altered = fifths > 0 ? 66 : fifths < 0 ? 70 : 60
  const plain = fifths === 7 || fifths === -7 ? 62 : 60
  return {
    id: `key-${name}`,
    title: name,
    fifths,
    clef,
    beats: 4,
    beatType: 4,
    staves: 1,
    notes: [
      { staff: 0, measure: 1, midi: 60, beats: 1, inKey: true },
      { staff: 0, measure: 1, midi: plain, beats: 1, inKey: true },
    ],
  }
}

const accidentals = {
  id: 'accidentals-c',
  title: 'Accidentals in C',
  fifths: 0,
  clef: 'treble',
  beats: 4,
  beatType: 4,
  staves: 1,
  notes: [
    { staff: 0, measure: 1, midi: 66, beats: 1, step: 'F', octave: 4, alter: 1, show: 'sharp' },
    { staff: 0, measure: 1, midi: 66, beats: 1, step: 'F', octave: 4, alter: 1 },
    { staff: 0, measure: 1, midi: 67, beats: 1, step: 'G', octave: 4, alter: 0 },
    { staff: 0, measure: 1, midi: 69, beats: 1, step: 'A', octave: 4, alter: 0 },
    { staff: 0, measure: 2, midi: 70, beats: 1, step: 'B', octave: 4, alter: -1, show: 'flat' },
    { staff: 0, measure: 2, midi: 70, beats: 1, step: 'B', octave: 4, alter: -1 },
    { staff: 0, measure: 2, midi: 72, beats: 1, step: 'C', octave: 5, alter: 0 },
    { staff: 0, measure: 2, midi: 74, beats: 1, step: 'D', octave: 5, alter: 0 },
    { staff: 0, measure: 3, midi: 66, beats: 1, step: 'F', octave: 4, alter: 1, show: 'sharp' },
    { staff: 0, measure: 3, midi: 65, beats: 1, step: 'F', octave: 4, alter: 0, show: 'natural' },
    { staff: 0, measure: 3, midi: 65, beats: 1, step: 'F', octave: 4, alter: 0 },
    { staff: 0, measure: 3, midi: 67, beats: 1, step: 'G', octave: 4, alter: 0 },
  ],
}

const melodyPng = await engrave(melody)
writeFileSync(resolve(outDir, 'g-major-beams.pdf'), pngToPdf(melodyPng))
const skewed = rotatePng(melodyPng, 5)
writeFileSync(resolve(outDir, 'g-major-beams-skewed.png'), PNG.sync.write(skewed))
const melodyTruth = JSON.parse(readFileSync(resolve(outDir, 'g-major-beams.json'), 'utf8'))
writeFileSync(resolve(outDir, 'g-major-beams-skewed.json'), JSON.stringify({ ...melodyTruth, title: 'G major beams, skewed', skewed: true }, null, 2))
await engrave(piano)
await engrave(accidentals)
for (const fifths of [1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7]) {
  await engrave(keyPage('treble', fifths))
  await engrave(keyPage('bass', fifths))
}
await browser.close()
console.log('fixtures written')
