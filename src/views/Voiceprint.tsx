import { useEffect, useMemo, useRef, useState } from 'react'
import { Timeline } from '../components/Timeline'
import { Panel, Stat } from '../components/ui'
import { rgbCss, rgbToHex, spectralName } from '../lib/color'
import { colorTimeline, pitchColor } from '../lib/colorAggregate'
import { formatHz, frequencyToNearestNote, prettifyNote } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import {
  analyzeFrames,
  summarizeVoice,
  synthesizeBirdDemo,
  synthesizeVoiceDemo,
  type AnalysisMode,
  type FrameFeatures,
} from '../lib/timbre'
import { useLab } from '../state/LabContext'

export function Voiceprint() {
  const { colorMode, engine, setLiveNotes, setPrimary } = useLab()
  const [mode, setMode] = useState<AnalysisMode>('voice')
  const [frames, setFrames] = useState<FrameFeatures[]>([])
  const [status, setStatus] = useState('Load a file, record a few seconds, or play a demo.')
  const [recording, setRecording] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const summary = useMemo(() => (frames.length ? summarizeVoice(frames) : null), [frames])
  const spans = useMemo(() => (summary ? colorTimeline(summary.notes, colorMode) : []), [summary, colorMode])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = (canvas.width = Math.max(300, canvas.clientWidth || 640))
    const h = (canvas.height = Math.max(160, canvas.clientHeight || 280))
    ctx.fillStyle = '#08090d'
    ctx.fillRect(0, 0, w, h)
    frames.forEach((frame, index) => {
      const x = (index / Math.max(1, frames.length)) * w
      const colW = Math.max(1, w / Math.max(1, frames.length))
      const tint = frame.pitchHz ? pitchColor(frame.pitchHz) : { r: 90, g: 90, b: 94 }
      frame.bands.forEach((band, bandIndex) => {
        const y = h - ((bandIndex + 1) / frame.bands.length) * h
        ctx.fillStyle = `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${0.08 + band * 0.85})`
        ctx.fillRect(x, y, colW, h / frame.bands.length + 1)
      })
    })
  }, [frames])

  function adopt(next: FrameFeatures[], sampleRate: number, samples: Float32Array) {
    setFrames(next)
    const voice = summarizeVoice(next)
    if (voice.pitchHz > 0) {
      const nearest = frequencyToNearestNote(voice.pitchHz)
      setPrimary(voice.pitchHz, nearest.label)
      setLiveNotes([{ frequency: voice.pitchHz, velocity: 0.8 }])
    }
    setStatus(
      mode === 'bird'
        ? `${next.length} short frames. Birdsong mode listens from 350 Hz up so a chirp is not folded into a low octave.`
        : `${next.length} frames. Hue follows pitch. Richness and brightness retint it.`,
    )
    void engine.playSamples(samples, sampleRate)
  }

  async function onFile(file: File) {
    const ctx = new AudioContext()
    const bytes = await file.arrayBuffer()
    const audio = await new Promise<AudioBuffer>((resolve, reject) => {
      const copy = bytes.slice(0)
      const pending = ctx.decodeAudioData(copy, resolve, reject)
      if (pending && typeof (pending as Promise<AudioBuffer>).then === 'function') {
        ;(pending as Promise<AudioBuffer>).then(resolve, reject)
      }
    })
    const samples = new Float32Array(audio.getChannelData(0))
    adopt(analyzeFrames(samples, audio.sampleRate, mode), audio.sampleRate, samples)
    await ctx.close()
  }

  async function record() {
    setRecording(true)
    setStatus('Recording 6 seconds…')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new AudioContext()
      const source = ctx.createMediaStreamSource(stream)
      const processor = ctx.createScriptProcessor(4096, 1, 1)
      const chunks: Float32Array[] = []
      processor.onaudioprocess = (event) => {
        chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)))
      }
      const mute = ctx.createGain()
      mute.gain.value = 0
      source.connect(processor)
      processor.connect(mute)
      mute.connect(ctx.destination)
      await new Promise((resolve) => window.setTimeout(resolve, 6000))
      processor.disconnect()
      source.disconnect()
      stream.getTracks().forEach((track) => track.stop())
      const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
      const samples = new Float32Array(length)
      let offset = 0
      for (const chunk of chunks) {
        samples.set(chunk, offset)
        offset += chunk.length
      }
      const rate = ctx.sampleRate
      await ctx.close()
      adopt(analyzeFrames(samples, rate, mode), rate, samples)
    } catch {
      setStatus('The microphone was blocked. A file or a demo still works.')
    }
    setRecording(false)
  }

  const light = summary && summary.pitchHz > 0 ? soundToLight(summary.pitchHz) : null

  return (
    <div className="view" data-view="voice">
      <header className="view-head">
        <div className="kicker">Voice and birdsong</div>
        <h1>A timbre, traced into color.</h1>
        <p className="lede">
          Pitch chooses the hue. Harmonic richness raises saturation, and brightness raises lightness. Birdsong mode uses shorter hops and a higher pitch range so fast chirps stay distinct.
        </p>
      </header>
      <div className="chips">
        <button type="button" className={mode === 'voice' ? 'chip active' : 'chip'} onClick={() => setMode('voice')}>
          Voice
        </button>
        <button type="button" className={mode === 'bird' ? 'chip active' : 'chip'} onClick={() => setMode('bird')}>
          Birdsong
        </button>
        <button type="button" className="btn" disabled={recording} onClick={() => void record()}>
          {recording ? 'Recording…' : 'Record 6s'}
        </button>
        <label className="btn">
          Upload audio
          <input
            className="sr-only"
            type="file"
            accept="audio/*,.wav,.mp3,.ogg"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void onFile(file)
            }}
          />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          data-testid="voice-demo"
          onClick={() => {
            const samples = mode === 'bird' ? synthesizeBirdDemo() : synthesizeVoiceDemo()
            adopt(analyzeFrames(samples, 22050, mode), 22050, samples)
          }}
        >
          Play demo
        </button>
      </div>
      <p className="hint">Play demo needs no permission. Record uses the microphone for 6 seconds and stays on this device.</p>
      <p className="hint">{status}</p>
      <figure className="canvas-frame plot" data-testid="spectrogram">
        <figcaption>Spectrogram, each moment tinted by its pitch</figcaption>
        <canvas ref={canvasRef} />
      </figure>
      {summary && (
        <>
          <div className="hero-grid">
            <Panel kicker="Voice color" title={light ? spectralName(light.wavelengthNm) : 'Quiet'}>
              <div className="orb-block">
                <div className="orb" data-testid="voice-orb" style={{ background: rgbCss(summary.color), width: 120, height: 120 }} />
                <div>
                  <div className="orb-title">
                    {summary.pitchHz ? prettifyNote(frequencyToNearestNote(summary.pitchHz).label) : '—'}
                  </div>
                  <p className="hint">Dominant hue, then shifted by timbre. The voice is not emitting that light.</p>
                </div>
              </div>
              <div className="palette-dots">
                {summary.palette.map((color, index) => (
                  <span key={index} style={{ background: rgbCss(color) }} />
                ))}
              </div>
            </Panel>
            <div className="stats">
              <Stat label="Pitch" value={summary.pitchHz ? formatHz(summary.pitchHz) : '—'} />
              <Stat label="Brightness" value={summary.brightness.toFixed(2)} />
              <Stat label="Richness" value={summary.richness.toFixed(2)} />
              <Stat label="Color" value={rgbToHex(summary.color)} />
              <Stat label="Formants" value={summary.formants.length ? summary.formants.map((freq) => Math.round(freq)).join(' · ') : '—'} />
              <Stat label="Light" value={light ? `${light.wavelengthNm.toFixed(0)} nm` : '—'} />
            </div>
          </div>
          <Timeline spans={spans} />
        </>
      )}
    </div>
  )
}
