import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { getAudioEngine, type AudioEngine } from '../audio/engine'
import type { ColorMode } from '../lib/colorAggregate'
import { noteToFrequency, parseNote } from '../lib/notes'

export type LiveNote = { frequency: number; velocity: number }

export type Tone = {
  id: string
  frequency: number
  label: string
}

type Lab = {
  primary: Tone
  chord: Tone[]
  volume: number
  stopToken: number
  colorMode: ColorMode
  liveNotes: LiveNote[]
  engine: AudioEngine
  setVolume: (value: number) => void
  setPrimary: (frequency: number, label: string) => void
  setChord: (tones: Tone[]) => void
  setColorMode: (mode: ColorMode) => void
  setLiveNotes: (notes: LiveNote[]) => void
  stopAudio: () => void
}

const Ctx = createContext<Lab | null>(null)

function tone(label: string): Tone {
  return { id: label, frequency: noteToFrequency(label), label }
}

function initialPrimary(): Tone {
  if (typeof window !== 'undefined') {
    const requested = new URLSearchParams(window.location.search).get('note')
    if (requested) {
      const parsed = parseNote(requested)
      if (parsed) return { id: parsed.label, frequency: parsed.frequency, label: parsed.label }
    }
  }
  return tone('A4')
}

export function LabProvider({ children }: { children: ReactNode }) {
  const engine = useMemo(() => getAudioEngine(), [])
  const [primary, setPrimaryState] = useState<Tone>(initialPrimary)
  const [chord, setChord] = useState<Tone[]>([tone('A3'), tone('C#4'), tone('E4')])
  const [volume, setVolumeState] = useState(0.25)
  const [stopToken, setStopToken] = useState(0)
  const [colorMode, setColorMode] = useState<ColorMode>('note')
  const [liveNotes, setLiveNotes] = useState<LiveNote[]>([])

  const setVolume = (value: number) => {
    setVolumeState(value)
    engine.setMasterGain(value)
  }

  const setPrimary = useCallback((frequency: number, label: string) => {
    setPrimaryState({ id: `${label}@${frequency.toFixed(4)}`, frequency, label })
  }, [])

  const stopAudio = () => {
    engine.stopAll()
    engine.stopMic()
    setLiveNotes([])
    setStopToken((value) => value + 1)
  }

  const value: Lab = {
    primary,
    chord,
    volume,
    stopToken,
    colorMode,
    liveNotes,
    engine,
    setVolume,
    setPrimary,
    setChord,
    setColorMode,
    setLiveNotes,
    stopAudio,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useLab(): Lab {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useLab must be used within LabProvider')
  return ctx
}
