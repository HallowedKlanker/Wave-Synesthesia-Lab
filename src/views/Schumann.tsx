import { useEffect, useState } from 'react'
import { Stat } from '../components/ui'
import { pitchColor } from '../lib/colorAggregate'
import { rgbCss, rgbToHex, wavelengthToRgb } from '../lib/color'
import { schumannModel, type SchumannReading } from '../lib/bands'
import { moonState } from '../lib/moon'
import { formatHz } from '../lib/notes'
import { useLab } from '../state/LabContext'

type SchumannCache = {
  source: string
  page: string
  attribution: string
  fetchedAt: string
  note: string
}

export function Schumann() {
  const { engine, setLiveNotes } = useLab()
  const [rows, setRows] = useState<SchumannReading[]>(() => schumannModel(Date.now() / 1000))
  const [cache, setCache] = useState<SchumannCache | null>(null)
  const [now, setNow] = useState(() => new Date())
  const moon = moonState(now)

  useEffect(() => {
    const id = window.setInterval(() => {
      setRows(schumannModel(Date.now() / 1000))
      setNow(new Date())
    }, 400)
    fetch('./schumann/meta.json', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: SchumannCache | null) => setCache(data))
      .catch(() => setCache(null))
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="view" data-view="schumann">
      <header className="view-head">
        <div className="kicker">Schumann resonance</div>
        <h1>A published spectrogram, and a separate clock model.</h1>
        <p className="lede">
          The picture is the ELF sonogram from the Space Observing System in Tomsk, copied on a schedule because the observatory does not offer a machine-readable frequency feed or a CORS-friendly image. The moving bars underneath are still only a clock model of the textbook modes. They are not read off the picture.
        </p>
      </header>
      <figure className="schumann-live" data-testid="schumann-live">
        <img
          src={cache?.fetchedAt ? `./schumann/shm.jpg?v=${encodeURIComponent(cache.fetchedAt)}` : './schumann/shm.jpg'}
          alt="Tomsk ELF noise sonogram, three days, frequency downward in hertz"
        />
        <figcaption>
          <strong>Cached observatory image, not a live socket.</strong> Source: SOS-70, Tomsk (
          <a href="http://sos70.ru/?page_id=1331">sonogram page</a>
          ). Fetched {cache ? new Date(cache.fetchedAt).toISOString() : 'with this build'}. The hours marked час are Tomsk time, UTC+7. Frequency runs down the left, from 0 to 40 Hz. Color is signal strength: the bright band near 8 Hz is the fundamental, with overtones near 14, 20, and 26 Hz. A black block at the right is time that has not been recorded yet. No numeric mode is extracted from the pixels.
        </figcaption>
      </figure>
      <div className="monitor" data-testid="schumann-monitor">
        {rows.map((row) => {
          const color = pitchColor(row.hz)
          return (
            <button
              key={row.name}
              type="button"
              className="monitor-row"
              onClick={() => {
                setLiveNotes([{ frequency: row.audibleHz, velocity: row.amplitude }])
                void engine.playTone(`schumann-${row.name}`, row.audibleHz, {
                  duration: 1.4,
                  gain: 0.12 + row.amplitude * 0.12,
                })
              }}
            >
              <span>{row.name}</span>
              <strong>{row.hz.toFixed(2)} Hz</strong>
              <span className="monitor-bar">
                <i style={{ width: `${row.amplitude * 100}%`, background: rgbCss(color) }} />
              </span>
              <em>
                +{row.audibleOctaves} oct → {formatHz(row.audibleHz)} · {row.light.wavelengthNm.toFixed(0)} nm
              </em>
            </button>
          )
        })}
      </div>
      <div className="stats">
        <Stat label="Bars" value="Simulation" sub="clock model, not the image" />
        <Stat label="Image fetched" value={cache ? cache.fetchedAt.slice(0, 16).replace('T', ' ') : 'build copy'} sub="UTC" />
        <Stat label="Fundamental" value="7.83 Hz" sub="heard after octave shifts" />
        <Stat label="Color" value="Octave map" sub="same map as a musical note" />
      </div>
      <section className="moon" data-testid="moon-panel">
        <header className="view-head">
          <div className="kicker">Moon</div>
          <h2>{moon.name}</h2>
          <p className="lede">
            Phase, age, and the next new and full moons are computed in the browser with Meeus’s chapter 49 series. Nothing is fetched. The synodic month is one cycle about every 29.53 days. That frequency is raised by octaves into sound and light, the same way a Schumann mode is.
          </p>
        </header>
        <div className="moon-row">
          <div className="moon-face" data-testid="moon-face" style={{ background: moonDisk(moon.fraction) }} aria-hidden="true" />
          <div className="stats">
            <Stat label="Illumination" value={`${(moon.illumination * 100).toFixed(1)}%`} />
            <Stat label="Age" value={`${moon.ageDays.toFixed(2)} d`} sub="since new moon" />
            <Stat label="Next new" value={stamp(moon.nextNew)} />
            <Stat label="Next full" value={stamp(moon.nextFull)} />
            <Stat label="Heard as" value={formatHz(moon.audibleHz)} sub={`+${moon.audibleOctaves} octaves`} />
            <Stat label="Color" value={`${moon.light.wavelengthNm.toFixed(1)} nm`} sub={`+${moon.light.octaves} octaves`} />
          </div>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setLiveNotes([{ frequency: moon.audibleHz, velocity: 0.7 }])
            void engine.playTone('moon', moon.audibleHz, { duration: 1.6, gain: 0.16 })
          }}
        >
          Play the month
        </button>
        <p className="hint">
          Swatch {rgbToHex(wavelengthToRgb(moon.light.wavelengthNm))}. The tone is the synodic frequency, {moon.cycleHz.toExponential(3)} Hz, lifted into 110–220 Hz.
        </p>
      </section>
    </div>
  )
}

function stamp(date: Date): string {
  return date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}

function moonDisk(fraction: number): string {
  const phase = ((fraction % 1) + 1) % 1
  const light = phase <= 0.5 ? phase * 2 : (1 - phase) * 2
  const side = phase < 0.5 ? 'right' : 'left'
  return `linear-gradient(to ${side}, #1a1c24 ${100 - light * 100}%, #f4efe4 ${100 - light * 100}%)`
}
