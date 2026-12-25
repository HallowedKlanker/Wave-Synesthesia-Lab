import { ensembleGain, foldAudible, zetaChord, type FigureId } from '../lib/soundFigures'
import type { AudioEngine } from './engine'

type Nodes = {
  gain: GainNode
  analyser: AnalyserNode
  stop: () => void
  follow: (params: Record<string, number>, signal: number) => void
  pulse: (hz: number) => void
}

/**
 * One voice per figure. Voices share a compressor so an ensemble stays under the ceiling.
 * Each voice has its own analyser for the tile waveform.
 */
export class EquationEnsemble {
  private ctx: AudioContext | null = null
  private bus: GainNode | null = null
  private voices = new Map<FigureId, Nodes>()
  private playing = new Set<FigureId>()

  constructor(private engine: AudioEngine) {}

  analyser(id: FigureId): AnalyserNode | null {
    return this.voices.get(id)?.analyser ?? null
  }

  activeCount(): number {
    return this.playing.size
  }

  async play(id: FigureId, params: Record<string, number>): Promise<void> {
    const ctx = await this.engine.resume()
    const master = await this.engine.output()
    this.ensureBus(ctx, master)
    if (!this.voices.has(id)) this.voices.set(id, buildVoice(ctx, this.bus!, id, params))
    const voice = this.voices.get(id)!
    const now = ctx.currentTime
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setTargetAtTime(0.22, now, 0.04)
    this.playing.add(id)
    this.stage()
  }

  mute(id: FigureId): void {
    const voice = this.voices.get(id)
    this.playing.delete(id)
    if (!voice || !this.ctx) {
      this.stage()
      return
    }
    const now = this.ctx.currentTime
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setTargetAtTime(0, now, 0.05)
    this.stage()
  }

  follow(id: FigureId, params: Record<string, number>, signal: number): void {
    if (!this.playing.has(id)) return
    this.voices.get(id)?.follow(params, signal)
  }

  pulse(id: FigureId, hz: number): void {
    if (!this.playing.has(id)) return
    this.voices.get(id)?.pulse(hz)
  }

  stopAll(): void {
    for (const id of [...this.playing]) this.mute(id)
    for (const voice of this.voices.values()) voice.stop()
    this.voices.clear()
    this.playing.clear()
  }

  private ensureBus(ctx: AudioContext, master: GainNode): void {
    if (this.bus && this.ctx === ctx) return
    this.ctx = ctx
    const bus = ctx.createGain()
    bus.gain.value = ensembleGain(1)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.knee.value = 6
    limiter.ratio.value = 12
    limiter.attack.value = 0.004
    limiter.release.value = 0.16
    bus.connect(limiter)
    limiter.connect(master)
    this.bus = bus
  }

  private stage(): void {
    if (!this.bus || !this.ctx) return
    this.bus.gain.setTargetAtTime(ensembleGain(this.playing.size), this.ctx.currentTime, 0.06)
  }
}

function buildVoice(ctx: AudioContext, bus: GainNode, id: FigureId, params: Record<string, number>): Nodes {
  const gain = ctx.createGain()
  gain.gain.value = 0
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  gain.connect(analyser)
  analyser.connect(bus)

  const oscillators: OscillatorNode[] = []
  const extras: AudioNode[] = []
  let noise: AudioBufferSourceNode | null = null

  const tone = (type: OscillatorType, hz: number, level: number) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = hz
    g.gain.value = level
    osc.connect(g)
    g.connect(gain)
    osc.start()
    oscillators.push(osc)
    extras.push(g)
    return osc
  }

  if (id === 'pythagoras') tone('sine', 220, 0.7)
  else if (id === 'euler') tone('sine', 196, 0.65)
  else if (id === 'hilbert') tone('triangle', 110, 0.35)
  else if (id === 'turing') tone('sine', 72, 0.55)
  else if (id === 'mandelbrot') {
    const carrier = tone('sine', 55, 0.5)
    const mod = ctx.createOscillator()
    const modGain = ctx.createGain()
    mod.frequency.value = 2.2
    modGain.gain.value = 18
    mod.connect(modGain)
    modGain.connect(carrier.frequency)
    mod.start()
    oscillators.push(mod)
  } else if (id === 'lorenz') tone('sine', 180, 0.45)
  else if (id === 'lissajous') {
    const carrier = tone('sine', 220, 0.4)
    const mod = ctx.createOscillator()
    const modGain = ctx.createGain()
    mod.frequency.value = 3
    modGain.gain.value = 12
    mod.connect(modGain)
    modGain.connect(carrier.frequency)
    mod.start()
    oscillators.push(mod)
  } else if (id === 'newton') {
    ;[262, 294, 330, 392, 440, 523].forEach((hz) => tone('sine', hz, 0.12))
  } else if (id === 'riemann') {
    zetaChord().forEach((hz) => tone('sine', hz, 0.07))
  } else if (id === 'penrose') {
    ;[392, 494, 587, 740].forEach((hz) => tone('triangle', hz, 0.1))
  } else if (id === 'fourier') {
    ;[1, 3, 5, 7, 9].forEach((k) => tone(k === 1 ? 'sawtooth' : 'square', 110 * k, 0.08 / k))
  } else if (id === 'gauss' || id === 'voronoi') {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = id === 'gauss' ? 800 : 420
    filter.Q.value = id === 'gauss' ? 4 : 8
    noise.connect(filter)
    filter.connect(gain)
    noise.start()
    extras.push(filter)
  }

  const follow = (next: Record<string, number>, signal: number) => {
    const now = ctx.currentTime
    const lead = oscillators[0]
    if (!lead) return
    if (id === 'pythagoras') lead.frequency.setTargetAtTime(160 + (next.alpha ?? 45) * 3.2, now, 0.08)
    if (id === 'euler') lead.frequency.setTargetAtTime(140 + (Math.sin(signal) * 0.5 + 0.5) * 280, now, 0.05)
    if (id === 'lorenz') lead.frequency.setTargetAtTime(foldAudible(140 + signal * 8), now, 0.06)
    if (id === 'lissajous') {
      lead.frequency.setTargetAtTime(160 + (next.a ?? 3) * 28, now, 0.08)
      if (oscillators[1]) oscillators[1].frequency.setTargetAtTime(next.b ?? 2, now, 0.08)
    }
    if (id === 'hilbert') lead.frequency.setTargetAtTime(90 + (next.order ?? 4) * 12, now, 0.1)
    if (id === 'turing') lead.frequency.setTargetAtTime(64 + (next.feed ?? 0.037) * 400, now, 0.12)
    if (id === 'gauss' && extras[0] && 'frequency' in extras[0]) {
      ;(extras[0] as BiquadFilterNode).frequency.setTargetAtTime(300 + (next.sigma ?? 0.7) * 900, now, 0.08)
    }
    if (id === 'fourier') {
      const count = Math.round(next.harmonics ?? 4)
      oscillators.forEach((_osc, index) => {
        const g = extras[index] as GainNode
        g.gain.setTargetAtTime(index < count ? 0.08 / (index + 1) : 0, now, 0.05)
      })
    }
  }

  const pulse = (hz: number) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    const now = ctx.currentTime
    osc.type = id === 'cantor' || id === 'pascal' ? 'square' : id === 'koch' || id === 'euclid' ? 'triangle' : 'sine'
    osc.frequency.value = foldAudible(hz)
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(0.28, now + 0.012)
    g.gain.exponentialRampToValueAtTime(0.001, now + (id === 'sierpinski' ? 0.12 : 0.28))
    osc.connect(g)
    g.connect(gain)
    osc.start(now)
    osc.stop(now + 0.32)
  }

  follow(params, 0)

  return {
    gain,
    analyser,
    follow,
    pulse,
    stop: () => {
      const now = ctx.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.03)
      oscillators.forEach((osc) => {
        try {
          osc.stop(now + 0.08)
        } catch {
          /* already stopped */
        }
      })
      try {
        noise?.stop(now + 0.08)
      } catch {
        /* already stopped */
      }
    },
  }
}
