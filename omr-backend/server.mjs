import { spawn } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const port = Number(process.env.PORT || 8787)
const audiveris = process.env.AUDIVERIS_BIN || 'audiveris'

function send(res, status, body, type) {
  res.writeHead(status, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Filename',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  })
  res.end(body)
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(stderr)
      else reject(new Error(stderr.slice(-500) || command + ' exited ' + code))
    })
  })
}

async function transcribe(bytes, filename) {
  const dir = join(tmpdir(), 'omr-' + Date.now())
  const safe = (filename || 'page.png').replace(/[^A-Za-z0-9._-]/g, '_')
  const input = join(dir, safe)
  await mkdir(dir, { recursive: true })
  try {
    await writeFile(input, bytes)
    await run(audiveris, ['-batch', '-export', '-output', dir, input])
    const names = await readdir(dir)
    const found = names.find((name) => /\.(musicxml|xml|mxl)$/i.test(name))
    if (!found) throw new Error('Audiveris finished without a MusicXML file')
    return { name: found, bytes: await readFile(join(dir, found)) }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    send(res, 204, '', 'text/plain')
    return
  }
  if (req.url === '/health') {
    send(res, 200, JSON.stringify({ ok: true, audiveris }), 'application/json')
    return
  }
  if (req.method === 'POST' && req.url === '/transcribe') {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const bytes = Buffer.concat(chunks)
    try {
      const result = await transcribe(bytes, req.headers['x-filename'])
      const xml = /\.mxl$/i.test(result.name) ? 'application/vnd.recordare.musicxml' : 'application/xml'
      send(res, 200, result.bytes, xml)
    } catch (err) {
      const missing = err && err.code === 'ENOENT'
      const message = missing
        ? 'Audiveris is not installed. Set AUDIVERIS_BIN or leave the app URL empty to use the built-in reader.'
        : err instanceof Error
          ? err.message
          : 'Transcription failed'
      send(res, missing ? 501 : 500, JSON.stringify({ error: message }), 'application/json')
    }
    return
  }
  send(res, 404, JSON.stringify({ error: 'Use GET /health or POST /transcribe' }), 'application/json')
}).listen(port, () => {
  console.log('OMR backend on http://127.0.0.1:' + port + ' using ' + audiveris)
})
