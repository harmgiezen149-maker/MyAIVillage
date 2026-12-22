const test = require('node:test'), assert = require('node:assert'), P = require('../point.js');
const at = (a, az, alt) => { assert.ok(Math.abs(P.wrap(P.azimuth(a.F) - az)) < .01, `az ${P.azimuth(a.F)}`); assert.ok(Math.abs(P.height(a.F) - alt) < .01, `alt ${P.height(a.F)}`); };
const close = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${a} vs ${b}`));
test('upright phone looks at the horizon; tilting back looks up', () => {
  at(P.axes(0, 90, 0), 0, 0); at(P.axes(270, 90, 0), 90, 0); at(P.axes(180, 120, 0), 180, 30); at(P.axes(0, 60, 0), 0, -30);
  const a = P.axes(270, 90, 0); close(a.U, [0, 0, 1]); close(a.R, [-1, 0, 0]); // facing east, south is on the right
});
test('landscape keeps the top of the picture up', () => {
  const a = P.axes(90, 0, -90, 90); at(a, 0, 0); close(a.U, [0, 0, 1]); close(a.R, [0, -1, 0]);
});
test('yaw turns clockwise', () => at(P.axes(0, 100, 0, 0, 40), 40, 10));
test('iOS: heading fixes north, and it holds while pointing up', () => {
  const p = new P.Pointer(); p.read({ type: 'deviceorientation', alpha: 50, beta: 45, gamma: 0, webkitCompassHeading: 100 });
  assert.ok(Math.abs(P.azimuth(p.frame(16, 0).F) - 100) < .01); p.now = null;
  p.read({ type: 'deviceorientation', alpha: 50, beta: 130, gamma: 0, webkitCompassHeading: 280 }); // flipped heading must be ignored
  at(p.frame(16, 0), 100, 40);
});
test('align puts the target in the middle and stays there', () => {
  const p = new P.Pointer(); p.read({ type: 'deviceorientationabsolute', alpha: 200, beta: 115, gamma: 3 }); p.frame(16, 0); assert.ok(p.align(144.5));
  assert.ok(Math.abs(P.azimuth(p.frame(16, 0).F) - 144.5) < .01);
});
