import { useEffect, useMemo, useRef, useState } from 'react'
import { OmrReview } from '../components/OmrReview'
import { drawNotation, markPlaying } from '../components/Notation'
import { SummaryCard } from '../components/SummaryCard'
import { Timeline } from '../components/Timeline'
import { colorTimeline, pitchColor, type ColorMode } from '../lib/colorAggregate'
import { rgbCss } from '../lib/color'
import { parseAbc } from '../lib/abc'
import { rasterFromImageFile, rasterFromPdf, transcribeRemote } from '../lib/loadScoreImage'
import { encodeMidi, parseMidi } from '../lib/midi'
import { parseMusicXmlBytes } from '../lib/musicxml'
import { omrToScore } from '../lib/musicxmlExport'
import { recognizeScore, type OmrNote, type OmrResult, type OmrStaff, type Raster } from '../lib/omr'
import type { Score, ScoreNote } from '../lib/score'
import { summarizeScore, toTimedNotes } from '../lib/score'
import { parseAsciiTab, STANDARD_TUNING } from '../lib/tab'
import { GREENSLEEVES_ABC, ODE_TO_JOY, SCALE_TAB, TWINKLE_XML } from '../samples/pieces'
import gMajorUrl from '../samples/fixtures/g-major-beams.png'
import haydnUrl from '../samples/scores/haydn-minuet.png'
import mozartUrl from '../samples/scores/mozart-k6.png'
import twinkleUrl from '../samples/scores/twinkle.png'
import { useLab } from '../state/LabContext'

const BACKEND_KEY = 'synesthesia-omr-backend'

export function ScoreView() {
  const { colorMode, engine, setLiveNotes } = useLab()
  const [score, setScore] = useState<Score>(() => parseAbc(ODE_TO_JOY))
  const [tuning, setTuning] = useState(STANDARD_TUNING.join(' '))
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState<OmrResult | null>(null)
  const [omrNotes, setOmrNotes] = useState<OmrNote[]>([])
  const [omrStaves, setOmrStaves] = useState<OmrStaff[]>([])
  const [pdfInfo, setPdfInfo] = useState<{ bytes: ArrayBuffer; pages: number; page: number } | null>(null)
  const [backend, setBackend] = useState(() => {
    try {
      return localStorage.getItem(BACKEND_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const hostRef = useRef<HTMLDivElement>(null)
  const playing = useRef(0)
  const timed = useMemo(() => toTimedNotes(score), [score])
  const spans = useMemo(() => colorTimeline(timed, colorMode), [timed, colorMode])
  const summary = useMemo(() => summarizeScore(score), [score])

  function colorOf(note: ScoreNote): string {
    if (colorMode === 'note') return rgbCss(pitchColor(note.frequency))
    const span = spans.find((item) => note.start >= item.start - 0.001 && note.start < item.end - 0.001)
    return rgbCss(span?.color ?? pitchColor(note.frequency))
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    try {
      drawNotation(host, score, colorOf)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not draw that score')
    }
  }, [score, colorMode, spans])

  async function play() {
    const token = ++playing.current
    await engine.resume()
    const start = engine.currentTime + 0.15
    const gain = 0.16 / Math.sqrt(Math.max(1, score.notes.length / 8))
    for (const note of score.notes) {
      void engine.scheduleTone(note.frequency, start + note.start, Math.min(note.duration, 1.2), gain)
    }
    const loop = () => {
      if (playing.current !== token) return
      const elapsed = engine.currentTime - start
      const current = score.notes.filter((note) => elapsed >= note.start && elapsed < note.start + note.duration)
      if (hostRef.current) markPlaying(hostRef.current, current[0]?.id ?? null)
      setLiveNotes(current.map((note) => ({ frequency: note.frequency, velocity: note.velocity })))
      if (elapsed < score.notes.reduce((max, note) => Math.max(max, note.start + note.duration), 0) + 0.2) {
        requestAnimationFrame(loop)
      }
    }
    requestAnimationFrame(loop)
  }

  function loadTab(text: string, title: string) {
    const names = tuning.split(/\s+/).filter(Boolean)
    const next = parseAsciiTab(text, names.length ? names : STANDARD_TUNING)
    next.title = title
    setReview(null)
    setScore(next)
  }

  function showReading(raster: Raster, title: string) {
    const result = recognizeScore(raster)
    setReview(result)
    setOmrNotes(result.notes)
    setOmrStaves(result.staves)
    const next = omrToScore(result.notes, title, result.staves)
    setScore(next)
    return result
  }

  async function tryRemote(file: File, fallback: string) {
    const url = backend.trim()
    if (!url) {
      setNotice(fallback)
      return
    }
    try {
      const bytes = await transcribeRemote(url, file, file.name)
      const remoteName = bytes[0] === 80 && bytes[1] === 75 ? 'remote.mxl' : 'remote.musicxml'
      setScore(parseMusicXmlBytes(bytes, remoteName))
      setNotice('The optional recognizer returned MusicXML. Play uses that until you edit a dot on the page. ' + fallback)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'failed'
      setNotice('Optional recognizer was not used (' + message + '). ' + fallback)
    }
  }

  async function onFile(file: File) {
    const name = file.name.toLowerCase()
    setBusy(true)
    setError(null)
    try {
      if (name.endsWith('.pdf') || file.type === 'application/pdf') {
        const bytes = await file.arrayBuffer()
        const loaded = await rasterFromPdf(bytes.slice(0), 1)
        setPdfInfo({ bytes, pages: loaded.pages, page: 1 })
        const result = showReading(loaded.raster, file.name)
        await tryRemote(file, result.warnings.join(' '))
      } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/.test(name)) {
        setPdfInfo(null)
        const raster = await rasterFromImageFile(file)
        const result = showReading(raster, file.name)
        await tryRemote(file, result.warnings.join(' '))
      } else if (name.endsWith('.mid') || name.endsWith('.midi')) {
        setReview(null)
        setPdfInfo(null)
        setScore(parseMidi(new Uint8Array(await file.arrayBuffer())))
        setNotice(null)
      } else if (name.endsWith('.xml') || name.endsWith('.musicxml') || name.endsWith('.mxl')) {
        setReview(null)
        setPdfInfo(null)
        setScore(parseMusicXmlBytes(new Uint8Array(await file.arrayBuffer()), name))
        setNotice(null)
      } else {
        const text = await file.text()
        setReview(null)
        setPdfInfo(null)
        if (text.includes('<score-partwise') || text.includes('<score-timewise')) setScore(parseMusicXmlBytes(new TextEncoder().encode(text), name))
        else if (/^[A-Za-z]:/m.test(text) && /K:/.test(text)) setScore(parseAbc(text))
        else loadTab(text, file.name)
        setNotice(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that file')
    } finally {
      setBusy(false)
    }
  }

  async function readSample(url: string, title: string, skew = 0) {
    setBusy(true)
    setError(null)
    setPdfInfo(null)
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const raster = await rasterFromImageFile(blob, skew)
      const result = showReading(raster, title)
      setNotice(result.warnings.join(' '))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that page')
    } finally {
      setBusy(false)
    }
  }

  async function takePhoto() {
    const native = window.Capacitor?.isNativePlatform?.() ?? false
    if (!native) {
      document.querySelector<HTMLInputElement>('[data-testid=score-camera]')?.click()
      return
    }
    const camera = await import('@capacitor/camera')
    const photo = await camera.Camera.getPhoto({
      quality: 90,
      source: camera.CameraSource.Camera,
      resultType: camera.CameraResultType.Uri,
      correctOrientation: true,
    })
    if (!photo.webPath) return
    const blob = await (await fetch(photo.webPath)).blob()
    await onFile(new File([blob], 'score.jpg', { type: blob.type || 'image/jpeg' }))
  }

  async function readPdfPage(page: number) {
    if (!pdfInfo) return
    setBusy(true)
    try {
      const loaded = await rasterFromPdf(pdfInfo.bytes.slice(0), page)
      setPdfInfo({ ...pdfInfo, pages: loaded.pages, page })
      const result = showReading(loaded.raster, `PDF page ${page}`)
      setNotice(result.warnings.join(' '))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that page')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="view" data-view="score">
      <header className="view-head">
        <div className="kicker">Notation</div>
        <h1>The page, in the colors of its notes.</h1>
        <p className="lede">
          Import MusicXML, a compressed .mxl, MIDI, ABC, or guitar tab. Or photograph a printed page: the browser finds the staves and noteheads, paints them in the current color mode, and lets you correct a wrong pitch, accidental, or duration before playback. Export writes MusicXML.
        </p>
      </header>
      <div className="chips">
        <button type="button" className="chip" data-testid="sample-ode" onClick={() => { setReview(null); setScore(parseAbc(ODE_TO_JOY)) }}>
          Ode to Joy
        </button>
        <button type="button" className="chip" onClick={() => { setReview(null); setScore(parseAbc(GREENSLEEVES_ABC)) }}>
          Greensleeves
        </button>
        <button
          type="button"
          className="chip"
          data-testid="sample-midi"
          onClick={() => {
            setReview(null)
            const abc = parseAbc(ODE_TO_JOY)
            const bytes = encodeMidi(
              abc.notes.map((note) => ({
                midi: note.midi,
                startBeat: note.start / (60 / abc.tempoBpm),
                durBeats: note.duration / (60 / abc.tempoBpm),
                velocity: 90,
              })),
              abc.tempoBpm,
            )
            const next = parseMidi(bytes)
            next.title = 'Ode to Joy (MIDI)'
            setScore(next)
          }}
        >
          Same tune as MIDI
        </button>
        <button
          type="button"
          className="chip"
          data-testid="sample-xml"
          onClick={() => {
            setReview(null)
            setScore(parseMusicXmlBytes(new TextEncoder().encode(TWINKLE_XML), 'twinkle.musicxml'))
          }}
        >
          Twinkle (MusicXML)
        </button>
        <button type="button" className="chip" data-testid="sample-tab" onClick={() => loadTab(SCALE_TAB, 'High-string scale')}>
          Guitar tab
        </button>
        <label className="btn">
          Import
          <input
            className="sr-only"
            data-testid="score-file"
            type="file"
            accept=".xml,.musicxml,.mxl,.mid,.midi,.abc,.txt,.pdf,.png,.jpg,.jpeg,.webp,image/*,application/pdf,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void onFile(file)
            }}
          />
        </label>
        <label className="btn">
          Photograph
          <input
            className="sr-only"
            data-testid="score-camera"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void onFile(file)
            }}
          />
        </label>
        <button type="button" className="btn" data-testid="take-photo" onClick={() => void takePhoto()}>
          Take photo
        </button>
        <button type="button" className="btn btn-primary" data-testid="play-score" onClick={() => void play()}>
          Play
        </button>
      </div>
      <div className="chips">
        <button type="button" className="chip" data-testid="omr-sample-gmajor" onClick={() => void readSample(gMajorUrl, 'G major beams')}>
          G major page
        </button>
        <button type="button" className="chip" data-testid="omr-sample-melody" onClick={() => void readSample(twinkleUrl, 'Twinkle Twinkle')}>
          Printed melody
        </button>
        <button type="button" className="chip" data-testid="omr-sample-piano" onClick={() => void readSample(haydnUrl, 'Menuetto al Rovescio')}>
          Piano, two staves
        </button>
        <button type="button" className="chip" data-testid="omr-sample-mozart" onClick={() => void readSample(mozartUrl, 'Mozart K.6')}>
          Mozart grand staff
        </button>
        <button type="button" className="chip" data-testid="omr-sample-photo" onClick={() => void readSample(twinkleUrl, 'Twinkle, skewed', 6)}>
          Skewed photo
        </button>
      </div>
      <p className="hint">
        Ode to Joy is already loaded — press Play. G major is a Verovio engraving with a sharp, beams, and a rest. Photograph and Take photo ask for the camera; the page stays on this device. If permission is blocked, use Import or one of the sample pages.
      </p>
      <details className="omr-backend">
        <summary>Optional recognizer</summary>
        <label className="field">
          <span className="field-label">Backend URL, leave empty to stay in the browser</span>
          <input
            value={backend}
            placeholder="http://127.0.0.1:8787"
            data-testid="omr-backend"
            onChange={(event) => {
              setBackend(event.target.value)
              try {
                localStorage.setItem(BACKEND_KEY, event.target.value)
              } catch {
                /* private mode */
              }
            }}
          />
        </label>
        <p className="hint">
          If this URL answers, an uploaded page is sent there first and the MusicXML it returns is what Play uses. If it is empty, unreachable, or returns an error, the built-in reader still runs. The static site does not need this server.
        </p>
      </details>
      {score.kind === 'tab' && (
        <label className="field">
          <span className="field-label">Tuning, high string first</span>
          <input value={tuning} onChange={(event) => setTuning(event.target.value)} onBlur={() => loadTab(SCALE_TAB, score.title)} />
        </label>
      )}
      {busy && <p className="hint">Reading the page…</p>}
      {pdfInfo && pdfInfo.pages > 1 && (
        <div className="chips">
          <button type="button" className="chip" disabled={pdfInfo.page <= 1} onClick={() => void readPdfPage(pdfInfo.page - 1)}>
            Previous page
          </button>
          <span className="hint">
            Page {pdfInfo.page} of {pdfInfo.pages}
          </span>
          <button type="button" className="chip" disabled={pdfInfo.page >= pdfInfo.pages} onClick={() => void readPdfPage(pdfInfo.page + 1)}>
            Next page
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {notice && (
        <p className="hint" data-testid="omr-notice">
          {notice}
        </p>
      )}
      {review && (
        <OmrReview
          result={review}
          notes={omrNotes}
          staves={omrStaves}
          title={score.title}
          onChange={(notes, staves) => {
            setOmrNotes(notes)
            setOmrStaves(staves)
            setScore(omrToScore(notes, score.title || 'Scanned score', staves))
          }}
        />
      )}
      <div className="notation" ref={hostRef} data-testid="notation" />
      <p className="hint" data-testid="score-status">
        {score.title} · {score.tempoBpm} bpm · {score.notes.length} notes · color mode {labelOf(colorMode)}
      </p>
      <Timeline spans={spans} />
      <SummaryCard summary={summary} />
    </div>
  )
}

function labelOf(mode: ColorMode): string {
  if (mode === 'note') return 'each note'
  if (mode === 'bar-average') return 'average of each bar'
  if (mode === 'bar-blend') return 'blend of each bar'
  return 'blend of each section'
}
