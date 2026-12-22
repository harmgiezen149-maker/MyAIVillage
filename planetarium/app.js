// The page: guide card, tour, time bar, search, place and display settings.
{
const T = window.Tour, { Sky, eyepiece, NAMED, CONS, DSO, PSIZE } = window.SkyView, $ = id => document.getElementById(id);
const CITIES = [['Amsterdam', 52.37, 4.9, 'Europe/Amsterdam'], ['Arnhem', 51.98, 5.91, 'Europe/Amsterdam'], ['Athene', 37.98, 23.73, 'Europe/Athens'], ['Auckland', -36.85, 174.76, 'Pacific/Auckland'], ['Bangkok', 13.75, 100.5, 'Asia/Bangkok'], ['Peking', 39.9, 116.4, 'Asia/Shanghai'], ['Berlijn', 52.52, 13.4, 'Europe/Berlin'], ['Bogotá', 4.71, -74.07, 'America/Bogota'], ['Brussel', 50.85, 4.35, 'Europe/Brussels'], ['Buenos Aires', -34.6, -58.38, 'America/Argentina/Buenos_Aires'], ['Caïro', 30.04, 31.24, 'Africa/Cairo'], ['Kaapstad', -33.92, 18.42, 'Africa/Johannesburg'], ['Chicago', 41.88, -87.63, 'America/Chicago'], ['Kopenhagen', 55.68, 12.57, 'Europe/Copenhagen'], ['Delhi', 28.61, 77.21, 'Asia/Kolkata'], ['Denver', 39.74, -104.99, 'America/Denver'], ['Dubai', 25.2, 55.27, 'Asia/Dubai'], ['Dublin', 53.35, -6.26, 'Europe/Dublin'], ['Groningen', 53.22, 6.57, 'Europe/Amsterdam'], ['Helsinki', 60.17, 24.94, 'Europe/Helsinki'], ['Hongkong', 22.32, 114.17, 'Asia/Hong_Kong'], ['Honolulu', 21.31, -157.86, 'Pacific/Honolulu'], ['Istanboel', 41.01, 28.98, 'Europe/Istanbul'], ['Jakarta', -6.21, 106.85, 'Asia/Jakarta'], ['Johannesburg', -26.2, 28.05, 'Africa/Johannesburg'], ['Lagos', 6.52, 3.38, 'Africa/Lagos'], ['Lima', -12.05, -77.04, 'America/Lima'], ['Lissabon', 38.72, -9.14, 'Europe/Lisbon'], ['Londen', 51.51, -.13, 'Europe/London'], ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'], ['Madrid', 40.42, -3.7, 'Europe/Madrid'], ['Melbourne', -37.81, 144.96, 'Australia/Melbourne'], ['Mexico-Stad', 19.43, -99.13, 'America/Mexico_City'], ['Mumbai', 19.08, 72.88, 'Asia/Kolkata'], ['Nairobi', -1.29, 36.82, 'Africa/Nairobi'], ['New York', 40.71, -74.01, 'America/New_York'], ['Oslo', 59.91, 10.75, 'Europe/Oslo'], ['Parijs', 48.86, 2.35, 'Europe/Paris'], ['Perth', -31.95, 115.86, 'Australia/Perth'], ['Praag', 50.08, 14.44, 'Europe/Prague'], ['Reykjavík', 64.15, -21.94, 'Atlantic/Reykjavik'], ['Rome', 41.9, 12.5, 'Europe/Rome'], ['São Paulo', -23.55, -46.63, 'America/Sao_Paulo'], ['Santiago', -33.45, -70.67, 'America/Santiago'], ['Seoel', 37.57, 126.98, 'Asia/Seoul'], ['Singapore', 1.35, 103.82, 'Asia/Singapore'], ['Stockholm', 59.33, 18.07, 'Europe/Stockholm'], ['Sydney', -33.87, 151.21, 'Australia/Sydney'], ['Tokio', 35.68, 139.65, 'Asia/Tokyo'], ['Toronto', 43.65, -79.38, 'America/Toronto'], ['Tromsø', 69.65, 18.96, 'Europe/Oslo'], ['Vancouver', 49.28, -123.12, 'America/Vancouver'], ['Wenen', 48.21, 16.37, 'Europe/Vienna'], ['Warschau', 52.23, 21.01, 'Europe/Warsaw'], ['Zürich', 47.38, 8.54, 'Europe/Zurich']].map(([name, lat, lon, tz]) => ({ name, lat, lon, tz })).sort((a, b) => a.name.localeCompare(b.name, 'nl'));
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const store = { get() { try { return JSON.parse(localStorage.getItem('planetarium') || '{}'); } catch { return {}; } }, set(o) { try { localStorage.setItem('planetarium', JSON.stringify({ ...this.get(), ...o })); } catch { /* private mode */ } } };
const okPlace = p => p && typeof p.name === 'string' && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && (() => { try { new Intl.DateTimeFormat('en', { timeZone: p.tz }); return true; } catch { return false; } })();

const saved = store.get(), sky = window.sky = new Sky($('back'), $('front'));
Object.assign(sky.opt, saved.opt || {});
let place = okPlace(saved.place) ? CITIES.find(c => c.lat === saved.place.lat && c.lon === saved.place.lon) || { ...saved.place, name: 'jouw plek' } : CITIES.find(c => c.tz === ZONE) || CITIES[0];
let N, tour = [], day, time, mode = 'home', stop = -1, picked = null, held = null; // held = what the view keeps following
let fly = null, running = false, auto = false, voice = false, deadline = 0, span = 1, speakId = 0, aim = null, told = 0;
const PT = window.Point, sensor = new PT.Pointer(), touch = matchMedia('(pointer:coarse)').matches;
const show = (id, on) => { $(id).hidden = !on; }, press = (id, on) => { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); };
const hv = (o, t) => T.rot(t ? T.matrix(t, N.obs) : sky.m, typeof o.v === 'function' ? o.v(t || time) : o.kind === 'body' ? T.bodyVec(o.name, t || time, N.obs) : o.v);

// ---- moving the view ----
function lookAt(o, { at = time, fov = sky.view.fov, secs = 2.6 } = {}) {
  const p = T.altaz(hv(o, at)), az0 = sky.view.az; let d = (p.az - az0 + 540) % 360 - 180;
  held = o; const to = { az: az0 + d, alt: Math.max(4, Math.min(86, p.alt)), fov };
  if (sky.still) secs = 0;
  fly = { t0: performance.now(), ms: secs * 1000, a: { ...sky.view }, b: to, ta: +time, tb: +at, bump: Math.min(35, Math.hypot(d, to.alt - sky.view.alt) * .25) };
}
const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
function setTime(d, user) { time = new Date(Math.max(N.t0, Math.min(N.t1, +d))); sky.setTime(time); clock(); if (user) { fly = null; if (mode === 'pick') facts(); } }
let last = 0, wasClock = '';
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, now - last); if (!sky.pointing && !fly && !running && dt < 30 && !drags.size) return; last = now; if (sky.pointing) return pointFrame(now, dt); // about 30 frames a second is enough at rest
  if (fly) {
    const u = fly.ms ? Math.min(1, (now - fly.t0) / fly.ms) : 1, e = ease(u);
    if (fly.ta !== fly.tb) setTime(fly.ta + (fly.tb - fly.ta) * e);
    for (const k of ['az', 'alt', 'fov']) sky.view[k] = fly.a[k] + (fly.b[k] - fly.a[k]) * e;
    sky.view.fov = Math.min(150, sky.view.fov + Math.sin(e * Math.PI) * fly.bump); sky.dirty = true; if (u >= 1) { fly = null; if (mode === 'pick') facts(); }
  } else if (running) {
    if (+time >= N.t1) { running = false; press('run', false); } else {
      setTime(+time + dt * 600); if (held && mode !== 'home') { const p = T.altaz(hv(held)); if (p.alt > 3) { sky.view.az = p.az; sky.view.alt = Math.min(86, p.alt); } sky.dirty = true; }
      if (mode === 'pick' && now % 500 < 34) facts();
    }
  }
  if (auto && mode === 'tour' && deadline) { $('prog').style.width = Math.min(100, 100 - (deadline - now) / span * 100) + '%'; if (now > deadline) { deadline = 0; stop < tour.length - 1 ? go(stop + 1) : setAuto(false); } }
  sky.draw(now);
}

// ---- the night ----
function setNight(d, keep) {
  day = d; N = T.buildNight(place, d); sky.setPlace(N.obs); const now = new Date(), live = d === T.tonight(now, place); tour = T.buildTour(N, live ? now : null);
  const first = live && +now > N.start && +now < N.end ? +now : Math.min(N.end, N.start + 90 * 6e4);
  time = new Date(keep || first); setTime(time); $('place').textContent = place.name; $('date').value = d; $('lat').value = place.lat; $('lon').value = place.lon;
  $('city').value = CITIES.some(c => c.name === place.name) ? place.name : ''; $('tznote').textContent = `Tijden in tijdzone ${place.tz.replace(/_/g, ' ')}.`; bar(); store.set({ place });
}
function home(move = true) {
  if (sky.pointing) { const now = new Date(), d = T.tonight(now, place); if (d !== day) setNight(d); time = now; sky.setTime(time); seen = ''; return follow(aim.kind === 'body' ? sky.body(aim.name) : aim); } // a new place while pointing
  mode = 'home'; stop = -1; picked = null; setAuto(false); hush(); sky.focus = new Set(); sky.target = null; sky.radiant = null; const tz = place.tz, f = d => T.hm(d, tz), m = N.moon;
  const live = day === T.tonight(new Date(), place), lit = Math.round(m.lit * 100);
  $('title').textContent = live ? `Vannacht boven ${place.name}` : `De nacht boven ${place.name}`; $('sub').textContent = T.dayName(T.toUTC(day, 12, tz), tz).replace(/^./, c => c.toUpperCase());
  const sun = N.polar === 'day' ? 'De zon gaat vannacht niet onder. Dit is de hemel die achter het daglicht schuilgaat.' : N.polar === 'night' ? 'De zon komt vandaag niet op.' : `De zon gaat onder om ${f(N.sunset)}` + (N.dark ? ` en om ${f(N.dark)} is het helemaal donker.` : '. Het wordt niet helemaal donker.');
  const mo = N.moonrise && N.moonset ? ` Hij komt op om ${f(N.moonrise)} en gaat onder om ${f(N.moonset)}.` : N.moonset ? ` Hij gaat onder om ${f(N.moonset)}.` : N.moonrise ? ` Hij komt op om ${f(N.moonrise)}.` : '';
  $('text').textContent = `${sun} De maan is voor ${lit}% verlicht${lit > 75 ? ', fel genoeg om de zwakste sterren te overstralen' : lit < 15 ? ', dus zwakke objecten zijn nu op hun best' : ''}.${mo}`;
  $('how').textContent = ''; show('eye', false); show('facts', false); show('stops', true);
  $('stops').replaceChildren(...tour.map((s, i) => { const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('time'), n = document.createElement('span'), w = document.createElement('small'); t.textContent = f(s.time); n.textContent = s.title; w.textContent = s.pos.alt > 75 ? 'recht boven je' : T.dirName(s.pos.az).slice(0, -2); b.append(t, n, w); b.onclick = () => go(i); li.append(b); return li; }));
  nav(); layout(); if (move && tour.length) {
    const moon = T.altaz(hv({ v: d => T.bodyVec('Moon', d, N.obs) })), az = moon.alt > 12 ? moon.az : tour[Math.min(2, tour.length - 1)].pos.az;
    held = null; fly = { t0: performance.now(), ms: sky.still ? 0 : 1800, a: { ...sky.view }, b: { az: sky.view.az + (az - sky.view.az + 540) % 360 - 180, alt: innerWidth > 760 ? 26 : 30, fov: innerWidth > 760 ? 92 : 84 }, ta: +time, tb: +time, bump: 0 };
  }
}
function nav() {
  $('card').classList.toggle('stop', mode === 'tour' || mode === 'pick');
  document.body.classList.toggle('point', mode === 'point'); show('chips', mode === 'point'); show('aim', touch && mode === 'home'); show('aim2', touch && mode !== 'home' && mode !== 'point');
  for (const [id, on] of Object.entries({ align: mode === 'point', unpoint: mode === 'point', begin: mode === 'home', prev: mode === 'tour', auto: mode !== 'pick' && mode !== 'point', voice: mode !== 'pick' && mode !== 'point', list: mode !== 'home' && mode !== 'point', next: mode === 'tour', back2: mode === 'pick' && stop >= 0 })) show(id, on);
  $('begin').disabled = !tour.length; $('count').textContent = mode === 'tour' ? `${stop + 1} van ${tour.length}` : ''; $('prev').disabled = stop < 1; $('prev').style.opacity = stop < 1 ? .35 : 1; $('next').textContent = stop === tour.length - 1 ? 'Klaar' : 'Verder'; if (mode !== 'tour' || !auto) $('prog').style.width = 0;
}
function pic(s, at) { const on = !!s.eye; show('eye', on); if (on) $('eyenote').textContent = eyepiece($('eye').firstChild, s, at, N.obs) || ''; }

// ---- tour ----
function go(i) {
  if (!tour[i]) return; const s = tour[i]; mode = 'tour'; stop = i; picked = null; running = false; press('run', false);
  $('title').textContent = s.title; $('sub').textContent = `${T.hm(s.time, place.tz)} · ${s.tool}`; $('text').textContent = s.text; $('how').textContent = s.find;
  show('facts', false); show('stops', false); nav(); pic(s, s.time); $('body').scrollTop = 0; layout();
  sky.focus = new Set(s.cons); sky.target = s.body || s.mark || s.shower ? s : null; sky.radiant = s.shower ? s.v : null;
  lookAt(s, { at: s.time, fov: innerWidth > 760 ? s.fov : s.fov * 1.12, secs: 3 }); speak(s); arm(s);
}
function arm(s) { span = 5000 + `${s.text} ${s.find}`.split(' ').length * 330; deadline = auto && !(voice && canSpeak()) ? performance.now() + span : 0; $('prog').style.width = 0; }
function setAuto(on) { auto = on; press('auto', on); $('auto').setAttribute('aria-label', on ? 'Rondleiding pauzeren' : 'Rondleiding vanzelf afspelen'); if (!on) { deadline = 0; $('prog').style.width = 0; } }
const canSpeak = () => 'speechSynthesis' in window && speechSynthesis.getVoices().some(v => v.lang.startsWith('nl'));
function hush() { speakId++; if ('speechSynthesis' in window) speechSynthesis.cancel(); }
function speak(s) {
  hush(); if (!voice || !canSpeak()) return; const id = speakId, vs = speechSynthesis.getVoices().filter(v => v.lang.startsWith('nl')), lines = [s.title + '.', ...`${s.text.replace(/ \(De strepen.*?\)/, '')} ${s.find}`.match(/[^.!?]+(?:\.\d+[^.!?]*)*[.!?]*/g)];
  lines.forEach((l, i) => { const u = new SpeechSynthesisUtterance(l.trim()); u.voice = vs.find(v => v.localService) || vs[0]; u.lang = u.voice.lang; u.rate = .95; if (i === lines.length - 1) u.onend = () => { if (id === speakId && auto) { span = 1500; deadline = performance.now() + span; } }; speechSynthesis.speak(u); });
}

// ---- one object ----
function pick(o, move) {
  if (sky.pointing) return follow(o);
  if (mode !== 'pick') hush(); setAuto(false); mode = 'pick'; picked = o; const con = o.kind === 'con' ? o.c : null; sky.focus = new Set(con ? [con] : []); sky.radiant = null; sky.target = con ? null : o;
  $('title').textContent = o.label || o.name; $('sub').textContent = { star: `Ster in het sterrenbeeld ${o.con}`, con: o.latin === o.name ? 'Sterrenbeeld' : `Sterrenbeeld, in het Latijn ${o.latin}`, dso: o.cat, body: o.name === 'Moon' ? N.moon.name : o.name === 'Sun' ? 'Onze ster' : 'Planeet' }[o.kind];
  $('text').textContent = o.kind === 'body' ? PSIZE[o.name] : o.note || (o.kind === 'con' ? conText(o) : ''); show('stops', false); show('facts', true);
  const t = tour.find(s => s.body === o.name && o.kind === 'body'); pic(t || (o.name === 'Moon' ? { eye: 'moon', eyeNote: '' } : {}), time); nav(); facts(); $('body').scrollTop = 0; layout(); if (move) lookAt(o, { fov: Math.min(sky.view.fov, con ? 60 : 50) });
}
const conText = o => { const s = NAMED.find(n => n.con === o.name && n.proper) || NAMED.find(n => n.con === o.name); return s ? `De helderste ster met een naam is hier ${s.name}.` : ''; };
function facts() {
  const o = picked, p = T.altaz(hv(o)), v = o.kind === 'body' ? d => T.bodyVec(o.name, d, N.obs) : o.v, e = facts.key === o.key + day + place.name ? facts.ev : (facts.key = o.key + day + place.name, facts.ev = T.events(N, v)), f = d => T.hm(d, place.tz);
  $('how').textContent = p.alt > 0 ? T.where(p) : e.never ? 'Het blijft vannacht onder de horizon.' : !e.upInDark && o.name !== 'Sun' ? 'Het staat alleen bij daglicht boven de horizon.' : 'Het staat nu onder de horizon.';
  const rows = [['Hoogte', p.alt > 0 ? `${Math.round(p.alt)}° in het ${T.dirName(p.az)}` : 'Onder de horizon']];
  if (o.mag !== undefined) rows.push(['Helderheid', `Magnitude ${T.dec(o.mag)}${o.mag > 6 ? ', met een verrekijker' : o.mag > 4.2 ? ', bij een donkere hemel' : ''}`]);
  if (o.kind === 'body' && o.name !== 'Sun') { const il = sky.info[o.name]; if (o.name !== 'Moon') rows.push(['Afstand', `${(il.geo_dist * 149.6).toFixed(0)} miljoen km`]); if (['Moon', 'Venus', 'Mercury'].includes(o.name)) rows.push(['Verlicht', `${Math.round(il.phase_fraction * 100)}%`]); }
  if (e.always) rows.push(['Vannacht', 'De hele nacht boven de horizon']); if (e.rise) rows.push(['Komt op', f(e.rise)]); if (e.set) rows.push(['Gaat onder', f(e.set)]); if (e.upInDark && o.name !== 'Sun') rows.push(['Hoogst in het donker', `${Math.round(e.best.alt)}° om ${f(new Date(e.best.t))}`]);
  $('facts').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
}

// ---- time bar ----
function clock() { const s = T.hm(time, place.tz); $('scrub').value = (time - N.t0) / (N.t1 - N.t0) * 1000; if (s === wasClock) return; wasClock = s; $('clock').firstChild.textContent = s; $('scrub').setAttribute('aria-valuetext', s); const a = sky.sunAlt; $('clock').lastChild.textContent = a > -.8 ? 'Daglicht' : a > -6 ? 'Schemering' : a > -18 ? 'Bijna donker' : 'Donker'; }
function bar() {
  const at = t => (t - N.t0) / (N.t1 - N.t0) * 100, tone = a => a > 0 ? '#8fb9bd' : a > -6 ? '#c98a78' : a > -12 ? '#5d5f6e' : a > -18 ? '#27495a' : '#0f323e';
  const ss = N.samples.filter((s, i) => s.t >= N.t0 && s.t <= N.t1 && i % 2 === 0); $('bar').style.background = `linear-gradient(90deg,${ss.map(s => `${tone(s.sun)} ${at(s.t).toFixed(1)}%`)})`;
  $('dots').innerHTML = tour.map(s => `<i style="left:${at(s.time)}%"></i>`).join('');
  const out = []; for (let t = Math.ceil((N.t0 + 18e5) / 36e5) * 36e5; t < N.t1 - 12e5; t += 36e5) { const h = +T.hm(new Date(t), place.tz).slice(0, 2); if (h % 2 === 0) out.push(`<span style="left:${at(t)}%">${T.hm(new Date(t), place.tz)}</span>`); } $('ticks').innerHTML = out.join(''); wasClock = ''; clock();
}
// Keep the thing you look at in the middle of the sky that is left free by the card.
function layout() { const W = innerWidth, H = innerHeight, r = $('card').getBoundingClientRect(); if (W > 760) { sky.cx = (r.right + W) / 2 / W; sky.cy = (H - 60) / 2 / H; } else { sky.cx = .5; sky.cy = (64 + r.top) / 2 / H; } sky.dirty = true; }

// ---- hands on the sky ----
const drags = new Map(), cv = $('front'); let moved = 0, pinch = 0;
const zoom = (k, x, y) => { if (sky.pointing) { sky.view.fov = Math.max(20, Math.min(110, sky.view.fov * k)); return; } fly = null; const v = sky.view, before = x === undefined ? null : T.altaz(sky.unproj(x, y)); v.fov = Math.max(6, Math.min(150, v.fov * k)); if (before && !held) { sky.basis(); const a = T.altaz(sky.unproj(x, y)); if (before.alt < 70) { v.az += ((before.az - a.az + 540) % 360 - 180); v.alt = Math.max(-15, Math.min(89, v.alt + before.alt - a.alt)); } } sky.dirty = true; };
const pan = (dx, dy) => { if (sky.pointing) { const h = Math.max(.25, Math.hypot(sky.F[0], sky.F[1])); sensor.turn(-dx / (sky.S * T.RAD) / h); sensor.locked = true; return; } fly = null; held = null; const v = sky.view, s = sky.S * T.RAD; v.az = (v.az - dx / s / Math.max(.25, Math.cos(v.alt * T.RAD)) + 360) % 360; v.alt = Math.max(-15, Math.min(89, v.alt + dy / s)); sky.dirty = true; };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); if (!drags.size) moved = 0; drags.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; close(); };
cv.onpointermove = e => {
  const p = drags.get(e.pointerId); if (!p) { cv.style.cursor = e.pointerType === 'mouse' && sky.pick(e.clientX, e.clientY) ? 'pointer' : ''; return; }
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.hypot(dx, dy); drags.set(e.pointerId, [e.clientX, e.clientY]);
  if (drags.size === 2) { const [a, b] = [...drags.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; } else if (moved > 6) { cv.classList.add('drag'); pan(dx, dy); }
};
cv.onpointerup = cv.onpointercancel = e => { if (drags.size === 1 && moved <= 6 && e.type === 'pointerup') { const o = sky.pick(e.clientX, e.clientY); if (o) pick(o); } drags.delete(e.pointerId); pinch = 0; cv.classList.remove('drag'); };
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003), e.clientX, e.clientY); }, { passive: false });
addEventListener('keydown', e => {
  if (e.key === 'Escape') return close(true); if (/INPUT|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return; const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
  if (k && e.target === cv) { pan(...k); e.preventDefault(); } else if (k && mode === 'tour' && k[0]) go(stop + (k[0] < 0 ? 1 : -1)); else if (e.key === '+' || e.key === '=') zoom(.85); else if (e.key === '-') zoom(1.18);
});

// ---- panels ----
const POPS = { place: 'p-place', find: 'p-find', set: 'p-set' };
function close(focus) { for (const [b, p] of Object.entries(POPS)) { if (focus && !$(p).hidden) $(b).focus(); show(p, false); $(b).setAttribute('aria-expanded', false); $(b).classList.remove('on'); } }
for (const [b, p] of Object.entries(POPS)) $(b).onclick = () => { const open = $(p).hidden; close(); if (open) { show(p, true); $(b).setAttribute('aria-expanded', true); $(b).classList.add('on'); if (b === 'find') { $('q').value = ''; search(); $('q').focus(); } } };
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function search() {
  const q = plain($('q').value.trim()), all = [...sky.bodies, ...DSO, ...CONS, ...NAMED], kind = { star: 'Ster', con: 'Sterrenbeeld', dso: 'Nevel of sterrenhoop', body: 'Zonnestelsel' };
  const list = q ? all.filter(o => plain(`${o.label || o.name} ${o.cat || ''} ${o.en || ''}`).includes(q)).sort((a, b) => plain(b.label || b.name).startsWith(q) - plain(a.label || a.name).startsWith(q)).slice(0, 8) : sky.bodies.filter(b => b.h[2] > .05 && b.name !== 'Sun' && b.name !== 'Uranus').concat(NAMED.filter(s => s.proper && hv(s)[2] > .3).slice(0, 5));
  $('found').replaceChildren(...list.map(o => { const b = document.createElement('button'), s = document.createElement('small'), up = hv(o)[2] > 0; b.textContent = o.label || o.name; s.textContent = kind[o.kind] + (up ? '' : ', nu niet te zien'); b.append(s); b.onclick = () => { close(); pickFound(o); }; return b; }));
  if (!list.length) $('found').textContent = 'Niets gevonden. Probeer een planeet, een sterrenbeeld of een heldere ster.';
}
function pickFound(o) { if (sky.pointing) return follow(o); // if it isn't up yet, move to the moment it stands highest
  const e = T.events(N, o.kind === 'body' ? d => T.bodyVec(o.name, d, N.obs) : o.v); pick(o); if (e.never || !e.upInDark && o.name !== 'Sun') return; const at = hv(o)[2] > .09 && sky.sunAlt < -6 ? time : new Date(e.best.t); lookAt(o, { at, fov: o.kind === 'con' ? 60 : 45 }); }
$('q').oninput = search; $('q').onkeydown = e => { if (e.key === 'Enter') $('found').querySelector('button')?.click(); };
$('city').innerHTML = '<option value="" hidden>Eigen plek</option>' + CITIES.map(c => `<option>${c.name}</option>`).join('');
$('city').onchange = e => { place = CITIES.find(c => c.name === e.target.value); setNight(T.tonight(new Date(), place)); home(); };
const own = () => { const lat = parseFloat($('lat').value.replace(',', '.')), lon = parseFloat($('lon').value.replace(',', '.')); if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { $('tznote').textContent = 'De breedte loopt van −90 tot 90, de lengte van −180 tot 180.'; return; } place = { name: 'jouw plek', lat, lon, tz: ZONE }; setNight(day); home(); };
$('lat').onchange = $('lon').onchange = own; $('date').onchange = e => { if (/^(19|20|21)\d\d-/.test(e.target.value)) { setNight(e.target.value); home(); } };
$('today').onclick = () => { setNight(T.tonight(new Date(), place)); home(); close(); };
for (const k of ['lines', 'names', 'grid', 'land']) { $('o-' + k).checked = sky.opt[k]; $('o-' + k).onchange = e => { sky.opt[k] = e.target.checked; sky.dirty = true; store.set({ opt: sky.opt }); }; }
$('o-red').checked = !!saved.red; show('red', !!saved.red); $('o-red').onchange = e => { show('red', e.target.checked); store.set({ red: e.target.checked }); };
const dark = () => { for (const b of $('dark').children) { const on = +b.dataset.v === sky.opt.limit; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }; $('dark').onclick = e => { if (e.target.dataset.v) { sky.opt.limit = +e.target.dataset.v; sky.dirty = true; dark(); store.set({ opt: sky.opt }); } }; dark();

$('begin').onclick = () => go(0); $('prev').onclick = () => go(stop - 1); $('next').onclick = () => stop === tour.length - 1 ? home() : go(stop + 1); $('list').onclick = () => home(); $('back2').onclick = () => go(stop);
$('auto').onclick = () => { setAuto(!auto); if (!auto) return; if (mode === 'home') go(0); else { arm(tour[stop]); if (voice && canSpeak()) speak(tour[stop]); } };
$('voice').onclick = () => { voice = !voice; if (voice && !canSpeak()) { voice = false; $('how').textContent = 'Dit apparaat heeft geen Nederlandse stem om mee voor te lezen.'; return; } press('voice', voice); if (mode === 'tour') { if (voice) speak(tour[stop]); else hush(); if (auto) arm(tour[stop]); } };
$('run').onclick = () => { fly = null; if (+time >= N.t1) setTime(N.t0); running = !running; press('run', running); setAuto(false); };
$('scrub').oninput = e => { running = false; press('run', false); setAuto(false); setTime(N.t0 + e.target.value / 1000 * (N.t1 - N.t0), true); held = null; };
if ('speechSynthesis' in window) speechSynthesis.getVoices(); addEventListener('pagehide', hush);

// ---- pointing the phone ----
const LINK = 'https://claude.ai/artifact/9SEJjZrqMiHLKoU4uZG5gp', body = n => sky.body(n), name = o => o.label || o.name, deg = x => Math.round(Math.abs(x));
let perms = null, motion = '', lock = null, seen = '';
const readMotion = async () => { try { motion = String(await perms.state('motion')); } catch { motion = ''; } };
if (window.claude?.use) window.claude.use('permissions').then(async p => { perms = p; if (p) { await readMotion(); if (flag() !== null && motion === 'granted') { const f = flag(); clearFlag(); begin(f, true); } } }).catch(() => {});
const flag = () => { try { return sessionStorage.getItem('richten'); } catch { return null; } }, clearFlag = () => { try { sessionStorage.removeItem('richten'); } catch { /* fine */ } };
const asker = () => [window.DeviceOrientationEvent, window.DeviceMotionEvent].find(E => typeof E?.requestPermission === 'function');
function tell(t, link) { close(); $('note').querySelector('p').textContent = t; show('copy', !!link); show('note', true); $('noteok').focus(); }
const blocked = () => tell('De Claude-app geeft de bewegingssensoren niet door aan deze pagina. Open de link in de browser van je telefoon (Safari of Chrome) en log daar in bij Claude. Gebruik je al een browser? Kijk dan of de pagina bewegingssensoren mag gebruiken.', true);
$('noteok').onclick = () => show('note', false);
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(LINK); $('copy').textContent = 'Gekopieerd'; } catch { $('note').querySelector('p').textContent = LINK; } };
async function begin(want, again) {
  const key = typeof want === 'string' ? want : mode === 'tour' ? tour[stop]?.body || '' : picked?.kind === 'body' ? picked.name : '', other = typeof want === 'string' ? null : mode === 'tour' && !tour[stop].body ? { ...tour[stop], name: tour[stop].title } : mode === 'pick' && picked.kind !== 'body' ? picked : null;
  if (motion === 'unavailable') return blocked();
  if (perms && motion !== 'granted') { // allowing reloads the page, so remember what we were doing
    try { sessionStorage.setItem('richten', key); } catch { /* fine */ }
    try { await perms.request(['motion']); } catch { /* the check below decides */ } await readMotion(); again = true;
    if (/denied|unavailable/.test(motion)) { clearFlag(); return motion === 'denied' ? tell('Deze pagina mag de bewegingssensoren niet gebruiken. Je kunt dat aanpassen in het menu met toestemmingen van de pagina.') : blocked(); }
  }
  const tap = () => tell('Toestemming gegeven. Tik nog één keer op “Richt je telefoon op de hemel”.'); // iOS only asks after a tap
  const E = asker(); if (E) { try { if (await E.requestPermission() !== 'granted') return tell('Zonder toestemming voor de bewegingssensoren kan de pagina niet zien waar je telefoon heen wijst. Tik opnieuw op de knop om het nog eens te proberen.'); } catch { return again ? tap() : blocked(); } }
  clearFlag(); sensor.start(); await new Promise(r => { const t0 = performance.now(), w = () => sensor.raw || performance.now() - t0 > 1800 ? r() : setTimeout(w, 60); w(); });
  if (!sensor.raw) { sensor.stop(); return blocked(); }
  hush(); setAuto(false); running = false; press('run', false); fly = held = null; const now = new Date(), d = T.tonight(now, place); if (d !== day) setNight(d); time = now; sky.pointing = true; sky.setTime(time); sky.view.fov = 62; sky.radiant = null; sky.resize();
  mode = 'point'; show('note', false); show('stops', false); show('facts', false); show('eye', false); nav();
  const up = [...T.PLANETS, 'Moon'].map(body).filter(b => b.h[2] > .05).sort((a, b) => a.mag - b.mag); follow(other || body(key) || up.find(b => b.name !== 'Moon') || up[0] || body('Jupiter'));
  try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; }
}
function follow(o) {
  aim = o; stop = -1; picked = null; sky.target = o; sky.focus = new Set(o.kind === 'con' ? [o.c] : o.cons || []); $('title').textContent = o.kind || o.body ? `Volg ${name(o)}` : name(o); $('text').textContent = sensor.north ? 'Klopt de richting niet? Zet de echte maan of een planeet in het kruisje en tik op Gelijkzetten. Of sleep de hemel opzij.' : 'Je telefoon weet niet waar het noorden is. Zet de echte maan of een planeet in het kruisje en tik op Gelijkzetten.';
  if (sky.sunAlt > -3) $('text').textContent = `Je kijkt dwars door het daglicht heen. ${$('text').textContent} Kijk nooit zelf naar de zon, ook niet met een verrekijker.`;
  chips(); told = 0; layout();
}
function chips() {
  const list = ['Moon', ...T.PLANETS].map(body).sort((a, b) => (b.h[2] > 0) - (a.h[2] > 0)), k = aim.name + list.map(b => Math.round(T.altaz(b.h).alt)); if (k === seen) return; seen = k; const old = $('chips').scrollLeft;
  $('chips').replaceChildren(...list.map(b => { const e = document.createElement('button'), s = document.createElement('small'), a = Math.round(T.altaz(b.h).alt); e.textContent = b.label; s.textContent = a > 0 ? `${a}° hoog` : 'onder'; e.append(s); e.classList.toggle('on', b.name === aim.name); e.setAttribute('aria-pressed', b.name === aim.name); e.onclick = () => follow(body(b.name)); return e; })); $('chips').scrollLeft = old;
}
const aimH = () => aim.kind === 'body' ? body(aim.name).h : hv(aim);
function pointFrame(now, dt) {
  if (Date.now() - time > 1000) { time = new Date(); sky.setTime(time); }
  const a = sensor.frame(dt, screen.orientation?.angle ?? window.orientation ?? 0); if (a) { sky.att = a; sky.view.az = PT.azimuth(a.F); sky.view.alt = PT.height(a.F); sky.dirty = true; }
  sky.draw(now); if (now - told < 250) return; told = now; const h = aimH(), p = T.altaz(h), dz = PT.wrap(p.az - sky.view.az), dh = p.alt - sky.view.alt, off = T.sep(h, sky.F); chips();
  $('sub').textContent = `${p.alt > 0 ? `${Math.round(p.alt)}° hoog in het ${T.dirName(p.az)}` : 'Onder de horizon'} · nu ${T.hm(time, place.tz)}, ${place.name}`;
  let t; if (off < 5) t = p.alt > 0 ? `Raak: je wijst naar ${name(aim)}.` : `${name(aim)} staat daar, onder de grond.`;
  else { const side = Math.abs(sky.view.alt) < 75 && deg(dz) > 3 ? `Draai ${deg(dz)}° naar ${dz > 0 ? 'rechts' : 'links'}` : '', tilt = deg(dh) > 3 ? `${side ? ' en richt' : 'Richt'} ${deg(dh)}° ${dh > 0 ? 'omhoog' : 'omlaag'}` : ''; t = side + tilt + '.'; if (t === '.') t = 'Bijna goed.'; }
  if (p.alt <= 0) { const k = 'rise' + aim.name + day; if (follow.k !== k) { follow.k = k; follow.e = T.events(N, aim.kind === 'body' ? d => T.bodyVec(aim.name, d, N.obs) : aim.v); } const r = follow.e.rise; if (r && r > time) t += ` Komt op om ${T.hm(r, place.tz)}.`; }
  if ($('how').textContent !== t) $('how').textContent = t;
}
function endPoint() { sensor.stop(); sky.pointing = false; sky.att = null; sky.view.alt = Math.max(5, Math.min(86, sky.view.alt)); sky.view.fov = 84; sky.resize(); lock?.release?.().catch(() => {}); lock = null; seen = ''; setTime(new Date()); home(false); }
$('aim').onclick = $('aim2').onclick = () => begin(); $('unpoint').onclick = endPoint;
$('align').onclick = () => { const p = T.altaz(aimH()), ok = p.alt > 0 && sensor.align(p.az); $('text').textContent = ok ? `Gelijkgezet op ${name(aim)}. Alles staat nu op zijn plek.` : p.alt > 0 ? 'Je wijst te steil omhoog om dit te kunnen meten. Kies iets dat lager staat.' : `${name(aim)} staat onder de horizon. Kies eerst iets dat je nu echt ziet.`; layout(); };
document.addEventListener('visibilitychange', async () => { if (!document.hidden && sky.pointing) try { lock = await navigator.wakeLock.request('screen'); } catch { /* fine */ } });

const boot = d => {
  sky.resize(); const back = d && okPlace(d.place) && d.day; if (back) place = d.place; setNight(back ? d.day : T.tonight(new Date(), place), back ? d.time : 0); home(false);
  if (back && d.view) Object.assign(sky.view, d.view); if (back && d.stop >= 0 && tour[d.stop]) go(d.stop); else if (!back) { const v = sky.view; home(); Object.assign(v, fly.b); fly = null; }
  new ResizeObserver(() => { sky.resize(); layout(); }).observe($('front')); const co = new ResizeObserver(layout); co.observe($('card')); requestAnimationFrame(frame);
  document.fonts?.ready.then(layout);
};
window.claude?.hot?.snapshot?.(() => ({ place, day, time: +time, stop, view: { ...sky.view } }));
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
}
