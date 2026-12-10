import { useEffect, useRef } from 'react'
import { rgbToHex } from '../lib/color'
import { pitchColor } from '../lib/colorAggregate'
import { averageOctaves, driveFromOctaves } from '../lib/fractalDrive'
import { juliaCFromFrequency } from '../lib/fractal'
import { soundToLight } from '../lib/spectrum'

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform vec2 uC;
uniform float uPower;
uniform float uIter;
uniform float uZoom;
uniform vec2 uCenter;
uniform vec3 uA;
uniform vec3 uB;
uniform float uJulia;
uniform float uTime;
vec2 cpow(vec2 z, float p) {
  float r = length(z);
  if (r < 0.0001) return vec2(0.0);
  float a = atan(z.y, z.x);
  float rp = pow(r, p);
  return vec2(rp * cos(a * p), rp * sin(a * p));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 z0 = uv * uZoom + uCenter;
  vec2 z = uJulia > 0.5 ? z0 : vec2(0.0);
  vec2 c = uJulia > 0.5 ? uC : z0;
  float i = 0.0;
  for (int n = 0; n < 96; n++) {
    if (i >= uIter) break;
    z = cpow(z, uPower) + c;
    if (dot(z, z) > 16.0) break;
    i += 1.0;
  }
  float t = i / max(uIter, 1.0);
  float band = fract(t * 5.0 + uTime * 0.04);
  vec3 col = mix(uA, uB, band);
  if (i >= uIter - 0.5) col *= 0.07;
  else col *= 0.4 + 0.7 * t;
  gl_FragColor = vec4(col, 1.0);
}
`

export type LiveNote = { frequency: number; velocity?: number }

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export function LiveField({
  notes,
  julia,
}: {
  notes: LiveNote[]
  julia: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const notesRef = useRef(notes)
  const juliaRef = useRef(julia)
  notesRef.current = notes
  juliaRef.current = julia

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false })
    if (!gl) return
    const vs = compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return
    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uniform = (name: string) => gl.getUniformLocation(program, name)
    let cRe = -0.7
    let cIm = 0.27
    let frame = 0
    let running = true
    const draw = (now: number) => {
      if (!running) return
      const parent = canvas.parentElement
      const width = Math.max(2, Math.floor(parent?.clientWidth || 640))
      const height = Math.max(2, Math.floor(parent?.clientHeight || 480))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
      }
      const playing = notesRef.current.filter((note) => note.frequency > 0)
      const source = playing.length > 0 ? playing : [{ frequency: 440, velocity: 1 }]
      let re = 0
      let im = 0
      let weight = 0
      const octaves: number[] = []
      for (const note of source) {
        const c = juliaCFromFrequency(note.frequency)
        const w = note.velocity ?? 1
        re += c.re * w
        im += c.im * w
        weight += w
        octaves.push(soundToLight(note.frequency).octaves)
      }
      const targetRe = re / weight
      const targetIm = im / weight
      cRe += (targetRe - cRe) * 0.04
      cIm += (targetIm - cIm) * 0.04
      const drive = driveFromOctaves(averageOctaves(octaves))
      const first = pitchColor(source[0].frequency)
      const second = pitchColor(source[Math.min(source.length - 1, 1)].frequency)
      const time = now / 1000
      gl.useProgram(program)
      gl.uniform2f(uniform('uRes'), width, height)
      gl.uniform2f(uniform('uC'), cRe + 0.03 * Math.sin(time * 0.35), cIm + 0.03 * Math.cos(time * 0.27))
      gl.uniform1f(uniform('uPower'), drive.power)
      gl.uniform1f(uniform('uIter'), drive.iterations)
      gl.uniform1f(uniform('uZoom'), drive.zoom)
      gl.uniform2f(uniform('uCenter'), juliaRef.current ? 0 : -0.55, 0)
      gl.uniform3f(uniform('uA'), first.r / 255, first.g / 255, first.b / 255)
      gl.uniform3f(uniform('uB'), second.r / 255, second.g / 255, second.b / 255)
      gl.uniform1f(uniform('uJulia'), juliaRef.current ? 1 : 0)
      gl.uniform1f(uniform('uTime'), time)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      const read = canvas.parentElement?.querySelector('[data-testid="fractal-readout"]')
      if (read) {
        const oct = averageOctaves(octaves)
        read.textContent = `${oct.toFixed(2)} octaves → ${drive.iterations} iterations, power ${drive.power.toFixed(2)}, zoom ${drive.zoom.toFixed(2)} · ${rgbToHex(first)}`
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      running = false
      cancelAnimationFrame(frame)
    }
  }, [])

  return <canvas ref={ref} data-testid="live-fractal" aria-label="Animated fractal colored by the current notes" />
}
