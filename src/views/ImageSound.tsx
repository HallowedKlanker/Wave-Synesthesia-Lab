import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { rgbCss, type RGB } from '../lib/color'
import { averageRgb, colorToTone } from '../lib/imageTone'
import { formatHz, prettifyNote } from '../lib/notes'
import { useLab } from '../state/LabContext'

type Facing = 'environment' | 'user'

export function ImageSound() {
  const { engine, setLiveNotes, setPrimary } = useLab()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const crossRef = useRef<HTMLDivElement>(null)
  const aim = useRef({ x: 0.5, y: 0.5 })
  const facingRef = useRef<Facing>('environment')
  const quantizeRef = useRef(false)
  const radiusRef = useRef(4)
  const playRef = useRef<(rgb: RGB) => Promise<void>>(async () => {})
  const [radius, setRadius] = useState(4)
  const [quantize, setQuantize] = useState(false)
  const [ready, setReady] = useState(false)
  const [live, setLive] = useState(false)
  const [facing, setFacing] = useState<Facing>('environment')
  const [camError, setCamError] = useState<string | null>(null)
  const [camStatus, setCamStatus] = useState<string | null>(null)
  const [readout, setReadout] = useState('Start the camera, or drag across the rainbow bars.')
  const [toneColor, setToneColor] = useState<RGB>({ r: 40, g: 40, b: 44 })

  quantizeRef.current = quantize
  radiusRef.current = radius
  facingRef.current = facing

  useEffect(() => {
    paintDemo()
    return () => {
      stopStream()
      engine.stopTone('image')
      void engine.setNoise(0)
    }
  }, [engine])

  useEffect(() => {
    if (!live) return
    let frame = 0
    let last = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const video = videoRef.current
      if (!video || video.readyState < 2 || !video.videoWidth) return
      const nx = aim.current.x
      const ny = aim.current.y
      if (crossRef.current) {
        crossRef.current.style.left = `${nx * 100}%`
        crossRef.current.style.top = `${ny * 100}%`
      }
      if (now - last < 45) return
      last = now
      const sampleX = facingRef.current === 'user' ? 1 - nx : nx
      const rgb = sampleVideo(video, sampleX, ny, radiusRef.current)
      if (rgb) void playRef.current(rgb)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [live])

  function paintDemo() {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = 840
    canvas.height = 360
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const colors = ['#4b1fd4', '#123dff', '#00b7d4', '#14a85a', '#f0d23a', '#ff8a1f', '#e10600']
    colors.forEach((color, index) => {
      ctx.fillStyle = color
      ctx.fillRect((index * canvas.width) / colors.length, 0, canvas.width / colors.length + 1, canvas.height)
    })
    setReady(true)
    setReadout('Drag across the bars. Each hue is a different pitch.')
  }

  function paint(source: CanvasImageSource, width: number, height: number) {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(source, 0, 0, width, height)
    setReady(true)
  }

  function onFile(file: File) {
    stopLive(false)
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const max = 900
      const scale = Math.min(1, max / Math.max(image.width, image.height))
      paint(image, Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
      URL.revokeObjectURL(url)
      setReadout('Drag across the picture.')
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      setCamError('That file could not be read as an image. Try a JPG or PNG.')
    }
    image.src = url
  }

  function stopStream() {
    const stream = streamRef.current
    streamRef.current = null
    stream?.getTracks().forEach((track) => track.stop())
  }

  function stopLive(freeze: boolean) {
    const video = videoRef.current
    if (freeze && video && video.videoWidth) paint(video, video.videoWidth, video.videoHeight)
    stopStream()
    if (video) video.srcObject = null
    setLive(false)
    engine.stopTone('image')
    void engine.setNoise(0)
  }

  async function startLive(nextFacing: Facing) {
    setCamError(null)
    setCamStatus('The browser will ask to use the camera. The picture stays on this device and is not uploaded.')
    stopStream()
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('This browser cannot open the camera. Upload a picture, or drag the rainbow bars.')
      setLive(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      streamRef.current = stream
      const video = videoRef.current
      if (!video) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      video.srcObject = stream
      video.muted = true
      video.playsInline = true
      await video.play()
      aim.current = { x: 0.5, y: 0.5 }
      setFacing(nextFacing)
      setLive(true)
      setReady(true)
      setCamStatus('Live. The crosshair is the color you hear. Drag it, or flip the camera.')
    } catch (err) {
      stopStream()
      setLive(false)
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        setCamError(
          'Camera permission was blocked. Allow the camera for this site in the browser lock icon, or in Android settings, then press Start camera again. You can still upload a picture or drag the bars.',
        )
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setCamError('No camera was found. Try the other camera, or upload a picture and drag across it.')
      } else {
        setCamError('The camera did not start. Upload a picture, or try again.')
      }
      setCamStatus(null)
    }
  }

  function aimFrom(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    aim.current = {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    }
  }

  function sampleAt(clientX: number, clientY: number) {
    const canvas = canvasRef.current
    if (!canvas || !ready) return
    const rect = canvas.getBoundingClientRect()
    const x = ((clientX - rect.left) / rect.width) * canvas.width
    const y = ((clientY - rect.top) / rect.height) * canvas.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const pixels = neighborhood(ctx, canvas.width, canvas.height, x, y, radius)
    void playColor(averageRgb(pixels))
  }

  async function playColor(rgb: RGB) {
    const tone = colorToTone(rgb, quantizeRef.current, 0)
    setToneColor(rgb)
    if (tone.faint || tone.frequency === null) {
      engine.stopTone('image')
      await engine.setNoise(0.05)
      setLiveNotes([])
      setReadout(tone.reason)
      return
    }
    await engine.setNoise(0)
    await engine.glideTone('image', tone.frequency, tone.volume)
    setPrimary(tone.frequency, tone.noteLabel)
    setLiveNotes([{ frequency: tone.frequency, velocity: tone.volume }])
    setReadout(
      `${prettifyNote(tone.noteLabel)} · ${tone.wavelengthNm?.toFixed(0)} nm · ${formatHz(tone.frequency)} · ${tone.reason}`,
    )
  }
  playRef.current = playColor

  async function scan(asChord: boolean) {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !ctx || live) return
    const y = Math.floor(canvas.height / 2)
    const count = 12
    const colors: RGB[] = []
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count) * canvas.width
      colors.push(averageRgb(neighborhood(ctx, canvas.width, canvas.height, x, y, radius)))
    }
    const tones = colors.map((color) => colorToTone(color, quantize, 0)).filter((tone) => tone.frequency)
    if (asChord) {
      await engine.setNoise(0)
      await engine.playChord(
        tones.map((tone) => tone.frequency!),
        2.2,
      )
      setLiveNotes(tones.map((tone) => ({ frequency: tone.frequency!, velocity: tone.volume })))
      setReadout('The middle row, played together. Gray samples stay out of the chord.')
      return
    }
    const start = engine.currentTime + 0.12
    for (let i = 0; i < tones.length; i++) {
      await engine.scheduleTone(tones[i].frequency!, start + i * 0.22, 0.2, tones[i].volume)
    }
    setReadout('The middle row, left to right, as a short melody.')
  }

  return (
    <div className="view" data-view="image">
      <header className="view-head compact">
        <div className="kicker">Color → sound</div>
        <h1>Point at a color. Hear it.</h1>
        <p className="lede">
          Open the camera and the hue under the crosshair becomes a gliding tone, or drag across a picture. The sound stays in this browser.
        </p>
      </header>
      <div className="chips">
        {!live ? (
          <button type="button" className="btn btn-primary" data-testid="image-camera" onClick={() => void startLive(facing)}>
            Start camera
          </button>
        ) : (
          <button type="button" className="btn btn-primary" data-testid="image-camera-stop" onClick={() => stopLive(true)}>
            Stop camera
          </button>
        )}
        <button
          type="button"
          className="btn"
          data-testid="image-camera-flip"
          disabled={!live}
          onClick={() => void startLive(facing === 'environment' ? 'user' : 'environment')}
        >
          {facing === 'environment' ? 'Use front camera' : 'Use rear camera'}
        </button>
        <label className="btn">
          Upload image
          <input
            className="sr-only"
            data-testid="image-file"
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onFile(file)
            }}
          />
        </label>
        <button
          type="button"
          className="btn"
          data-testid="image-demo"
          onClick={() => {
            stopLive(false)
            paintDemo()
          }}
        >
          Color bars
        </button>
        <button type="button" className="btn" disabled={!ready || live} onClick={() => void scan(false)}>
          Scan as melody
        </button>
        <button type="button" className="btn" disabled={!ready || live} onClick={() => void scan(true)}>
          Scan as chord
        </button>
        <button type="button" className={quantize ? 'chip active' : 'chip'} onClick={() => setQuantize((value) => !value)}>
          Quantize to C major
        </button>
      </div>
      <p className="hint">
        The camera stays on this device. Nothing is recorded or sent. On a phone, Start camera opens the rear camera; flip it if you want the front one.
      </p>
      {camStatus && <p className="hint">{camStatus}</p>}
      {camError && <p className="error">{camError}</p>}
      <label className="field">
        <span className="field-label">Sample radius {radius}px</span>
        <input type="range" min={1} max={16} value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
      </label>
      <div
        className={live ? `image-stage live facing-${facing}` : 'image-stage'}
        data-testid="image-stage"
        onPointerDown={(event) => {
          if (live) {
            aimFrom(event)
            return
          }
          sampleAt(event.clientX, event.clientY)
        }}
        onPointerMove={(event) => {
          if (live) {
            if (event.buttons === 1 || event.pointerType === 'touch') aimFrom(event)
            return
          }
          if (event.buttons === 1 || event.pointerType === 'touch') sampleAt(event.clientX, event.clientY)
        }}
      >
        <video ref={videoRef} playsInline muted autoPlay />
        <canvas ref={canvasRef} />
        {live && <div ref={crossRef} className="crosshair" aria-hidden="true" />}
        {!ready && !live && (
          <p>No picture yet. Start the camera, or press Color bars — no upload needed.</p>
        )}
      </div>
      <div className={live ? 'image-live-bar is-live' : 'image-live-bar'}>
        <div className="orb" style={{ background: rgbCss(toneColor), width: 72, height: 72 }} />
        <p data-testid="image-readout">{readout}</p>
      </div>
    </div>
  )
}

let sampleSurface: HTMLCanvasElement | null = null

function sampleVideo(video: HTMLVideoElement, nx: number, ny: number, radius: number): RGB | null {
  const w = 180
  const h = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * w))
  if (!sampleSurface) sampleSurface = document.createElement('canvas')
  sampleSurface.width = w
  sampleSurface.height = h
  const ctx = sampleSurface.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, w, h)
  const reach = Math.max(1, Math.round(radius * (w / 640)))
  return averageRgb(neighborhood(ctx, w, h, nx * w, ny * h, reach))
}

function neighborhood(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
): RGB[] {
  const left = Math.max(0, Math.floor(x - radius))
  const top = Math.max(0, Math.floor(y - radius))
  const size = radius * 2 + 1
  const data = ctx.getImageData(left, top, Math.min(size, width - left), Math.min(size, height - top)).data
  const pixels: RGB[] = []
  for (let i = 0; i < data.length; i += 4) pixels.push({ r: data[i], g: data[i + 1], b: data[i + 2] })
  return pixels
}
