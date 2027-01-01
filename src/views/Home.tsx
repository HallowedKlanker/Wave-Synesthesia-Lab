import { demoUrl, NAV_GROUPS, VIEWS, type ViewId } from '../catalog'
import { rgbToHex, wavelengthToRgb } from '../lib/color'
import { formatHz, noteToFrequency, prettifyNote } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import { useLab } from '../state/LabContext'

const STARTER = ['C4', 'E4', 'G4', 'A4', 'C5'] as const

export function Home({ onOpen }: { onOpen: (id: string) => void }) {
  const { engine, primary, setPrimary } = useLab()
  const light = soundToLight(primary.frequency)
  const hex = rgbToHex(wavelengthToRgb(light.wavelengthNm))

  function play(name: string) {
    const frequency = noteToFrequency(name)
    setPrimary(frequency, name)
    void engine.playTone('home', frequency, { duration: 1.4 })
  }

  const featured: ViewId[] = ['sound', 'image', 'soundeq']

  return (
    <div className="view" data-view="home">
      <header className="view-head compact">
        <div className="kicker">Wave Synesthesia Lab</div>
        <h1>Hear a color. See a note.</h1>
        <p className="lede">Tap a note. The lab paints the color of that pitch, then you can keep going.</p>
      </header>

      <section className="welcome" aria-label="Start here">
        <div className="welcome-swatch" style={{ background: hex }} aria-hidden="true" />
        <div className="welcome-copy">
          <div className="orb-title">{prettifyNote(primary.label)}</div>
          <p className="hint">
            {formatHz(primary.frequency)} · {light.wavelengthNm.toFixed(0)} nm
          </p>
          <div className="chips">
            {STARTER.map((name) => (
              <button key={name} type="button" className="chip" onClick={() => play(name)}>
                {prettifyNote(name)}
              </button>
            ))}
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={() => onOpen('sound')}>
              Play the keyboard
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onOpen('image')}>
              Color → Sound (image & camera)
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onOpen('soundeq')}>
              Equations of Sound
            </button>
            <button type="button" className="btn btn-primary" onClick={() => onOpen('fork')}>
              Tuning fork
            </button>
          </div>
        </div>
      </section>

      <a className="demo-card" href={demoUrl()}>
        <span className="kicker">60 seconds</span>
        <strong>Watch the tour</strong>
        <span>A short walk through the lab, with sound.</span>
      </a>

      {NAV_GROUPS.filter((group) => group !== 'Start').map((group) => (
        <section key={group} className="home-group" aria-label={group}>
          <h2>{group}</h2>
          <div className="home-grid">
            {VIEWS.filter((room) => room.group === group).map((room) => (
              <button
                key={room.id}
                type="button"
                className={featured.includes(room.id) ? 'home-card featured' : 'home-card'}
                onClick={() => onOpen(room.id)}
              >
                <span className="kicker">{room.hint}</span>
                <strong>{room.title}</strong>
                <span>{room.text}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
