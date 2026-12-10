import { Panel } from '../components/ui'
import { VISIBLE_HZ_MAX, VISIBLE_HZ_MIN, SPEED_OF_LIGHT } from '../lib/constants'
import { rgbCss, spectralName, wavelengthToRgb, type RGB } from '../lib/color'
import { formatHz, noteToFrequency, prettifyNote } from '../lib/notes'
import { soundToLight } from '../lib/spectrum'
import { useLab } from '../state/LabContext'

const PITCHES = ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4']

function ink(rgb: RGB): string {
  const luminance = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b
  return luminance > 150 ? '#1c140e' : '#f6f1e8'
}

export function Theory() {
  const { primary } = useLab()
  const light = soundToLight(primary.frequency)
  const rgb = wavelengthToRgb(light.wavelengthNm)
  const gapCents = 1200 * Math.log2(VISIBLE_HZ_MIN / (VISIBLE_HZ_MAX / 2))

  return (
    <article className="view theory" data-view="theory" data-testid="theory-article">
      <header className="view-head">
        <div className="kicker">06 — the mapping</div>
        <h1>Same numbers. Different physics.</h1>
        <p className="lede">
          This is an artistic and mathematical map. It is not a claim that a musical note emits light, or that a red object is humming.
        </p>
      </header>

      <aside className="callout">
        <p>
          Sound in air is a longitudinal pressure wave. Light is a transverse electromagnetic wave, and it does not need a medium. They share the language of frequency, wavelength, and superposition. They do not share a speed, a sensor, or a physical identity. Doubling a pitch until it lands between 380 and 750 nm uses octave equivalence, the same relation that makes C3 and C4 “the same note.”
        </p>
        <p>
          The same restraint covers the rest of the lab. A Wi-Fi carrier, a Schumann mode, a prime on an Ulam spiral, or a hue sampled from a photograph is not being identified with a musical pitch. Each is only carried across octaves until it can be painted and, if you ask, played. The Schumann page is a clock-driven model of the textbook frequencies. It is not a live magnetometer, and it does not pretend to be one.
        </p>
      </aside>

      <Panel kicker="Worked from the current note" title={prettifyNote(primary.label)}>
        <p className="formula big-formula">
          f<sub>light</sub> = {primary.frequency.toFixed(3)} × 2<sup>{light.octaves}</sup> = {formatHz(light.targetHz)}
          <br />λ = c / f = {light.wavelengthNm.toFixed(2)} nm · {spectralName(light.wavelengthNm)}
        </p>
        <p>
          <span className="swatch" style={{ background: rgbCss(rgb), display: 'inline-block', verticalAlign: 'middle', marginRight: 8 }} />
          Screen color for this wavelength, from the spectral approximation.
        </p>
        <p>
          c is {SPEED_OF_LIGHT.toLocaleString('en-US')} m/s. The exponent is the smallest whole number of octaves that lifts the tone into the visible window. {prettifyNote(primary.label)} and the same note in any other octave share this color, because an octave is a factor of two.
        </p>
      </Panel>

      <section className="pitch-strip" aria-label="Pitch class colors">
        {PITCHES.map((name) => {
          const mapped = soundToLight(noteToFrequency(name))
          const color = wavelengthToRgb(mapped.wavelengthNm)
          return (
            <div key={name} className="pitch-cell" style={{ background: rgbCss(color), color: ink(color) }}>
              <strong>{prettifyNote(name)}</strong>
              <span>{mapped.wavelengthNm.toFixed(0)} nm</span>
              <em>{spectralName(mapped.wavelengthNm)}</em>
            </div>
          )
        })}
      </section>
      <p className="hint strip-caption">Each equal-tempered pitch class, octave 4, painted with its octave-lifted wavelength. Sharps included.</p>

      <div className="split theory-split">
        <Panel kicker="Hearing" title="20 Hz to 20 kHz">
          <p>
            A sine at frequency f pushes air back and forth f times a second. A4 is defined as 440 Hz. Other notes in this lab are twelve-tone equal temperament: each semitone is a factor of 2<sup>1/12</sup>. The nearest note to an arbitrary frequency is the equal-tempered pitch with the smallest distance in cents, where 100 cents make one semitone.
          </p>
          <p className="formula">midi = 69 + 12 · log₂(f / 440)</p>
          <p className="formula">cents = 100 · (midi − round(midi))</p>
        </Panel>
        <Panel kicker="Seeing" title="380 nm to 750 nm">
          <p>
            A light wave’s wavelength and frequency are tied by λ = c / f. Across 380–750 nm the frequencies run from about {(VISIBLE_HZ_MAX / 1e12).toFixed(0)} THz down to {(VISIBLE_HZ_MIN / 1e12).toFixed(0)} THz. That span is {Math.log2(VISIBLE_HZ_MAX / VISIBLE_HZ_MIN).toFixed(3)} octaves, roughly {gapCents.toFixed(0)} cents short of a pure octave.
          </p>
          <p>
            Because the window is not quite one octave wide, a narrow crack sits between F and F♯. A tone that lands in it is pinned to the nearer spectral edge, and the sound-to-light view says so. Every equal-tempered note from C through B clears the crack.
          </p>
        </Panel>
      </div>

      <Panel kicker="Color on a screen" title="Wavelength is not a hex code">
        <p>
          The swatches use a standard spectral approximation: piecewise linear RGB along the visible curve, a gamma of 0.8, and an intensity falloff toward the violet and red edges. Deep reds from about 645 nm to 700 nm collapse to the same sRGB red, because the display cannot tell them apart. Magenta, white, and grey are not on the curve at all. The color picker measures distance to the nearest spectral color and admits when the match is poor.
        </p>
        <p>
          Mixing a chord’s colors is an average in linear light, which is how superposed beams behave on a screen. It is not a new wavelength. Two spectral hues blend toward something paler.
        </p>
      </Panel>

      <Panel kicker="Agreement" title="Consonance is a ratio">
        <p>
          Two tones feel settled when their frequencies are close to a small-integer ratio: 2:1 octave, 3:2 fifth, 4:3 fourth, 5:4 major third. Their harmonics then land on top of each other. The resonance view names the nearest such ratio, the error in cents (positive when the real interval is wider), the difference |f₁ − f₂|, and the closest pair of harmonics. A difference under about 25 Hz is heard as beats. The Lissajous figure closes into a still curve when the ratio is rational. The Chladni plate uses that same reduced ratio as its mode numbers.
        </p>
      </Panel>

      <Panel kicker="The other rooms" title="Equations and fractals">
        <p>
          A waveform expression is evaluated as air pressure against time, in seconds. Its color comes from the strongest partial in a one-second Fourier transform. A parametric or polar curve is drawn as geometry and then read once per cycle of the current note, so you hear the shape at that pitch.
        </p>
        <p>
          The fractal palette is built from those same mapped colors, dark at the low end of the ramp and pale at the high end. Points inside the set stay nearly black. Sonification walks the horizontal midline, turns escape time into a major-pentatonic degree above the current note, and rests wherever the point never escapes.
        </p>
      </Panel>
    </article>
  )
}
