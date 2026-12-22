// Works out one night (sunset, darkness, Moon) for a place and date, and builds the guided tour from it.
// No drawing and no page code here, so it also runs in Node (see tests/tour.test.js).
(function (root) {
'use strict';
const A = root.Astronomy || require('./astronomy.browser.min.js');
const RAD = Math.PI / 180, MIN = 60000;

// Nederlandse namen
const CON = Object.fromEntries('And Andromeda|Ant Luchtpomp|Aps Paradijsvogel|Aqr Waterman|Aql Arend|Ara Altaar|Ari Ram|Aur Voerman|Boo Ossenhoeder|Cae Graveerstift|Cam Giraffe|Cnc Kreeft|CVn Jachthonden|CMa Grote Hond|CMi Kleine Hond|Cap Steenbok|Car Kiel|Cas Cassiopeia|Cen Centaur|Cep Cepheus|Cet Walvis|Cha Kameleon|Cir Passer|Col Duif|Com Hoofdhaar|CrA Zuiderkroon|CrB Noorderkroon|Crv Raaf|Crt Beker|Cru Zuiderkruis|Cyg Zwaan|Del Dolfijn|Dor Goudvis|Dra Draak|Equ Veulen|Eri Eridanus|For Oven|Gem Tweelingen|Gru Kraanvogel|Her Hercules|Hor Slingeruurwerk|Hya Waterslang|Hyi Kleine Waterslang|Ind Indiaan|Lac Hagedis|Leo Leeuw|LMi Kleine Leeuw|Lep Haas|Lib Weegschaal|Lup Wolf|Lyn Lynx|Lyr Lier|Men Tafelberg|Mic Microscoop|Mon Eenhoorn|Mus Vlieg|Nor Winkelhaak|Oct Octant|Oph Slangendrager|Ori Orion|Pav Pauw|Peg Pegasus|Per Perseus|Phe Feniks|Pic Schilder|Psc Vissen|PsA Zuidervis|Pup Achtersteven|Pyx Kompas|Ret Net|Sge Pijl|Sgr Boogschutter|Sco Schorpioen|Scl Beeldhouwer|Sct Schild|Ser Slang|Sex Sextant|Tau Stier|Tel Telescoop|Tri Driehoek|TrA Zuiderdriehoek|Tuc Toekan|UMa Grote Beer|UMi Kleine Beer|Vel Zeilen|Vir Maagd|Vol Vliegende Vis|Vul Vosje'.split('|').map(x => [x.slice(0, 3), x.slice(4)]));
const NL = { Sun: 'Zon', Moon: 'Maan', Mercury: 'Mercurius', Venus: 'Venus', Mars: 'Mars', Jupiter: 'Jupiter', Saturn: 'Saturnus', Uranus: 'Uranus' };
const dec = (x, n = 1) => x.toFixed(n).replace('.', ',');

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
const hm = (d, tz) => new Intl.DateTimeFormat('nl-NL', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const dayName = (d, tz) => new Intl.DateTimeFormat('nl-NL', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(d);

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
  n.moon = { angle: ph, lit: il.phase_fraction, name: ph < 8 || ph > 352 ? 'Nieuwe maan' : ph < 82 ? 'Wassende maansikkel' : ph < 98 ? 'Eerste kwartier' : ph < 172 ? 'Wassende maan' : ph < 188 ? 'Volle maan' : ph < 262 ? 'Afnemende maan' : ph < 278 ? 'Laatste kwartier' : 'Afnemende maansikkel',
    next: { name: ['Nieuwe maan', 'Eerste kwartier', 'Volle maan', 'Laatste kwartier'][q.quarter], date: q.time.date } };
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

const DIRS = ['noorden', 'noordoosten', 'oosten', 'zuidoosten', 'zuiden', 'zuidwesten', 'westen', 'noordwesten'];
const dirName = az => DIRS[Math.round(az / 45) % 8];
const NUM = ['', 'één vuist', 'twee vuisten', 'drie vuisten', 'vier vuisten', 'vijf vuisten', 'zes vuisten', 'zeven vuisten'];
const where = p => p.alt > 75 ? 'Kijk bijna recht omhoog.' : `Kijk naar het ${dirName(p.az)}. ` + (p.alt < 8 ? 'Het staat vlak boven de horizon, dus je hebt vrij uitzicht nodig.' : `Strek je arm: het staat ${NUM[Math.max(1, Math.round(p.alt / 10))]} boven de horizon.`);

// ---- what can be on the tour ----
const EYE = 'Blote oog', BIN = 'Verrekijker', TEL = 'Kleine telescoop';
const SHOW = [
  { id: 'north', title: 'De Poolster wijst het noorden', ra: 37.95, de: 89.26, fov: 88, cons: ['UMi', 'UMa', 'Cas'], w: 1.25, minLat: 12, tool: EYE,
    text: 'Volg de twee achterste sterren van het steelpannetje in de Grote Beer en je komt bij de Poolster. Zo helder is die niet. Hij is bijzonder omdat de aardas er bijna precies naar wijst: de hele hemel draait om deze ene ster. Aan de andere kant staat de W van Cassiopeia.' },
  { id: 'crux', title: 'Het Zuiderkruis', ra: 189, de: -60, fov: 45, cons: ['Cru', 'Cen'], w: 1.4, tool: EYE,
    text: 'Het kleinste sterrenbeeld van allemaal, en de wegwijzer van het zuiden. Verleng de lange balk van het kruis vier en een half keer en je komt bij de zuidelijke hemelpool. De twee heldere sterren ernaast zijn Hadar en Alpha Centauri. Het licht van die laatste vertrok pas 4,4 jaar geleden.' },
  { id: 'orion', title: 'Orion en zijn nevel', ra: 83.8, de: -1.5, fov: 42, cons: ['Ori'], w: 1.45, tool: BIN, eye: 'nebula', eyeNote: 'De Orionnevel',
    text: 'Drie sterren op een rij vormen de gordel. De oranje Betelgeuze is een schouder, de blauwwitte Rigel de voet daar schuin tegenover: de een is een opgezwollen oude ster, de ander jong en heet. Het wazige vlekje in het zwaard onder de gordel is de Orionnevel. Daar ontstaan nieuwe sterren, zo’n 1300 lichtjaar hiervandaan.' },
  { id: 'taurus', title: 'De Pleiaden en de Stier', ra: 60.5, de: 21, fov: 36, cons: ['Tau'], w: 1.4, tool: BIN, eye: 'field', at: [56.75, 24.12, 1.6], eyeNote: 'De Pleiaden, met echte sterposities',
    text: 'Dat dichte groepje sterren is het Zevengesternte, ofwel de Pleiaden: een familie die zo’n 100 miljoen jaar geleden samen is geboren. De meeste mensen tellen er zes met het blote oog, met een verrekijker zie je er tientallen. De oranje Aldebaran vlakbij is het oog van de Stier.' },
  { id: 'andromeda', title: 'Het Andromedastelsel', ra: 10.68, de: 41.27, fov: 44, cons: ['And', 'Cas'], w: 1.2, faint: 1, tool: BIN, eye: 'galaxy', eyeNote: 'M31, zoals je het in een verrekijker vermoedt', mark: 1,
    text: 'Dit zwakke vlekje is het verste wat de meeste mensen ooit met het blote oog kunnen zien. Het bevat honderden miljarden sterren en het licht was 2,5 miljoen jaar onderweg. Gebruik de scherpste punt van de W van Cassiopeia als pijl om het te vinden.' },
  { id: 'triangle', title: 'De Zomerdriehoek', ra: 297, de: 29, fov: 66, cons: ['Lyr', 'Cyg', 'Aql'], w: 1.15, tool: EYE,
    text: 'Wega, Deneb en Altair vormen een driehoek die groter is dan de meeste sterrenbeelden. Wega en Altair zijn buren, op 25 en 17 lichtjaar. Deneb lijkt op die twee, maar staat ruim duizend lichtjaar ver: een van de krachtigste sterren die je kunt zien.' },
  { id: 'sirius', title: 'Sirius, de helderste ster', ra: 101.29, de: -16.72, fov: 48, cons: ['CMa'], w: 1.2, tool: EYE, mark: 1,
    text: 'Geen ster aan de nachthemel lijkt helderder. Hij staat ook dichtbij, op maar 8,6 lichtjaar. Als hij laag staat, splitst de lucht zijn licht en flitst hij rood, groen en blauw. De gordel van Orion wijst je de weg.' },
  { id: 'gemini', title: 'Castor en Pollux', ra: 109, de: 26, fov: 40, cons: ['Gem'], w: 1, tool: TEL, eye: 'double', eyeNote: 'Castor blijkt dubbel',
    text: 'De hoofden van de Tweelingen. De goudgele Pollux is een reuzenster met een eigen planeet. Castor lijkt één witte ster, maar een kleine telescoop laat er twee zien. Wie nog beter meet, vindt zes sterren die om elkaar draaien.' },
  { id: 'capella', title: 'Capella in de Voerman', ra: 82, de: 41, fov: 42, cons: ['Aur'], w: .9, tool: EYE,
    text: 'Capella heeft dezelfde gele kleur als onze zon, maar bestaat eigenlijk uit twee reuzensterren die in 104 dagen om elkaar draaien, 43 lichtjaar hiervandaan. Ze is de helderste hoek van de scheve vijfhoek van de Voerman.' },
  { id: 'pegasus', title: 'Het grote vierkant van Pegasus', ra: 353, de: 21, fov: 52, cons: ['Peg', 'And'], w: .85, tool: EYE,
    text: 'Vier sterren vormen een groot, bijna leeg vierkant: het lijf van het gevleugelde paard. Tel eens hoeveel sterren je erbinnen ziet. Geen of twee betekent een lichte stadshemel. Meer dan tien, en je staat op een echt donkere plek.' },
  { id: 'leo', title: 'De Leeuw en Regulus', ra: 160, de: 16, fov: 46, cons: ['Leo'], w: 1.05, tool: EYE,
    text: 'Het omgekeerde vraagteken is de manen van de Leeuw, met Regulus als punt. Regulus draait zo snel, ongeveer eens per 16 uur, dat hij in het midden uitpuilt. Zijn licht vertrok zo’n 79 jaar geleden.' },
  { id: 'arcturus', title: 'Met een boog naar Arcturus', ra: 211, de: 32, fov: 72, cons: ['Boo', 'UMa'], w: 1.15, tool: EYE,
    text: 'Volg de gebogen steel van het steelpannetje en je komt uit bij Arcturus, een oranje reus op 37 lichtjaar. Hij is ouder dan de zon en al aan het opzwellen: een voorproefje van wat onze eigen ster te wachten staat.' },
  { id: 'spica', title: 'Spica in de Maagd', ra: 200, de: -6, fov: 48, cons: ['Vir'], w: .8, tool: EYE,
    text: 'Eén blauwwit puntje op zo’n 250 lichtjaar. Het zijn twee hete sterren die zo dicht bij elkaar staan dat ze in vier dagen om elkaar draaien en elkaar tot eivormen uitrekken.' },
  { id: 'hercules', title: 'De grote bolhoop in Hercules', ra: 250.42, de: 36.46, fov: 40, cons: ['Her'], w: 1, faint: 1, tool: TEL, eye: 'globular', eyeNote: 'M13, een bol oude sterren', mark: 1,
    text: 'Aan één kant van het scheve vierkant van Hercules zit M13 verstopt: een bol van honderdduizenden sterren die samen om de Melkweg draaien. Hij is ruim 11 miljard jaar oud, veel ouder dan de zon.' },
  { id: 'scorpius', title: 'Antares, het hart van de Schorpioen', ra: 250, de: -31, fov: 48, cons: ['Sco'], w: 1.25, tool: EYE,
    text: 'Een van de weinige sterrenbeelden die echt op hun naam lijken: scharen, een gekrulde staart en een rood hart. Antares is een superreus, zo groot dat hij op de plek van de zon de baan van Mars zou opslokken.' },
  { id: 'centre', title: 'Het hart van de Melkweg', ra: 272, de: -28, fov: 56, cons: ['Sgr', 'Sco'], w: 1.25, faint: 1, tool: BIN,
    text: 'Zoek de theepot in de Boogschutter. Vlak naast de tuit, achter stof en zo’n 26.000 lichtjaar aan sterren, ligt het centrum van ons sterrenstelsel met zijn reusachtige zwarte gat. Speur hier met een verrekijker naar sterrenhopen en gloeiende wolken.' },
  { id: 'canopus', title: 'Canopus', ra: 95.99, de: -52.7, fov: 50, cons: ['Car'], w: 1, tool: EYE, mark: 1,
    text: 'De op één na helderste ster aan de nachthemel, op zo’n 310 lichtjaar. Ruimtesondes gebruiken hem al lang als vast punt om op te sturen, omdat hij helder is en ver van de baan van de zon staat.' },
  { id: 'clouds', title: 'De Magelhaense Wolken', ra: 50, de: -73, fov: 58, cons: [], w: 1.25, faint: 1, tool: EYE,
    text: 'Ze lijken op twee afgescheurde stukken Melkweg, maar het zijn kleine sterrenstelsels op zich, op ongeveer 160.000 en 200.000 lichtjaar. In 1987 ontplofte in de grootste een ster, zo helder dat je hem zonder telescoop kon zien.' },
  { id: 'omega', title: 'Omega Centauri', ra: 201.7, de: -47.48, fov: 40, cons: ['Cen'], w: 1.05, faint: 1, tool: BIN, eye: 'globular', eyeNote: 'Zo’n tien miljoen sterren', mark: 1,
    text: 'Het lijkt een wat wazige ster. Het is de grootste bolhoop van ons sterrenstelsel: zo’n tien miljoen sterren op 17.000 lichtjaar, en misschien de kern van een klein sterrenstelsel dat de Melkweg uit elkaar trok.' },
];

// peak [month, day], radiant, rate per hour under perfect skies
const SHOWERS = [
  ['Boötiden', [1, 3], 230, 49, 110, 'het vreemde hemellichaam 2003 EH1'], ['Lyriden', [4, 22], 271, 34, 18, 'komeet Thatcher'], ['Eta-Aquariden', [5, 6], 338, -1, 50, 'komeet Halley'],
  ['Delta-Aquariden', [7, 30], 340, -16, 25, 'waarschijnlijk komeet 96P/Machholz'], ['Perseïden', [8, 12], 48, 58, 100, 'komeet Swift-Tuttle'], ['Orioniden', [10, 21], 95, 16, 20, 'komeet Halley'],
  ['Leoniden', [11, 17], 152, 22, 15, 'komeet Tempel-Tuttle'], ['Geminiden', [12, 14], 112, 33, 150, 'planetoïde Phaethon'], ['Ursiden', [12, 22], 217, 76, 10, 'komeet Tuttle'],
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
  const con = CON[A.Constellation(...(e => [e.ra, e.dec])(A.Equator(id, A.MakeTime(date), n.obs, false, true))).symbol];
  const far = min >= 90 ? `${Math.floor(min / 60)} uur en ${min % 60} minuten` : `${min} minuten`;
  const ago = `Het licht dat je ziet, vertrok daar ${far} geleden.`;
  const T = {
    Mercury: ['Mercurius, als je snel bent', EYE, `De binnenste planeet komt nooit ver van de zon. Je ziet hem dus alleen laag in de schemering. ${ago}`],
    Venus: ['Venus', TEL, `Na de maan het helderste aan de nachthemel. Dikke wolken van zwavelzuur kaatsen het meeste zonlicht terug. In een kleine telescoop lijkt Venus een minimaantje, nu voor ${lit}% verlicht. ${ago}`],
    Mars: ['Mars', EYE, `De oranje gloed is roest: stof vol ijzer op een koude woestijn, half zo breed als de aarde. Mars staat nu in het sterrenbeeld ${con}, met magnitude ${dec(il.mag)}. Sterren fonkelen, Mars schijnt rustig. ${ago}`],
    Jupiter: ['Jupiter en zijn manen', BIN, `Jupiter overstraalt elke ster aan de nachthemel en staat nu in het sterrenbeeld ${con}. Houd een verrekijker heel stil en je ziet tot vier stipjes op een lijn ernaast: de manen die Galilei in 1610 ontdekte. Hier staan ze zoals ze vannacht staan. ${ago}`],
    Saturn: ['Saturnus', TEL, `Het rustige, lichtgele licht in het sterrenbeeld ${con}. Elke kleine telescoop laat de ringen zien. Ze zijn nu ${Math.abs(il.ring_tilt || 0).toFixed(0)}° naar ons toe gekanteld, ` + (Math.abs(il.ring_tilt || 0) < 10 ? 'dus ze lijken een dunne streep dwars door de planeet.' : 'dus ze steken duidelijk naast de planeet uit.') + ` ${ago}`],
  }[id];
  return { id, body: id, title: T[0], tool: T[1], text: T[2], fov: 46, cons: [], eye: id.toLowerCase(), eyeNote: { Mercury: `${lit}% verlicht`, Venus: `${lit}% verlicht`, Mars: 'Een klein oranje schijfje', Jupiter: 'De manen vannacht', Saturn: 'De ringen vannacht' }[id] };
}

function moonStop(n) {
  const m = n.moon, tz = n.place.tz, lit = Math.round(m.lit * 100), near = [];
  const v = bodyVec('Moon', new Date(n.start + 2 * 60 * MIN), n.obs);
  for (const [name, ra, de] of [['de Pleiaden', 56.75, 24.12], ['Aldebaran', 68.98, 16.51], ['Regulus', 152.09, 11.97], ['Spica', 201.3, -11.16], ['Antares', 247.35, -26.43], ['Pollux', 116.33, 28.03]]) near.push([sep(v, vec(ra, de)), name]);
  for (const p of PLANETS) near.push([sep(v, bodyVec(p, new Date(n.start), n.obs)), NL[p]]);
  near.sort((a, b) => a[0] - b[0]);
  const close = near[0][0] < 10 ? ` Vannacht staat de maan ongeveer ${Math.max(1, Math.round(near[0][0]))}° van ${near[0][1]}.` : '';
  return { id: 'Moon', body: 'Moon', title: m.name, tool: BIN, fov: 40, cons: [], eye: 'moon', eyeNote: `${lit}% verlicht`,
    text: `${lit}% van de kant die wij zien, ligt in het zonlicht.${close} De donkere vlekken zijn vlaktes van oude lava. ` + (m.lit > .9 ? 'De zon staat bijna recht achter ons, dus je ziet weinig schaduw. Let op de lichte stralen rond de krater Tycho, in het zuiden van de maan.' : 'Kijk langs de grens tussen licht en donker. Daar staat de zon laag en werpen de kraterwanden lange schaduwen.') + ` De volgende fase is ${m.next.name.toLowerCase()}, op ${dayName(m.next.date, tz)} om ${hm(m.next.date, tz)}.` };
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
    const when = sh.off < 1 ? 'bereiken vannacht hun piek' : 'zitten dicht bij hun piek';
    consider({ id: 'shower', shower: sh, title: `De ${sh.name}`, tool: EYE, ra: sh.ra, de: sh.de, fov: 92, cons: [],
      text: `Deze vallende sterren ${when}. Het zijn kruimels van ${sh.from} die hoog boven je verbranden. Ze lijken allemaal uit het gemarkeerde punt te komen, maar kunnen overal opduiken. Onder een perfecte hemel zie je er ongeveer ${sh.rate} per uur` + (moonUp ? '. De felle maan verbergt vannacht alle zwakke.' : ', in een stad veel minder.') + ' Ga liggen en geef je ogen twintig minuten. (De strepen hier zijn getekend, niet live.)' }, vec(sh.ra, sh.de), 12, 80);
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
    return { ...s, v, time: new Date(pick.t), text: 'Voor vroege vogels. ' + s.text };
  }).filter(Boolean).sort((a, b) => a.time - b.time).forEach(s => out.push(s));
  for (const s of out) { s.pos = altaz(rot(matrix(s.time, n.obs), typeof s.v === 'function' ? s.v(s.time) : s.v)); s.find = where(s.pos); }
  return out;
}

const api = { CON, NL, dec, A, RAD, rot, dot, vec, sep, altaz, matrix, bodyVec, localDay, addDays, toUTC, hm, dayName, tonight, buildNight, buildTour, events, dirName, where, shower, PLANETS, SHOW };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Tour = api;
})(typeof window !== 'undefined' ? window : globalThis);
