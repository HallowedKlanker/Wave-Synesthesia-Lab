type Voice = { osc: OscillatorNode; gain: GainNode }

/**
 * One Web Audio graph for the whole lab.
 * Tones are sines, so the spectrum and the superposition match the math on screen.
 * The microphone analyser is kept off the speakers.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private masterGain = 0.25
  private voices = new Map<string, Voice>()
  private bufferSource: AudioBufferSourceNode | null = null
  private mic: { stream: MediaStream; analyser: AnalyserNode; source: MediaStreamAudioSourceNode } | null = null
  private noiseSource: AudioBufferSourceNode | null = null
  private noiseGain: GainNode | null = null

  getAnalyser(): AnalyserNode | null {
    return this.analyser
  }

  get sampleRate(): number {
    return this.ctx?.sampleRate ?? 48000
  }

  get currentTime(): number {
    return this.ctx?.currentTime ?? 0
  }

  async output(): Promise<GainNode> {
    await this.resume()
    return this.master!
  }

  async resume(): Promise<AudioContext> {
    if (!this.ctx) {
      const ctx = new AudioContext()
      const master = ctx.createGain()
      master.gain.value = this.masterGain
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.78
      analyser.minDecibels = -100
      analyser.maxDecibels = -14
      master.connect(analyser)
      analyser.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      this.analyser = analyser
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    return this.ctx
  }

  setMasterGain(value: number): void {
    this.masterGain = value
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.03)
    }
  }

  async playTone(id: string, frequency: number, options?: { duration?: number; gain?: number }): Promise<void> {
    if (!(frequency > 0)) return
    const ctx = await this.resume()
    this.stopTone(id)
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequency
    const level = options?.gain ?? 0.3
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(level, now + 0.018)
    osc.connect(gain)
    gain.connect(this.master!)
    osc.start()
    this.voices.set(id, { osc, gain })
    osc.onended = () => {
      if (this.voices.get(id)?.osc === osc) this.voices.delete(id)
    }
    if (options?.duration && options.duration > 0) {
      const stopAt = now + options.duration
      gain.gain.setValueAtTime(level, Math.max(now + 0.02, stopAt))
      gain.gain.linearRampToValueAtTime(0, stopAt + 0.05)
      osc.stop(stopAt + 0.06)
    }
  }

  stopTone(id: string): void {
    const voice = this.voices.get(id)
    this.voices.delete(id)
    if (!voice || !this.ctx) return
    const now = this.ctx.currentTime
    try {
      voice.gain.gain.cancelScheduledValues(now)
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now)
      voice.gain.gain.linearRampToValueAtTime(0, now + 0.03)
      voice.osc.stop(now + 0.04)
    } catch {
      /* The oscillator may already have been stopped. */
    }
  }

  /** Move an already-playing sine, or start one, so a color can glide instead of retriggering. */
  async glideTone(id: string, frequency: number, gain = 0.18): Promise<void> {
    if (!(frequency > 0)) return
    const ctx = await this.resume()
    let voice = this.voices.get(id)
    if (!voice) {
      const osc = ctx.createOscillator()
      const node = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency
      node.gain.value = 0
      osc.connect(node)
      node.connect(this.master!)
      osc.start()
      voice = { osc, gain: node }
      this.voices.set(id, voice)
      osc.onended = () => {
        if (this.voices.get(id)?.osc === osc) this.voices.delete(id)
      }
    }
    const now = ctx.currentTime
    voice.osc.frequency.cancelScheduledValues(now)
    voice.osc.frequency.setTargetAtTime(frequency, now, 0.045)
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setTargetAtTime(gain, now, 0.04)
  }

  async scheduleTone(frequency: number, when: number, duration: number, gain = 0.18): Promise<void> {
    if (!(frequency > 0) || !(duration > 0)) return
    const ctx = await this.resume()
    const osc = ctx.createOscillator()
    const node = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequency
    osc.connect(node)
    node.connect(this.master!)
    const start = Math.max(ctx.currentTime + 0.02, when)
    const stop = start + duration
    node.gain.setValueAtTime(0, start)
    node.gain.linearRampToValueAtTime(gain, start + 0.015)
    node.gain.setValueAtTime(gain, Math.max(start + 0.02, stop - 0.04))
    node.gain.linearRampToValueAtTime(0, stop)
    osc.start(start)
    osc.stop(stop + 0.02)
  }

  async playChord(frequencies: number[], duration = 2): Promise<void> {
    const level = 0.28 / Math.sqrt(Math.max(1, frequencies.length))
    await Promise.all(
      frequencies.map((frequency, index) => this.playTone(`chord-${index}`, frequency, { duration, gain: level })),
    )
    for (const id of [...this.voices.keys()]) {
      if (!id.startsWith('chord-')) continue
      const index = Number(id.slice('chord-'.length))
      if (index >= frequencies.length) this.stopTone(id)
    }
  }

  async playSamples(samples: Float32Array, sampleRate: number): Promise<void> {
    const ctx = await this.resume()
    if (this.bufferSource) {
      try {
        this.bufferSource.stop()
      } catch {
        /* already stopped */
      }
    }
    const buffer = ctx.createBuffer(1, samples.length, sampleRate)
    buffer.getChannelData(0).set(samples)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.master!)
    source.start()
    this.bufferSource = source
    source.onended = () => {
      if (this.bufferSource === source) this.bufferSource = null
    }
  }

  stopSamples(): void {
    if (!this.bufferSource) return
    try {
      this.bufferSource.stop()
    } catch {
      /* already stopped */
    }
    this.bufferSource = null
  }

  async setNoise(level: number): Promise<void> {
    const ctx = await this.resume()
    if (!this.noiseSource || !this.noiseGain) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const gain = ctx.createGain()
      gain.gain.value = 0
      source.connect(gain)
      gain.connect(this.master!)
      source.start()
      this.noiseSource = source
      this.noiseGain = gain
    }
    this.noiseGain.gain.setTargetAtTime(Math.max(0, level), ctx.currentTime, 0.05)
  }

  stopAll(): void {
    for (const id of [...this.voices.keys()]) this.stopTone(id)
    this.stopSamples()
    if (this.noiseGain && this.ctx) this.noiseGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03)
  }

  async startMic(): Promise<AnalyserNode> {
    await this.resume()
    this.stopMic()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    const source = this.ctx!.createMediaStreamSource(stream)
    const analyser = this.ctx!.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.5
    source.connect(analyser)
    this.mic = { stream, analyser, source }
    return analyser
  }

  stopMic(): void {
    if (!this.mic) return
    this.mic.source.disconnect()
    for (const track of this.mic.stream.getTracks()) track.stop()
    this.mic = null
  }
}

let singleton: AudioEngine | null = null

export function getAudioEngine(): AudioEngine {
  if (!singleton) singleton = new AudioEngine()
  return singleton
}
