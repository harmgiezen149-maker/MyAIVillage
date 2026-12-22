// Works out one night (sunset, darkness, Moon) for a place and date, and builds the guided tour from it.
// No drawing and no page code here, so it also runs in Node (see tests/tour.test.js).
(function (root) {
'use strict';
const A = root.Astronomy || require('./astronomy.browser.min.js');
const RAD = Math.PI / 180, MIN = 60000;

const rot = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vec = (ra, de) => [Math.cos(de * RAD) * Math.cos(ra * RAD), Math.cos(de * RAD) * Math.sin(ra * RAD), Math.sin(de * RAD)];
const sep = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / RAD;
// Horizontal vectors: x north, y west, z up.
const altaz = h => ({ alt: Math.asin(Math.max(-1, Math.min(1, h[2]))) / RAD, az: (Math.atan2(-h[1], h[0]) / RAD + 360) % 360 });
const matrix = (date, obs) => A.Rotation_EQJ_HOR(A.MakeTime(date), obs).rot;
function bodyVec(name, date, obs) {
  const v = A.Equator(name, A.MakeTime(date), obs, false, true).vec, l = Math.hypot(v.x, v.y, v.z);
  return [v.x / l, v.y / l, v.z / l];
}

// ---- local time ----
const parts = (d, tz) => { const o = {}; for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d)) o[p.type] = +p.value; return o; };
const localDay = (d, tz) => { const p = parts(d, tz); return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`; };
function toUTC(day, hour, tz) {
  const [y, m, d] = day.split('-').map(Number), want = Date.UTC(y, m - 1, d, hour);
  let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(new Date(t), tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); }
  return new Date(t);
}
const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const hm = (d, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const dayName = (d, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(d);

// "Tonight" is the coming night, or the one still going on while it is dark before sunrise.
function tonight(now, place) {
  const day = localDay(now, place.tz), obs = new A.Observer(place.lat, place.lon, 0);
  const dark = altaz(rot(matrix(now, obs), bodyVec('Sun', now, obs))).alt < -7;
  return dark && parts(now, place.tz).hour < 12 ? addDays(day, -1) : day;
}

// ---- the night ----
function buildNight(place, day) {
  const obs = new A.Observer(place.lat, place.lon, 0), noon = +toUTC(day, 12, place.tz), S = [];
  for (let i = 0; i <= 288; i++) {
    const t = noon + i * 5 * MIN, d = new Date(t), m = matrix(d, obs);
    S.push({ t, m, sun: altaz(rot(m, bodyVec('Sun', d, obs))).alt, moon: altaz(rot(m, bodyVec('Moon', d, obs))).alt });
  }
  const cross = (key, h, down) => {
    for (let i = 1; i < S.length; i++) { const a = S[i - 1][key], b = S[i][key]; if (down ? a > h && b <= h : a < h && b >= h) return new Date(S[i - 1].t + (h - a) / (b - a) * 5 * MIN); }
    return null;
  };
  const low = S.reduce((a, b) => b.sun < a.sun ? b : a), high = Math.max(...S.map(s => s.sun));
  const n = { place, day, obs, noon, samples: S, low,
    sunset: cross('sun', -0.833, true), sunrise: cross('sun', -0.833, false), dark: cross('sun', -18, true), dawn: cross('sun', -18, false),
    moonrise: cross('moon', -0.833 + .95, false), moonset: cross('moon', -0.833 + .95, true), polar: low.sun > -0.833 ? 'day' : high < -0.833 ? 'night' : null };
  n.t0 = n.sunset ? +n.sunset - 45 * MIN : noon;
  n.t1 = n.sunrise ? +n.sunrise + 45 * MIN : noon + 24 * 60 * MIN;
  if (n.t1 < n.t0) { n.t0 = noon; n.t1 = noon + 24 * 60 * MIN; }
  // Evening viewing window: from "bright stars are out" for about five hours.
  const need = Math.max(-7, low.sun + 1.5), i0 = S.findIndex(s => s.sun <= need && s.t >= n.t0);
  let last = i0; while (last < S.length - 1 && S[last + 1].sun <= need) last++;
  n.start = Math.max(S[i0].t, high < -7 ? +toUTC(day, 18, place.tz) : 0); n.end = S[last].t;
  const mid = new Date(low.t), ph = A.MoonPhase(A.MakeTime(mid)), il = A.Illumination('Moon', A.MakeTime(mid));
  let q = A.SearchMoonQuarter(A.MakeTime(new Date(n.start)));
  n.moon = { angle: ph, lit: il.phase_fraction, name: ph < 8 || ph > 352 ? 'New Moon' : ph < 82 ? 'Waxing crescent Moon' : ph < 98 ? 'First quarter Moon' : ph < 172 ? 'Waxing gibbous Moon' : ph < 188 ? 'Full Moon' : ph < 262 ? 'Waning gibbous Moon' : ph < 278 ? 'Last quarter Moon' : 'Waning crescent Moon',
    next: { name: ['New Moon', 'First quarter', 'Full Moon', 'Last quarter'][q.quarter], date: q.time.date } };
  return n;
}

// How a direction moves through the night: [{t, alt, az}], for a fixed J2000 vector or a body that itself moves.
const track = (n, v) => n.samples.map(s => ({ t: s.t, ...altaz(rot(s.m, typeof v === 'function' ? v(new Date(s.t)) : v)) }));
function events(n, v) {
  const T = track(n, v), night = T.filter(p => p.t >= n.t0 && p.t <= n.t1);
  // "Highest" only counts while the sky is dark enough to see it.
  const dark = T.filter((p, i) => p.t >= n.t0 && p.t <= n.t1 && n.samples[i].sun <= Math.max(-7, n.low.sun + 1.5)), top = l => l.reduce((a, b) => b.alt > a.alt ? b : a);
  const out = { rise: null, set: null, best: top(dark), upInDark: dark.some(p => p.alt > 0) };
  for (let i = 1; i < night.length; i++) {
    const a = night[i - 1], b = night[i], t = new Date(a.t + (0 - a.alt) / (b.alt - a.alt) * 5 * MIN);
    if (a.alt < 0 && b.alt >= 0) out.rise ??= t; if (a.alt >= 0 && b.alt < 0) out.set ??= t;
  }
  out.always = night.every(p => p.alt > 0); out.never = night.every(p => p.alt <= 0);
  return out;
}

const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const dirName = az => DIRS[Math.round(az / 45) % 8];
const NUM = ['', 'one fist', 'two fists', 'three fists', 'four fists', 'five fists', 'six fists', 'seven fists'];
const where = p => p.alt > 75 ? 'Look almost straight up.' : `Face ${dirName(p.az)}. ` + (p.alt < 8 ? 'It is just above the horizon, so you need a clear view.' : `It is ${NUM[Math.max(1, Math.round(p.alt / 10))]} at arm’s length above the horizon.`);

// ---- what can be on the tour ----
const EYE = 'Naked eye', BIN = 'Binoculars', TEL = 'Small telescope';
const SHOW = [
  { id: 'north', title: 'Polaris, the way north', ra: 37.95, de: 89.26, fov: 88, cons: ['UMi', 'UMa', 'Cas'], w: 1.25, minLat: 12, tool: EYE,
    text: 'Follow the two end stars of the Big Dipper’s bowl and they point to Polaris. It isn’t especially bright. It matters because Earth’s axis points almost exactly at it, so the whole sky turns around this one star. The W of Cassiopeia sits on the opposite side.' },
  { id: 'crux', title: 'The Southern Cross', ra: 189, de: -60, fov: 45, cons: ['Cru', 'Cen'], w: 1.4, tool: EYE,
    text: 'The smallest constellation of all, and the south’s signpost. Extend the long arm of the cross four and a half times and you reach the south celestial pole. The two bright stars beside it are Hadar and Alpha Centauri, whose light left only 4.4 years ago.' },
  { id: 'orion', title: 'Orion and its nebula', ra: 83.8, de: -1.5, fov: 42, cons: ['Ori'], w: 1.45, tool: BIN, eye: 'nebula', eyeNote: 'The Orion Nebula',
    text: 'Three stars in a row make the belt. Orange Betelgeuse marks one shoulder and blue-white Rigel the opposite foot: one a swollen old star, the other young and hot. The fuzzy patch in the sword below the belt is the Orion Nebula, where new stars are forming about 1,300 light-years away.' },
  { id: 'taurus', title: 'The Pleiades and the Bull', ra: 60.5, de: 21, fov: 36, cons: ['Tau'], w: 1.4, tool: BIN, eye: 'field', at: [56.75, 24.12, 1.6], eyeNote: 'The Pleiades, real star positions',
    text: 'The tight little knot of stars is the Pleiades, a family born together about 100 million years ago. Most people count six without help; binoculars show dozens. Nearby, orange Aldebaran is the eye of Taurus, the Bull.' },
  { id: 'andromeda', title: 'The Andromeda Galaxy', ra: 10.68, de: 41.27, fov: 44, cons: ['And', 'Cas'], w: 1.2, faint: 1, tool: BIN, eye: 'galaxy', eyeNote: 'M31, as binoculars hint at it', mark: 1,
    text: 'This faint smudge is the farthest thing most people can ever see unaided. It holds hundreds of billions of stars, and its light has travelled for 2.5 million years. Use the sharper half of the W of Cassiopeia as an arrow to find it.' },
  { id: 'triangle', title: 'The Summer Triangle', ra: 297, de: 29, fov: 66, cons: ['Lyr', 'Cyg', 'Aql'], w: 1.15, tool: EYE,
    text: 'Vega, Deneb and Altair draw a triangle bigger than most constellations. Vega and Altair are neighbours, 25 and 17 light-years away. Deneb looks similar but is well over a thousand light-years off: one of the most luminous stars you can see.' },
  { id: 'sirius', title: 'Sirius, the brightest star', ra: 101.29, de: -16.72, fov: 48, cons: ['CMa'], w: 1.2, tool: EYE, mark: 1,
    text: 'No star in the night sky looks brighter. It is also close, just 8.6 light-years away. When it is low, the air splits its light and it flashes red, green and blue. The belt of Orion points the way to it.' },
  { id: 'gemini', title: 'Castor and Pollux', ra: 109, de: 26, fov: 40, cons: ['Gem'], w: 1, tool: TEL, eye: 'double', eyeNote: 'Castor splits in two',
    text: 'The heads of the Twins. Golden Pollux is a giant with a planet of its own. Castor looks like one white star, but a small telescope splits it in two, and closer study shows six stars circling each other.' },
  { id: 'capella', title: 'Capella, high in Auriga', ra: 82, de: 41, fov: 42, cons: ['Aur'], w: .9, tool: EYE,
    text: 'Capella shines with the same yellow as our Sun, but it is really two giant stars circling each other every 104 days, 43 light-years from here. It tops the crooked pentagon of Auriga, the Charioteer.' },
  { id: 'pegasus', title: 'The Great Square of Pegasus', ra: 353, de: 21, fov: 52, cons: ['Peg', 'And'], w: .85, tool: EYE,
    text: 'Four stars mark a big, nearly empty square: the body of the winged horse. Count the stars you can see inside it. None or two means a bright city sky; more than ten means you have found somewhere properly dark.' },
  { id: 'leo', title: 'Leo and Regulus', ra: 160, de: 16, fov: 46, cons: ['Leo'], w: 1.05, tool: EYE,
    text: 'The backwards question mark is the Lion’s mane, with Regulus as the dot. Regulus spins so fast, about once every 16 hours, that it bulges at the middle. Its light set out about 79 years ago.' },
  { id: 'arcturus', title: 'Arc to Arcturus', ra: 211, de: 32, fov: 72, cons: ['Boo', 'UMa'], w: 1.15, tool: EYE,
    text: 'Follow the curved handle of the Big Dipper and it arcs to Arcturus, an orange giant 37 light-years away. It is older than the Sun and has begun to swell: a preview of what our own star will become.' },
  { id: 'spica', title: 'Spica in Virgo', ra: 200, de: -6, fov: 48, cons: ['Vir'], w: .8, tool: EYE,
    text: 'A single blue-white point about 250 light-years away. It is two hot stars so close together that they circle each other in four days and pull each other into egg shapes.' },
  { id: 'hercules', title: 'The great cluster in Hercules', ra: 250.42, de: 36.46, fov: 40, cons: ['Her'], w: 1, faint: 1, tool: TEL, eye: 'globular', eyeNote: 'M13, a ball of old stars', mark: 1,
    text: 'On one side of the lopsided square of Hercules hides M13, a ball of several hundred thousand stars that circle the Milky Way together. It is more than 11 billion years old, far older than the Sun.' },
  { id: 'scorpius', title: 'Antares, heart of the Scorpion', ra: 250, de: -31, fov: 48, cons: ['Sco'], w: 1.25, tool: EYE,
    text: 'One of the few constellations that looks like its name: claws, a curling tail and a red heart. Antares is a supergiant so large that, put in the Sun’s place, it would swallow the orbit of Mars.' },
  { id: 'centre', title: 'The heart of the Milky Way', ra: 272, de: -28, fov: 56, cons: ['Sgr', 'Sco'], w: 1.25, faint: 1, tool: BIN,
    text: 'Find the teapot shape in Sagittarius. Just off its spout, behind dust and some 26,000 light-years of stars, lies the centre of our galaxy and its giant black hole. Sweep here with binoculars for clusters and glowing clouds.' },
  { id: 'canopus', title: 'Canopus', ra: 95.99, de: -52.7, fov: 50, cons: ['Car'], w: 1, tool: EYE, mark: 1,
    text: 'The second-brightest star in the night sky, about 310 light-years away. Spacecraft have long used it as a fixed point to steer by, because it is bright and sits well away from the Sun’s path.' },
  { id: 'clouds', title: 'The Magellanic Clouds', ra: 50, de: -73, fov: 58, cons: [], w: 1.25, faint: 1, tool: EYE,
    text: 'They look like two torn-off pieces of the Milky Way. They are small galaxies in their own right, about 160,000 and 200,000 light-years away. In 1987 a star exploded in the larger one, bright enough to see without a telescope.' },
  { id: 'omega', title: 'Omega Centauri', ra: 201.7, de: -47.48, fov: 40, cons: ['Cen'], w: 1.05, faint: 1, tool: BIN, eye: 'globular', eyeNote: 'About ten million stars', mark: 1,
    text: 'It looks like a slightly blurred star. It is the largest globular cluster of our galaxy: about ten million stars, 17,000 light-years away, and perhaps the core of a small galaxy that the Milky Way pulled apart.' },
];

// peak [month, day], radiant, rate per hour under perfect skies
const SHOWERS = [
  ['Quadrantids', [1, 3], 230, 49, 110, 'the odd little object 2003 EH1'], ['Lyrids', [4, 22], 271, 34, 18, 'Comet Thatcher'], ['Eta Aquariids', [5, 6], 338, -1, 50, 'Halley’s Comet'],
  ['Delta Aquariids', [7, 30], 340, -16, 25, 'probably Comet 96P/Machholz'], ['Perseids', [8, 12], 48, 58, 100, 'Comet Swift–Tuttle'], ['Orionids', [10, 21], 95, 16, 20, 'Halley’s Comet'],
  ['Leonids', [11, 17], 152, 22, 15, 'Comet Tempel–Tuttle'], ['Geminids', [12, 14], 112, 33, 150, 'the asteroid Phaethon'], ['Ursids', [12, 22], 217, 76, 10, 'Comet Tuttle'],
];
function shower(day) {
  const [y, m, d] = day.split('-').map(Number), now = Date.UTC(y, m - 1, d);
  for (const [name, [pm, pd], ra, de, rate, from] of SHOWERS) {
    const off = Math.min(...[y - 1, y, y + 1].map(Y => Math.abs(now - Date.UTC(Y, pm - 1, pd)))) / 864e5;
    if (off <= 2) return { name, ra, de, rate, from, off };
  }
  return null;
}

const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
function planetStop(n, id, date) {
  const il = A.Illumination(id, A.MakeTime(date)), min = Math.round(il.geo_dist * 8.3168), lit = Math.round(il.phase_fraction * 100);
  const con = A.Constellation(...(e => [e.ra, e.dec])(A.Equator(id, A.MakeTime(date), n.obs, false, true))).name;
  const far = min >= 90 ? `${Math.floor(min / 60)} hour${min >= 120 ? 's' : ''} and ${min % 60} minutes` : `${min} minutes`;
  const ago = `The light you see left it ${far} ago.`;
  const T = {
    Mercury: ['Mercury, if you’re quick', EYE, `The innermost planet never strays far from the Sun, so you only catch it in twilight, low down. ${ago}`],
    Venus: ['Venus', TEL, `Brighter than anything in the night sky except the Moon. Thick clouds of sulphuric acid reflect most of the sunlight that hits them. A small telescope shows it as a tiny Moon, ${lit}% lit right now. ${ago}`],
    Mars: ['Mars', EYE, `Its orange tint is rust: iron-rich dust that covers a cold desert half the width of Earth. It is in ${con} now, at magnitude ${il.mag.toFixed(1)}, and shines steadily where stars twinkle. ${ago}`],
    Jupiter: ['Jupiter and its moons', BIN, `It outshines every star in the night sky, and it now sits in ${con}. Hold binoculars very still and you can see up to four dots in a line beside it: the moons that Galileo found in 1610, shown here where they are tonight. ${ago}`],
    Saturn: ['Saturn', TEL, `The steady, pale yellow light in ${con}. Any small telescope shows the rings. They are tipped ${Math.abs(il.ring_tilt || 0).toFixed(0)}° towards us now, ` + (Math.abs(il.ring_tilt || 0) < 10 ? 'so they look like a thin line drawn through the planet.' : 'so they stand well clear of the planet.') + ` ${ago}`],
  }[id];
  return { id, body: id, title: T[0], tool: T[1], text: T[2], fov: 46, cons: [], eye: id.toLowerCase(), eyeNote: { Mercury: `${lit}% lit`, Venus: `${lit}% lit`, Mars: 'A small orange disc', Jupiter: 'Its moons tonight', Saturn: 'Ring tilt tonight' }[id] };
}

function moonStop(n) {
  const m = n.moon, tz = n.place.tz, lit = Math.round(m.lit * 100), near = [];
  const v = bodyVec('Moon', new Date(n.start + 2 * 60 * MIN), n.obs);
  for (const [name, ra, de] of [['the Pleiades', 56.75, 24.12], ['Aldebaran', 68.98, 16.51], ['Regulus', 152.09, 11.97], ['Spica', 201.3, -11.16], ['Antares', 247.35, -26.43], ['Pollux', 116.33, 28.03]]) near.push([sep(v, vec(ra, de)), name]);
  for (const p of PLANETS) near.push([sep(v, bodyVec(p, new Date(n.start), n.obs)), p]);
  near.sort((a, b) => a[0] - b[0]);
  const close = near[0][0] < 10 ? ` Tonight it stands about ${Math.max(1, Math.round(near[0][0]))}° from ${near[0][1]}.` : '';
  return { id: 'Moon', body: 'Moon', title: m.name, tool: BIN, fov: 40, cons: [], eye: 'moon', eyeNote: `${lit}% lit`,
    text: `${lit}% of the side facing us is in sunlight.${close} The dark patches are plains of old lava. ` + (m.lit > .9 ? 'With the Sun nearly behind us there are few shadows, so look for the bright rays around the crater Tycho in the south.' : 'Look along the line between light and dark, where low sunlight throws the crater walls into relief.') + ` The next phase is ${m.next.name.toLowerCase().replace('moon', 'Moon')}, on ${dayName(m.next.date, tz)} at ${hm(m.next.date, tz)}.` };
}

// ---- the tour ----
function buildTour(n, now) {
  const inNight = now && +now > n.start && +now < n.end;
  const from = inNight ? Math.min(+now, n.end - 60 * MIN) : n.start, to = Math.min(n.end, from + (inNight ? 3.5 : 5.5) * 60 * MIN);
  const steps = n.samples.filter(s => s.t >= from && s.t <= to), pool = [];
  if (!steps.length) return [];
  const moonUp = n.moon.lit > .6 && steps.some(s => s.moon > 10);
  const consider = (stop, v, minAlt, w) => {
    const alts = steps.map(s => altaz(rot(s.m, typeof v === 'function' ? v(new Date(s.t)) : v)).alt), best = Math.max(...alts);
    if (best < minAlt) return false;
    const want = Math.max(minAlt, Math.min(24, best * .85)), ok = steps.filter((s, i) => alts[i] >= want);
    pool.push({ ...stop, v, w, best, first: ok[0].t, last: ok[ok.length - 1].t });
    return true;
  };
  if (n.moon.lit > .02) consider(moonStop(n), d => bodyVec('Moon', d, n.obs), 7, 99);
  const later = [];
  for (const p of PLANETS) { const v = bodyVec(p, new Date(from), n.obs); if (!consider(planetStop(n, p, new Date(from)), v, p === 'Mercury' ? 6 : 9, 90)) later.push([p, v]); }
  const sh = shower(n.day);
  if (sh) {
    const when = sh.off < 1 ? 'reach their peak tonight' : 'are near their peak';
    consider({ id: 'shower', shower: sh, title: `The ${sh.name}`, tool: EYE, ra: sh.ra, de: sh.de, fov: 92, cons: [],
      text: `These shooting stars ${when}. They are crumbs from ${sh.from}, burning up far above you. All of them seem to stream from the marked point, but they can appear anywhere. A perfect sky gives about ${sh.rate} an hour` + (moonUp ? '; tonight’s bright Moon will hide all but the brightest.' : '; expect fewer from a town.') + ' Lie back and give your eyes twenty minutes. (The streaks here are drawn, not live.)' }, vec(sh.ra, sh.de), 12, 80);
  }
  const extras = SHOW.filter(s => !(s.minLat > n.place.lat)).map(s => {
    const v = vec(s.ra, s.de), best = Math.max(...steps.map(x => altaz(rot(x.m, v)).alt));
    return { s, v, score: best < 20 ? 0 : s.w * Math.min(1, .45 + best / 90) * (s.faint && moonUp ? .75 : 1) };
  }).filter(x => x.score).sort((a, b) => b.score - a.score);
  const room = Math.max(4, 9 - pool.length);
  extras.slice(0, room).forEach(x => consider(x.s, x.v, 18, x.score));

  // Order them: whatever is about to set goes first, and time moves on to wait for what still has to rise.
  const out = []; let t = from, left = [...pool];
  while (left.length) {
    let up = left.filter(p => p.first <= t && p.last >= t);
    if (!up.length) { const next = left.filter(p => p.first > t).sort((a, b) => a.first - b.first)[0]; if (next) { t = next.first; up = [next]; } else { up = [left.sort((a, b) => a.last - b.last)[0]]; } }
    up.sort((a, b) => a.last - b.last || b.w - a.w);
    const p = up[0]; left = left.filter(x => x !== p);
    out.push({ ...p, time: new Date(p.last < t ? p.last : t) });
    t += 12 * MIN;
  }
  out.sort((a, b) => a.time - b.time);
  // Planets that only show before dawn close the tour.
  const dawnT = n.samples.filter(s => s.t > Math.max(to, n.end - 100 * MIN) && s.t <= n.end && s.sun <= -7);
  later.map(([p, v]) => {
    const up = dawnT.map(s => ({ t: s.t, alt: altaz(rot(s.m, v)).alt })).filter(s => s.alt > 7);
    if (!up.length) return null;
    const pick = p === 'Mercury' ? up[up.length - 1] : up[Math.floor(up.length * (p === 'Venus' ? .8 : .4))];
    const s = planetStop(n, p, new Date(pick.t));
    return { ...s, v, time: new Date(pick.t), text: 'For early risers. ' + s.text };
  }).filter(Boolean).sort((a, b) => a.time - b.time).forEach(s => out.push(s));
  for (const s of out) { s.pos = altaz(rot(matrix(s.time, n.obs), typeof s.v === 'function' ? s.v(s.time) : s.v)); s.find = where(s.pos); }
  return out;
}

const api = { A, RAD, rot, dot, vec, sep, altaz, matrix, bodyVec, localDay, addDays, toUTC, hm, dayName, tonight, buildNight, buildTour, events, dirName, where, shower, PLANETS, SHOW };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tour = api;
})(typeof window !== 'undefined' ? window : globalThis);
