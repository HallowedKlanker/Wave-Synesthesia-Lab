import type { AudioEngine } from './engine'

export type FilterMode = 'lowpass' | 'bandpass' | 'highpass'
export type LfoTarget = 'filter' | 'pitch' | 'amp'

export type SynthSettings = {
  morph: number
  detune: number
  attack: number
  decay: number
  sustain: number
  release: number
  filterType: FilterMode
  cutoff: number
  resonance: number
  filterEnv: number
  filterAttack: number
  filterDecay: number
  filterSustain: number
  lfoRate: number
  lfoDepth: number
  lfoTarget: LfoTarget
  glide: number
  unison: number
  delay: number
  reverb: number
}

export const SYNTH_PRESETS: { name: string; settings: SynthSettings }[] = [
  {
    name: 'Orbit pad',
    settings: {
      morph: 0.35,
      detune: 8,
      attack: 0.18,
      decay: 0.4,
      sustain: 0.7,
      release: 0.8,
      filterType: 'lowpass',
      cutoff: 900,
      resonance: 6,
      filterEnv: 2400,
      filterAttack: 0.2,
      filterDecay: 0.5,
      filterSustain: 0.4,
      lfoRate: 0.15,
      lfoDepth: 400,
      lfoTarget: 'filter',
      glide: 0.08,
      unison: 8,
      delay: 0.28,
      reverb: 0.35,
    },
  },
  {
    name: 'Glass',
    settings: {
      morph: 0.05,
      detune: 4,
      attack: 0.01,
      decay: 0.7,
      sustain: 0.2,
      release: 1.1,
      filterType: 'bandpass',
      cutoff: 1800,
      resonance: 8,
      filterEnv: 1200,
      filterAttack: 0.01,
      filterDecay: 0.4,
      filterSustain: 0.3,
      lfoRate: 4.5,
      lfoDepth: 12,
      lfoTarget: 'pitch',
      glide: 0,
      unison: 0,
      delay: 0.4,
      reverb: 0.45,
    },
  },
  {
    name: 'Bass',
    settings: {
      morph: 0.55,
      detune: 6,
      attack: 0.01,
      decay: 0.2,
      sustain: 0.55,
      release: 0.25,
      filterType: 'lowpass',
      cutoff: 280,
      resonance: 10,
      filterEnv: 1600,
      filterAttack: 0.01,
      filterDecay: 0.18,
      filterSustain: 0.2,
      lfoRate: 0.2,
      lfoDepth: 0,
      lfoTarget: 'filter',
      glide: 0.05,
      unison: 4,
      delay: 0.05,
      reverb: 0.08,
    },
  },
]

type Voice = {
  midi: number
  oscs: OscillatorNode[]
  filter: BiquadFilterNode
  amp: GainNode
  hz: number
  bend: number
  timbre: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export class Synth {
  private ctx: AudioContext | null = null
  private input: GainNode | null = null
  private delay: DelayNode | null = null
  private delayGain: GainNode | null = null
  private reverb: ConvolverNode | null = null
  private reverbGain: GainNode | null = null
  private lfo: OscillatorNode | null = null
  private lfoGain: GainNode | null = null
  private lfoAmp: GainNode | null = null
  private waves: PeriodicWave[] = []
  private voices = new Map<number, Voice>()
  private lastHz = 0
  settings: SynthSettings = { ...SYNTH_PRESETS[0].settings }
  private started = false

  constructor(private engine: AudioEngine) {}

  private async ensure(): Promise<AudioContext> {
    if (this.started && this.ctx) return this.ctx
    const master = await this.engine.output()
    const ctx = master.context as AudioContext
    this.ctx = ctx
    this.input = ctx.createGain()
    this.input.gain.value = 0.22
    this.delay = ctx.createDelay(1)
    this.delay.delayTime.value = 0.28
    const feedback = ctx.createGain()
    feedback.gain.value = 0.35
    this.delayGain = ctx.createGain()
    this.delay.connect(feedback)
    feedback.connect(this.delay)
    this.delay.connect(this.delayGain)
    this.reverb = ctx.createConvolver()
    this.reverb.buffer = impulse(ctx, 1.6, 2.4)
    this.reverbGain = ctx.createGain()
    this.reverb.connect(this.reverbGain)
    this.lfo = ctx.createOscillator()
    this.lfo.type = 'sine'
    this.lfoGain = ctx.createGain()
    this.lfoAmp = ctx.createGain()
    this.lfo.connect(this.lfoGain)
    this.lfo.connect(this.lfoAmp)
    this.lfo.start()
    this.input.connect(this.delay)
    this.input.connect(this.reverb)
    this.input.connect(master)
    this.delayGain.connect(master)
    this.reverbGain.connect(master)
    this.waves = [0, 1, 2, 3].map((kind) => wave(ctx, kind))
    this.started = true
    this.applyBus()
    return ctx
  }

  set(partial: Partial<SynthSettings>): void {
    this.settings = { ...this.settings, ...partial }
    if (this.started) {
      this.applyBus()
      for (const voice of this.voices.values()) this.shape(voice)
    }
  }

  private applyBus(): void {
    if (!this.delay || !this.delayGain || !this.reverbGain || !this.lfo || !this.lfoGain || !this.lfoAmp) return
    this.delay.delayTime.value = 0.18 + this.settings.delay * 0.35
    this.delayGain.gain.value = this.settings.delay * 0.45
    this.reverbGain.gain.value = this.settings.reverb * 0.6
    this.lfo.frequency.value = Math.max(0.05, this.settings.lfoRate)
    this.lfoGain.gain.value = this.settings.lfoTarget === 'filter' ? this.settings.lfoDepth : 0
    this.lfoAmp.gain.value = this.settings.lfoTarget === 'amp' ? this.settings.lfoDepth / 4000 : 0
  }

  async noteOn(midi: number, hz: number, timbre = 0.55): Promise<void> {
    const ctx = await this.ensure()
    this.noteOff(midi)
    if (this.voices.size >= 8) {
      const oldest = this.voices.keys().next().value
      if (oldest !== undefined) this.noteOff(oldest)
    }
    const now = ctx.currentTime
    const filter = ctx.createBiquadFilter()
    const amp = ctx.createGain()
    amp.gain.value = 0.0001
    filter.connect(amp)
    amp.connect(this.input!)
    const oscs: OscillatorNode[] = []
    const count = 2 + (this.settings.unison > 0 ? 2 : 0)
    for (let i = 0; i < count; i++) {
      const osc = ctx.createOscillator()
      osc.connect(filter)
      oscs.push(osc)
    }
    const voice: Voice = { midi, oscs, filter, amp, hz, bend: 0, timbre }
    if (this.settings.glide > 0 && this.lastHz > 0) {
      for (const osc of oscs) osc.frequency.setValueAtTime(this.lastHz, now)
    }
    this.shape(voice)
    const peak = 0.9 / Math.sqrt(count)
    const { attack, decay, sustain, filterAttack, filterDecay, filterSustain, cutoff, filterEnv } = this.settings
    amp.gain.setValueAtTime(0.0001, now)
    amp.gain.exponentialRampToValueAtTime(peak, now + Math.max(0.005, attack))
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sustain), now + Math.max(0.01, attack) + decay)
    const open = clamp(cutoff + filterEnv * (0.35 + timbre), 80, 9000)
    filter.frequency.setValueAtTime(Math.max(40, cutoff), now)
    filter.frequency.exponentialRampToValueAtTime(open, now + Math.max(0.005, filterAttack))
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff + (open - cutoff) * filterSustain), now + filterAttack + filterDecay)
    if (this.settings.lfoTarget === 'filter') this.lfoGain?.connect(filter.frequency)
    if (this.settings.lfoTarget === 'amp') this.lfoAmp?.connect(amp.gain)
    for (const osc of oscs) osc.start()
    this.voices.set(midi, voice)
    this.lastHz = hz
  }

  express(midi: number, bendCents: number, timbre: number): void {
    const voice = this.voices.get(midi)
    if (!voice || !this.ctx) return
    voice.bend = bendCents
    voice.timbre = timbre
    this.shape(voice)
    const now = this.ctx.currentTime
    const open = clamp(this.settings.cutoff + this.settings.filterEnv * (0.25 + timbre), 80, 9000)
    voice.filter.frequency.setTargetAtTime(open, now, 0.03)
  }

  noteOff(midi: number): void {
    const voice = this.voices.get(midi)
    if (!voice || !this.ctx) return
    this.voices.delete(midi)
    const now = this.ctx.currentTime
    const release = Math.max(0.03, this.settings.release)
    try {
      this.lfoGain?.disconnect(voice.filter.frequency)
      this.lfoAmp?.disconnect(voice.amp.gain)
      voice.amp.gain.cancelScheduledValues(now)
      voice.amp.gain.setValueAtTime(Math.max(0.0001, voice.amp.gain.value), now)
      voice.amp.gain.exponentialRampToValueAtTime(0.0001, now + release)
      for (const osc of voice.oscs) osc.stop(now + release + 0.02)
    } catch {
      /* already stopped */
    }
  }

  stopAll(): void {
    for (const midi of [...this.voices.keys()]) this.noteOff(midi)
  }

  private shape(voice: Voice): void {
    const { morph, detune, filterType, resonance, unison, lfoTarget, lfoDepth } = this.settings
    const index = clamp(morph, 0, 0.999) * (this.waves.length - 1)
    const left = Math.floor(index)
    const waveAt = this.waves[left] ?? this.waves[0]
    voice.filter.type = filterType
    voice.filter.Q.value = resonance
    const cents = voice.bend + (lfoTarget === 'pitch' ? 0 : 0)
    voice.oscs.forEach((osc, i) => {
      if (waveAt) osc.setPeriodicWave(waveAt)
      const spread = i === 0 ? 0 : i === 1 ? detune : i === 2 ? -unison : unison
      osc.detune.setTargetAtTime(spread + cents, this.ctx?.currentTime ?? 0, this.settings.glide > 0 ? this.settings.glide : 0.02)
      const glide = this.settings.glide
      const hz = voice.hz * 2 ** (cents / 1200)
      if (glide > 0) osc.frequency.setTargetAtTime(hz, this.ctx?.currentTime ?? 0, glide)
      else osc.frequency.setTargetAtTime(hz, this.ctx?.currentTime ?? 0, 0.015)
    })
    if (lfoTarget === 'pitch' && this.lfoGain && voice.oscs[0]) {
      try {
        this.lfoGain.connect(voice.oscs[0].detune)
        this.lfoGain.gain.value = lfoDepth
      } catch {
        /* already connected */
      }
    }
  }
}

function wave(ctx: AudioContext, kind: number): PeriodicWave {
  const n = 24
  const real = new Float32Array(n)
  const imag = new Float32Array(n)
  for (let i = 1; i < n; i++) {
    const fall = i ** -0.7
    let amp = 0
    if (kind === 0) amp = i === 1 ? 1 : 0
    else if (kind === 1) amp = (i % 2 ? 1 : 0.15) / i
    else if (kind === 2) amp = 1 / i
    else amp = i === 1 ? 1 : i === 3 ? 0.55 : i === 5 ? 0.35 : i === 8 ? 0.2 : 0.04 / i
    imag[i] = amp * fall
  }
  return ctx.createPeriodicWave(real, imag)
}

function impulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay
  }
  return buffer
}
