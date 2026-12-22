// node --test planetarium/tests/tour.test.js
const test = require('node:test'), assert = require('node:assert'), T = require('../tour.js');
const AMS = { name: 'Amsterdam', lat: 52.37, lon: 4.9, tz: 'Europe/Amsterdam' };
const near = (d, iso, min) => assert.ok(Math.abs(d - new Date(iso)) < min * 6e4, `${d?.toISOString()} is not near ${iso}`);

test('22 December 2026 over Amsterdam', () => {
  const n = T.buildNight(AMS, '2026-12-22'), tour = T.buildTour(n);
  near(n.sunset, '2026-12-22T15:29:00Z', 3); near(n.sunrise, '2026-12-23T07:48:00Z', 3);
  near(n.moon.next.date, '2026-12-24T01:28:00Z', 3); assert.equal(n.moon.next.name, 'Volle maan');
  for (const id of ['Moon', 'Saturn', 'Jupiter', 'Mars', 'Venus', 'shower', 'orion']) assert.ok(tour.some(s => s.id === id), id);
});
test('tonight is the coming night by day and the current night before dawn', () => {
  assert.equal(T.tonight(new Date('2026-12-22T02:00:00Z'), AMS), '2026-12-21');
  assert.equal(T.tonight(new Date('2026-12-22T07:35:00Z'), AMS), '2026-12-22');
  assert.equal(T.tonight(new Date('2026-12-22T22:59:00Z'), AMS), '2026-12-22');
});
test('local noon survives clock changes', () => {
  assert.equal(T.toUTC('2026-03-29', 12, AMS.tz).toISOString(), '2026-03-29T10:00:00.000Z');
  assert.equal(T.toUTC('2026-10-25', 12, AMS.tz).toISOString(), '2026-10-25T11:00:00.000Z');
});
test('every stop is above the horizon and in time order, all year and all over the world', () => {
  for (const [lat, lon, tz] of [[52.37, 4.9, 'Europe/Amsterdam'], [-33.87, 151.21, 'Australia/Sydney'], [0, -78.5, 'America/Guayaquil'], [69.65, 18.96, 'Europe/Oslo'], [21.3, -157.9, 'Pacific/Honolulu'], [-90, 0, 'UTC'], [90, 0, 'UTC']])
    for (let m = 1; m <= 12; m++) {
      const day = `2027-${String(m).padStart(2, '0')}-15`, n = T.buildNight({ name: 'x', lat, lon, tz }, day), tour = T.buildTour(n), at = `${lat} ${day}`;
      assert.ok(tour.length >= 4, `${at}: ${tour.length} stops`); assert.ok(n.t1 > n.t0, at);
      tour.forEach((s, i) => { assert.ok(s.pos.alt > 4, `${at} ${s.id} at ${s.pos.alt}`); if (i) assert.ok(s.time >= tour[i - 1].time, at); assert.ok(!/undefined|NaN|null/.test(s.text + s.find + s.title), at); });
    }
});
test('highest point ignores daylight', () => {
  const n = T.buildNight(AMS, '2026-12-22'), e = T.events(n, d => T.bodyVec('Venus', d, n.obs));
  near(e.rise, '2026-12-23T03:38:00Z', 6); assert.ok(e.best.t < n.sunrise && e.best.alt > 15);
});
