export const VIEWS = [
  { id: 'home', index: '00', label: 'Home', hint: 'Start here', title: 'Home', text: 'Tap a note and see its color.', group: 'Start' },
  { id: 'sound', index: '01', label: 'Sound → Light', hint: 'Tap a key, see a color', title: 'Sound → light', text: 'Tap a key or drag the scratch pad. The pitch becomes a color.', group: 'See and hear' },
  { id: 'light', index: '02', label: 'Light → Sound', hint: 'Color to tone', title: 'Light → sound', text: 'Pick a wavelength. It is lowered by octaves into a note.', group: 'See and hear' },
  { id: 'voice', index: '03', label: 'Voiceprint', hint: 'Timbre and birdsong', title: 'Voiceprint', text: 'A voice or a bird, traced into color. A demo plays with no microphone.', group: 'See and hear' },
  {
    id: 'image',
    index: '04',
    label: 'Color → Sound',
    hint: 'Image and live camera',
    title: 'Color → Sound (image & camera)',
    text: 'Point the camera, or drag across a picture. The hue becomes a gliding tone.',
    group: 'See and hear',
  },
  { id: 'score', index: '05', label: 'Score', hint: 'XML, MIDI, ABC, tab', title: 'Score', text: 'MusicXML, MIDI, ABC, tab, or a photo of a printed page.', group: 'Music' },
  { id: 'fractal', index: '06', label: 'Living fractal', hint: 'Moves with the notes', title: 'Living fractal', text: 'A set that moves with the notes and the octave count.', group: 'Patterns' },
  { id: 'patterns', index: '07', label: 'Spirals', hint: 'Ulam, Sacks, Fibonacci', title: 'Spirals', text: 'Ulam, Sacks, Fibonacci, and the harmonic series.', group: 'Patterns' },
  { id: 'fifths', index: '08', label: 'Circle of fifths', hint: 'Keys and chaos game', title: 'Circle of fifths', text: 'Keys as colors, and a chaos game on the circle.', group: 'Patterns' },
  { id: 'schumann', index: '09', label: 'Schumann', hint: 'Sonogram and moon', title: 'Schumann', text: 'The cavity modes, as a model, heard and seen, plus the moon.', group: 'The world' },
  { id: 'spectrum', index: '10', label: 'Any wave', hint: 'ELF to gamma', title: 'Any wave', text: 'From ELF to gamma, folded onto one hue and one tone.', group: 'The world' },
  { id: 'resonance', index: '11', label: 'Resonance', hint: 'Chords and beats', title: 'Resonance', text: 'Chords, beats, Lissajous, and a Chladni plate.', group: 'Go further' },
  { id: 'equation', index: '12', label: 'Equations', hint: 'Plot and sonify', title: 'Equations', text: 'Plot an expression and hear it.', group: 'Go further' },
  { id: 'theory', index: '13', label: 'The mapping', hint: 'How it works', title: 'The mapping', text: 'Why this is octave equivalence, not physical identity.', group: 'How it works' },
  { id: 'soundeq', index: '14', label: 'Equations of Sound', hint: 'Figures you can hear', title: 'Equations of Sound', text: 'Twenty-four figures, each with its own picture and sound. Play several at once.', group: 'Go further' },
  { id: 'fork', index: '15', label: 'Tuning fork', hint: 'Strike and feel the pitch', title: 'Tuning fork', text: 'Strike a fork at any frequency. Compare 432 and 440 and hear the beats.', group: 'Go further' },
] as const

export type ViewId = (typeof VIEWS)[number]['id']

export const NAV_GROUPS = [...new Set(VIEWS.map((view) => view.group))]

export function demoUrl(): string {
  const url = new URL(window.location.href)
  const path = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '')
  url.pathname = `${path}demo/`
  url.hash = ''
  url.search = ''
  return url.href
}
