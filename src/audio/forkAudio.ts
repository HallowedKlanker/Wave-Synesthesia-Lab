import type { AudioEngine } from './engine'

type Ringing = {
  id: string
  fundamental: OscillatorNode
  overtone: OscillatorNode
  nodes: AudioNode[]
  oscillators: OscillatorNode[]
}

/** Struck tuning forks. Each strike ramps in, then decays. A limiter keeps two forks from clipping. */
export class ForkAudio {
  private ctx: AudioContext | null = null
  private bus: GainNode | null = null
  private ringing: Ringing[] = []

  constructor(private engine: AudioEngine) {}

  async strike(frequency: number, velocity: number, sustain: number, gain = 0.28, id = 'fork'): Promise<void> {
    if (!(frequency > 0)) return
    const ctx = await this.engine.resume()
    const master = await this.engine.output()
    this.ensure(ctx, master)
    const now = ctx.currentTime
    const peak = Math.max(0.02, Math.min(1, velocity)) * gain
    const voice = ctx.createGain()
    voice.gain.setValueAtTime(0.0001, now)
    voice.gain.exponentialRampToValueAtTime(peak, now + 0.012)
    voice.gain.exponentialRampToValueAtTime(0.0008, now + sustain)
    voice.connect(this.bus!)

    const fundamental = ctx.createOscillator()
    fundamental.type = 'sine'
    fundamental.frequency.value = frequency
    fundamental.connect(voice)
    fundamental.start(now)
    fundamental.stop(now + sustain + 0.05)

    const strike = ctx.createOscillator()
    const strikeGain = ctx.createGain()
    strike.type = 'sine'
    strike.frequency.value = frequency * 6.25
    strikeGain.gain.setValueAtTime(0.0001, now)
    strikeGain.gain.exponentialRampToValueAtTime(peak * 0.45, now + 0.006)
    strikeGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16)
    strike.connect(strikeGain)
    strikeGain.connect(this.bus!)
    strike.start(now)
    strike.stop(now + 0.2)

    this.ringing.push({
      id,
      fundamental,
      overtone: strike,
      nodes: [voice, strikeGain],
      oscillators: [fundamental, strike],
    })
  }

  /** Glide a ringing fork to a new pitch without restarting the strike. */
  retune(id: string, frequency: number): void {
    if (!this.ctx || !(frequency > 0)) return
    const now = this.ctx.currentTime
    for (const voice of this.ringing) {
      if (voice.id !== id) continue
      voice.fundamental.frequency.setTargetAtTime(frequency, now, 0.03)
      voice.overtone.frequency.setTargetAtTime(frequency * 6.25, now, 0.03)
    }
  }

  stopAll(): void {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    for (const voice of this.ringing) {
      for (const node of voice.nodes) {
        if (node instanceof GainNode) {
          node.gain.cancelScheduledValues(now)
          node.gain.setTargetAtTime(0.0001, now, 0.02)
        }
      }
      for (const osc of voice.oscillators) {
        try {
          osc.stop(now + 0.06)
        } catch {
          /* already stopped */
        }
      }
    }
    this.ringing = []
  }

  private ensure(ctx: AudioContext, master: GainNode): void {
    if (this.bus && this.ctx === ctx) return
    this.ctx = ctx
    const bus = ctx.createGain()
    bus.gain.value = 0.9
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -16
    limiter.knee.value = 4
    limiter.ratio.value = 14
    limiter.attack.value = 0.003
    limiter.release.value = 0.12
    bus.connect(limiter)
    limiter.connect(master)
    this.bus = bus
  }
}
