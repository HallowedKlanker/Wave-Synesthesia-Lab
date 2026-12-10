const ROOMS = [
  { id: 'sound', title: 'Sound → light', text: 'A note, lifted by octaves, becomes a color.' },
  { id: 'light', title: 'Light → sound', text: 'A wavelength, halved by octaves, becomes a tone.' },
  { id: 'voice', title: 'Voiceprint', text: 'Pitch, brightness, and formants of a voice or a bird.' },
  { id: 'image', title: 'Image → sound', text: 'Drag across a picture and hear its hues.' },
  { id: 'score', title: 'Score', text: 'MusicXML, MIDI, ABC, tab, or a photo of a printed page.' },
  { id: 'fractal', title: 'Living fractal', text: 'A set that moves with the notes and the octave count.' },
  { id: 'patterns', title: 'Spirals', text: 'Ulam, Sacks, Fibonacci, and the harmonic series.' },
  { id: 'fifths', title: 'Circle of fifths', text: 'Keys as colors, and a chaos game on the circle.' },
  { id: 'schumann', title: 'Schumann', text: 'The cavity modes, as a model, heard and seen.' },
  { id: 'spectrum', title: 'Any wave', text: 'From ELF to gamma, folded onto one hue and one tone.' },
  { id: 'resonance', title: 'Resonance', text: 'Chords, beats, Lissajous, and a Chladni plate.' },
  { id: 'theory', title: 'The mapping', text: 'Why this is octave equivalence, not physical identity.' },
]

export function Home({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <div className="view" data-view="home">
      <header className="view-head">
        <div className="kicker">Wave Synesthesia Lab</div>
        <h1>Hear a color. See a note.</h1>
        <p className="lede">
          Sound and light are different waves. This lab folds them together by octaves, so a pitch and a hue can share a number without pretending to be the same thing. It runs in the browser, installs as an app, and works offline after the first visit.
        </p>
      </header>
      <div className="home-grid">
        {ROOMS.map((room) => (
          <button key={room.id} type="button" className="home-card" onClick={() => onOpen(room.id)}>
            <span className="kicker">{room.id}</span>
            <strong>{room.title}</strong>
            <span>{room.text}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
