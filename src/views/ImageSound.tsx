import { useEffect, useRef, useState } from 'react'
import { rgbCss, type RGB } from '../lib/color'
import { averageRgb, colorToTone } from '../lib/imageTone'
import { formatHz, prettifyNote } from '../lib/notes'
import { useLab } from '../state/LabContext'

export function ImageSound() {
  const { engine, setLiveNotes, setPrimary } = useLab()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [radius, setRadius] = useState(4)
  const [quantize, setQuantize] = useState(false)
  const [ready, setReady] = useState(false)
  const [readout, setReadout] = useState('Load an image or open the camera, then drag across it.')
  const [toneColor, setToneColor] = useState<RGB>({ r: 40, g: 40, b: 44 })
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    return () => {
      engine.stopTone('image')
      engine.setNoise(0)
    }
  }, [engine])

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
    setReadout('Drag across the bars.')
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
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const max = 900
      const scale = Math.min(1, max / Math.max(image.width, image.height))
      paint(image, Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
      URL.revokeObjectURL(url)
    }
    image.src = url
  }

  async function camera() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    const video = document.createElement('video')
    video.srcObject = stream
    video.playsInline = true
    await video.play()
    videoRef.current = video
    paint(video, video.videoWidth || 640, video.videoHeight || 480)
  }

  function sampleAt(clientX: number, clientY: number) {
    const canvas = canvasRef.current
    if (!canvas || !ready) return
    const rect = canvas.getBoundingClientRect()
    const x = ((clientX - rect.left) / rect.width) * canvas.width
    const y = ((clientY - rect.top) / rect.height) * canvas.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const pixels = neighborhood(ctx, canvas.width, canvas.height, x, y, radius)
    void playColor(averageRgb(pixels))
  }

  async function playColor(rgb: RGB) {
    const tone = colorToTone(rgb, quantize, 0)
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

  async function scan(asChord: boolean) {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const y = Math.floor(canvas.height / 2)
    const count = 12
    const colors: RGB[] = []
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count) * canvas.width
      colors.push(averageRgb(neighborhood(ctx, canvas.width, canvas.height, x, y, radius)))
    }
    const tones = colors
      .map((color) => colorToTone(color, quantize, 0))
      .filter((tone) => tone.frequency)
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
      <header className="view-head">
        <div className="kicker">Image to sound</div>
        <h1>Drag across a picture. Hear the hue.</h1>
        <p className="lede">
          A saturated color is matched to the nearest spectral wavelength, then lowered by octaves into a tone that glides as you move. Grays have no hue, so they do not invent a pitch: the volume falls and a little noise stands in.
        </p>
      </header>
      <div className="chips">
        <label className="btn btn-primary">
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
        <button type="button" className="btn" data-testid="image-demo" onClick={() => paintDemo()}>
          Color bars
        </button>
        <button type="button" className="btn" onClick={() => void camera()}>
          Camera
        </button>
        <button type="button" className="btn" disabled={!ready} onClick={() => void scan(false)}>
          Scan as melody
        </button>
        <button type="button" className="btn" disabled={!ready} onClick={() => void scan(true)}>
          Scan as chord
        </button>
        <button type="button" className={quantize ? 'chip active' : 'chip'} onClick={() => setQuantize((value) => !value)}>
          Quantize to C major
        </button>
      </div>
      <label className="field">
        <span className="field-label">Sample radius {radius}px</span>
        <input type="range" min={1} max={16} value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
      </label>
      <div
        className="image-stage"
        data-testid="image-stage"
        onPointerDown={(event) => sampleAt(event.clientX, event.clientY)}
        onPointerMove={(event) => {
          if (event.buttons === 1 || event.pointerType === 'touch') sampleAt(event.clientX, event.clientY)
        }}
      >
        <canvas ref={canvasRef} />
        {!ready && <p>No image yet.</p>}
      </div>
      <div className="orb-block">
        <div className="orb" style={{ background: rgbCss(toneColor), width: 72, height: 72 }} />
        <p data-testid="image-readout">{readout}</p>
      </div>
    </div>
  )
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
