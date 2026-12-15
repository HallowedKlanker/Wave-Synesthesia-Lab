# Wave Synesthesia Lab

**Hear color. See sound.** A browser and Android instrument that ties musical pitch, visible color, wave interference, equations and fractals together by octave equivalence.

![License](https://img.shields.io/badge/license-MIT-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-React%20%2B%20Vite-3178C6?logo=typescript&logoColor=white)
![Android](https://img.shields.io/badge/Android-Capacitor-3DDC84?logo=android&logoColor=white)
![Built with](https://img.shields.io/badge/built%20with-Grok%20Bot-black)

[![▶ Watch the 60-second demo](https://hallowedklanker.github.io/Wave-Synesthesia-Lab/demo/preview.gif)](https://hallowedklanker.github.io/Wave-Synesthesia-Lab/demo/)

**[Live site](https://hallowedklanker.github.io/Wave-Synesthesia-Lab/)** · [60-second demo](https://hallowedklanker.github.io/Wave-Synesthesia-Lab/demo/) · [Demo MP4](https://github.com/HallowedKlanker/Wave-Synesthesia-Lab/releases/download/v4.2.0/wave-lab-demo.mp4) · [Android APKs and site zip (v4.2.0)](https://github.com/HallowedKlanker/Wave-Synesthesia-Lab/releases/tag/v4.2.0)

![A note painted as its octave-shifted color](docs/screenshots/01-sound-to-light.png)

## Features

- **Pitch to light and back.** Doubling a note's frequency until it sits in the visible band gives its color. Halving a color's light frequency until it lands in a musical octave gives its tone, nearest note and cents.
- **Chords and waves.** Beats, consonance, Lissajous figures and a Chladni plate. Sound is the Web Audio API with no backend.
- **Voiceprint and birdsong.** Microphone or file analysis turned into a color trace over time.
- **Sheet-music reader.** Photo, scan or PDF read in the browser (no neural model), with correction and MusicXML export. Also imports MusicXML, `.mxl`, MIDI, ABC and ASCII guitar tab.
- **Equations you can hear.** Plot and sonify an expression in `t`.
- **Fractals, spirals, circle of fifths.** Mandelbrot and Julia sets, number spirals and a chaos-game circle of fifths dyed with the same hues.
- **Electromagnetic spectrum explorer, Schumann resonance and moon.** A labelled Schumann clock model, a cached Tomsk ELF sonogram, and a moon computed in the browser (Meeus ch. 49).
- **Image to sound.** Turn a picture into tones.
- **Keyboard and synth (v4.2).** Four-octave keyboard, polyphonic wavetable synth, live chord blend with an approximate Pantone match.
- **Installable.** Service worker for offline use, web manifest, and the same app as a Capacitor Android build with microphone, camera and photo picker.

## Tech stack

TypeScript, React 19, Vite, Vitest, Web Audio API, Canvas and WebGL, pdf.js, fflate, Capacitor 7 (Android), GitHub Actions (hourly ELF sonogram cache), optional Node proxy for Audiveris.

## Overview

Wave Synesthesia Lab is a pitch-to-color and color-to-tone instrument. A musical note is painted as the color you get by shifting its frequency up into visible light, and a color is heard as the tone you get by shifting that light back down into a musical octave. The same hues dye fractals, number spirals, and a circle of fifths. A sheet-music reader turns a photo, scan, or PDF into notes you can correct and export. The Android app is the same lab, with the microphone, camera, and photo picker.

Built with Grok Bot. Version 4.2 adds a four-octave keyboard, a polyphonic wavetable synth, a live chord blend with an approximate Pantone match, a computed moon, and a cached Tomsk ELF sonogram beside the Schumann clock model.

A browser instrument that ties musical pitch, visible color, wave interference, equations, and fractals together by octave equivalence.

Pick C♯4 and the lab paints the wavelength you get by doubling that frequency until it sits in the visible band. Pick red and it halves the light frequency until the tone falls into a musical octave, then names the nearest note and the cents left over. Chords show beats and consonance. An expression in `t` can be plotted and heard. A Mandelbrot or Julia set is dyed with those same hues.

There is no backend. Sound is the Web Audio API. Pictures are canvas or WebGL. `npm run build` writes a static site in `dist/` with relative asset paths, so the folder can be dropped on GitHub Pages or Netlify. A service worker caches that build for offline use, and the web app manifest makes it installable on desktop and Android.

Version 2 adds a voice and birdsong color trace, color modes over time (per note, averaged or blended per bar, blended per section), notation import (MusicXML, `.mxl`, MIDI, ABC, and ASCII guitar tab), a photo, scan, or PDF reader, a shareable piece-color card, a live fractal whose depth follows the octave count, number spirals, a circle of fifths with a chaos game, a Schumann model (not a live feed), an electromagnetic ruler, and image-to-sound.

The page reader runs in the browser. It finds staff lines, counts sharps or flats after the clef, reads a time signature when the digits are clear, uses barlines to group notes, and tries to tell quarters from eighths, sixteenths, dotted notes, and rests. A second staff close under the first is the bass of a grand staff, and MusicXML export keeps both staves. It does not run a neural model.

Version 4.1 fixes two reader bugs from 4.0. A flat is a single stem with a bowl, a sharp is two stems and two crossbars, and a natural is two offset stems. The key signature is searched only after the clef and before the time signature or the first note, so a clef fragment is no longer a sharp. On Verovio engravings, an in-order pitch match (the next expected pitch, extras skipped) moved like this. "v4" is the 4.0 reader. "v4.1" is this one.

| Page | v4 pitch | v4.1 pitch | v4 duration | v4.1 duration |
| --- | --- | --- | --- | --- |
| G major: eighth beams, sixteenth beams, one sharp, a natural, a rest | 11/14 | 11/14 | 7 of 11 | 7 of 11 |
| That page rotated 5° with speckle | 11/14 | 11/14 | 6 of 11 | 6 of 11 |
| Piano in F: grand staff, a chord, one flat | 2/13 | 10/13 | 0 of 2 | 10 of 10 |
| Twinkle, LilyPond PNG | 7/42 | 42/42 | | |
| Twinkle rotated 6° | | 42/42 | | |
| Twinkle from the PDF of that PNG | | 42/42 | | |
| Synthetic grand staff, clean and skewed | 8/8 and 8/8 | 8/8 and 8/8 | | |

Twinkle reports 0 sharps or flats on all three staves, on the PNG, on the 6° rotation, and when that PNG is opened as a PDF. G major stays one sharp and 4/4. Piano in F is one flat on both staves and 4/4. The treble chord is C5 E5 G5, and the melody after it matches, including B♭5. The three misses are bass half notes after the opening F3: C3, A2, and the later F3 are still a step or two off, and a few extra bass blobs remain. One to seven sharps and one to seven flats are read on both treble and bass. An in-bar sharp, flat, and natural on a C-major page are read and carried to the barline (12/12). Haydn's Menuetto still yields 8 staves. Tuplets, slurs, lyrics, and slanted beams remain weak. Colored dots sit on the page. You can change pitch, accidental, and duration, add a dot, override the key signature, insert or delete a rest, then export MusicXML.

`omr-backend/` is an optional Node proxy for Audiveris. Leave the URL blank and the static site never calls it. If the URL is set and the server fails, the built-in reader is what you see. Audiveris itself was not executed here.

The Schumann bars are still a clock model of the textbook modes, labeled as a simulation. Above them, the page shows the ELF sonogram published by the Space Observing System in Tomsk (SOS-70), `http://sos70.ru/provider.php?file=shm.jpg`. A browser cannot fetch that image (no CORS), and the station does not publish a machine-readable frequency series. `.github/workflows/schumann.yml` downloads the JPEG hourly and commits `schumann/shm.jpg` and `schumann/meta.json` to the root of the `gh-pages` branch, which is what GitHub Pages serves. The page asks for `./schumann/meta.json` and `./schumann/shm.jpg`, and adds the fetch time as a query on the image so a new copy is not stuck in the browser cache. The hours on the chart are Tomsk time, UTC+7. Color is amplitude, not a frequency reading, and the app does not invent mode numbers from the pixels.

The moon panel uses Jean Meeus, Astronomical Algorithms, chapter 49, entirely in the browser. The synodic month, about 29.53 days, is one very low frequency. The same octave-doubling map that lifts a Schumann mode lifts that frequency into an audible tone and a visible wavelength.

Held keys, sung pitches, and the synth voices share one linear-light blend (`blendLinear`). The nearest coated color is chosen with CIEDE2000 against an MIT-licensed sRGB approximation of Pantone Solid Coated colors from Radu Dragan’s [color_library](https://github.com/jonalange/color_library) (see `src/data/PANTONE_LICENSE.txt`). The label in the UI is “approximate, nearest Pantone match.” Pantone is a trademark of Pantone LLC. This is not an official or licensed match, and it is not a print specification. Saved colors stay in `localStorage` on this device.

Browser target is ES2017, with CSS that avoids `color-mix`, `clamp` as the only font size, and `aspect-ratio`, so current Firefox and Brave can run it and legacy Edge on Windows 10 1803 can parse it. Flexbox `gap` is still used in places; legacy Edge ignores it, so some rows sit tighter there. The v4.1 score page was smoke-tested in Firefox. Ogg upload depends on the browser being able to decode it; EdgeHTML often cannot, while WAV and MP3 can.

## Run

```bash
npm install
npm test
npm run dev
```

Open the URL Vite prints (http://127.0.0.1:5173). Desktop Chrome is the browser this was built against. The microphone needs permission and a localhost or HTTPS origin, which the dev server already is.

The Android app is the same site inside Capacitor. After `npm run build`, copy the site and assemble:

```bash
npx cap copy android
cd android
./gradlew assembleDebug
```

Release signing is off until you set `KEYSTORE_FILE`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD`, or the same four fields in an untracked `android/keystore.properties`. See `ANDROID.md`. Do not commit the keystore or that properties file.

```bash
npm run build
npm run preview
```

`npm test` runs the unit tests for notes, cents, octave shifts, wavelength, the spectral RGB approximation, interval ratios, the expression parser, the Fourier peak finder, pitch detection, and Mandelbrot escape time.

## The mapping

Sound in air is a longitudinal pressure wave. Light is a transverse electromagnetic wave and does not need a medium. They share the mathematics of frequency and superposition. They do not share a speed or a sense organ.

The lab uses octave equivalence, the same relation that makes C3 and C4 the same note: multiply or divide by two until the frequency lands in the other band. That is a deliberate artistic and mathematical map. It is not a claim that a musical note emits light, or that a red object hums.

Constants:

- Speed of light `c = 299,792,458 m/s`
- Reference pitch A4 = 440 Hz (ISO 16)
- Visible window: 380 nm (violet) to 750 nm (red), about 400–790 THz

Wavelength and frequency:

```
λ = c / f
f_light = f_sound × 2^n
```

`n` is the smallest integer that lifts `f_sound` into the visible window. Going the other way, `n` is negative and the landing zone is one musical octave. Octave 4 means the half-open range from C4 to C5.

Worked examples, equal temperament, computed by the same functions the app uses:

| Source | Octaves | Light | Wavelength | Hue |
| --- | --- | --- | --- | --- |
| A4, 440 Hz | +40 | 483.785 THz | 619.7 nm | red-orange |
| C♯4, 277.18 Hz | +41 | 609.531 THz | 491.8 nm | cyan |
| F♯4 and F♯5 | +40 / +39 | same pitch class | 736.9 nm | deep red |
| 650 nm red | −40 | 419.5 Hz | — | G♯4, about +17¢ |

A4 and every other A share one color, because they differ by powers of two. C♯4 and D♭4 are the same pitch, so they are the same color. The sharp/flat spelling is only how the name is written.

The visible window is about 0.981 octaves wide, roughly 23 cents short of a pure octave. A narrow crack sits between F and F♯. A tone that falls in it is pinned to the nearer spectral edge, and the sound-to-light view says so. Every equal-tempered note from C through B clears the crack.

### Notes and cents

```
midi = 69 + 12 × log2(f / 440)
cents = 100 × (midi − round(midi))
```

Positive cents means the tone is sharp of the nearest equal-tempered note. A pitch exactly halfway between two notes rounds to the sharper one.

### Color on a screen

Wavelength becomes sRGB with the approximation popularized by Dan Bruton: piecewise linear red, green, and blue along the spectral curve, a gamma of 0.8, and an intensity falloff at the edges of vision. The original red falloff ends near 780 nm. Here it is refit so 750 nm, this lab’s red edge, is still a dim red.

Limits worth knowing:

- Deep reds from about 645 nm to 700 nm collapse to the same sRGB red. A display cannot tell them apart.
- Magenta, white, and grey are not single wavelengths. The color picker finds the nearest spectral color and says when the distance is large.
- A chord’s blended swatch is an average in linear light. That is how two beams add on a screen. It is not a new wavelength.

### Consonance

Two tones agree when their frequencies are close to a small-integer ratio: 2:1, 3:2, 4:3, 5:4, and the other low-integer intervals. The resonance view names the nearest ratio, the error in cents (positive when the real interval is wider than the just ratio), the difference `|f1 − f2|`, and the closest pair of harmonics. A difference under about 25 Hz is heard as beats. A just fifth, 440 Hz and 660 Hz, is 3:2 with no error, and the 3rd harmonic of the lower tone sits on the 2nd harmonic of the upper one. An equal-tempered fifth is the same name, about 2 cents flat.

The Lissajous figure is `x = sin(2π f1 t + φ)`, `y = sin(2π f2 t)`. The Chladni plate draws the square-plate mode `cos(nπx)cos(mπy) − cos(mπx)cos(nπy)`, with `n` and `m` taken from that reduced ratio. Bright sand gathers on the nodal lines.

### Equations and fractals

Waveform mode treats `t` as seconds. `sin(2*pi*440*t) + 0.5*sin(2*pi*660*t)` is a 440 Hz sine plus a quieter 660 Hz sine. The lab samples it, plays the buffer, and colors it by the strongest partial in a one-second Fourier transform.

Parametric and polar modes draw geometry. The curve is then scanned once per cycle of the lab’s current note, so you hear the shape at that pitch. The parser is a small recursive-descent expression language (`sin`, `cos`, `exp`, `sqrt`, `pi`, `^`, and the usual arithmetic). It does not evaluate JavaScript. `^` associates to the right and binds tighter than unary minus, so `2^3^2` is 512 and `-2^2` is −4.

The fractal palette is a ramp through the current note’s color, or through the chord if you ask for that. Points that never escape stay nearly black. “Sonify path” walks the horizontal midline and turns escape time into a major-pentatonic melody rooted on the current note. Inside the set, the line rests.

## Project structure

```
src/lib/          pitch, octave shifts, spectral color, consonance, expressions, FFT,
                  fractals, score reader (OMR), importers/exporters, moon, Pantone match
src/lib/*.test.ts unit tests for that math (run with npm test)
src/audio/        Web Audio engine and polyphonic wavetable synth
src/components/   shared UI: piano, notation, Chladni plate, Lissajous, timeline, synth panel
src/views/        one view per room of the lab (sound to light, light to sound, equations,
                  fractals, score, voiceprint, Schumann, fifths, spectrum, ...)
src/samples/      bundled sample pieces and score-reader fixtures
src/data/         approximate Pantone Solid Coated table (MIT, see PANTONE_LICENSE.txt)
public/           icons, manifest, cached Schumann sonogram
android/          Capacitor Android project (signing secrets are never committed)
omr-backend/      optional Audiveris proxy (see omr-backend/README.md)
scripts/          fixture engraver
docs/screenshots/ README images
.github/workflows/ hourly SOS-70 sonogram cache for GitHub Pages
```

More on the Android build and installing the APK: [ANDROID.md](ANDROID.md).

## Roadmap

- [ ] More screenshots of the score reader and fractal rooms in this README
- [ ] Neural-assisted score reading for tuplets, slurs, lyrics and slanted beams (the current reader is weak there)
- [ ] Bass-clef accuracy: remaining step-or-two misses on half notes
- [ ] Play Store build (AAB), privacy policy and listing
- [ ] Live Schumann frequency series if a machine-readable source appears

## License

[MIT](LICENSE). The Pantone-approximation table in `src/data` is MIT-licensed by Radu Dragan ([color_library](https://github.com/jonalange/color_library)); see `src/data/PANTONE_LICENSE.txt`. Pantone is a trademark of Pantone LLC. The ELF sonogram belongs to the Space Observing System 70 in Tomsk and is shown with attribution.

Built with [Grok Bot](https://x.ai).
