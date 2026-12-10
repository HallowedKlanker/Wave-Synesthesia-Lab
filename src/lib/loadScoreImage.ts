import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { rasterFromRgba, type Raster } from './omr'

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not read that image'))
    image.src = url
  })
}

export async function rasterFromBitmap(source: CanvasImageSource, width: number, height: number, skewDegrees = 0): Promise<Raster> {
  const maxEdge = 1400
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not read that image')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w / 2, h / 2)
  if (skewDegrees) ctx.rotate((skewDegrees * Math.PI) / 180)
  ctx.drawImage(source, -w / 2, -h / 2, w, h)
  ctx.restore()
  return rasterFromRgba(w, h, ctx.getImageData(0, 0, w, h).data)
}

export async function rasterFromImageFile(file: Blob, skewDegrees = 0): Promise<Raster> {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    return rasterFromBitmap(image, image.naturalWidth, image.naturalHeight, skewDegrees)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function rasterFromPdf(data: ArrayBuffer, pageNumber: number): Promise<{ raster: Raster; pages: number }> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise
  const pageNo = Math.min(Math.max(1, pageNumber), doc.numPages)
  const page = await doc.getPage(pageNo)
  const base = page.getViewport({ scale: 1 })
  const scale = base.width >= 900 ? 1 : Math.min(2, 1200 / Math.max(1, base.width))
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(viewport.width))
  canvas.height = Math.max(1, Math.round(viewport.height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not draw that PDF page')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return { raster: rasterFromRgba(canvas.width, canvas.height, ctx.getImageData(0, 0, canvas.width, canvas.height).data), pages: doc.numPages }
}

export async function transcribeRemote(url: string, file: Blob, filename: string): Promise<Uint8Array> {
  const endpoint = url.replace(/\/$/, '') + '/transcribe'
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'X-Filename': filename },
    body: file,
  })
  if (!response.ok) {
    const text = await response.text()
    let message = text.slice(0, 180) || 'Remote recognizer failed'
    try {
      const parsed = JSON.parse(text) as { error?: string }
      if (parsed.error) message = parsed.error
    } catch {
      /* the body was already plain text */
    }
    throw new Error(message)
  }
  return new Uint8Array(await response.arrayBuffer())
}
