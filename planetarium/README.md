# Planetarium

An interactive night sky with a guided tour that is worked out fresh for each place and date. The page is in Dutch. Open `index.html` in a browser; no build step.

- `tour.js`: the night (sunset, darkness, Moon) and the tour. Picks what is really up, orders it so that setting things come first, and ends with the planets before dawn. Runs in Node too.
- `sky.js`: drawing. WebGL for air, twilight, Milky Way and land; canvas for stars, lines, planets and names; the eyepiece pictures.
- `point.js`: phone sensors to a viewing direction. Works in a phone browser; the Claude app does not pass sensors on. Needs the artifact's `motion` capability.
- `app.js`: the page: guide card, time bar, search, place and settings.
- `sky-data.js`: 5,044 stars to magnitude 6 and the constellation figures, made by `tools/build-data.js` from d3-celestial.
- `astronomy.browser.min.js`: Astronomy Engine 2.1.19, for Sun, Moon, planets and Jupiter’s moons.

Tests: `node --test planetarium/tests/*.test.js`. Licences: `LICENSES.txt`.
