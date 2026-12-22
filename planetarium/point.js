// Turns the phone's motion sensors into a viewing direction. No page code, so the maths also runs in Node.
(function (root) {
'use strict';
const RAD = Math.PI / 180, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;

// Device angles (W3C deviceorientation, in degrees) to the screen's axes in horizontal vectors: x north, y west, z up.
// F is where the back of the phone points, R and U are the right and top of the screen. yaw turns everything clockwise.
function axes(alpha, beta, gamma, screen = 0, yaw = 0) {
  const [cA, sA, cB, sB, cG, sG] = [alpha, beta, gamma].flatMap(d => [Math.cos(d * RAD), Math.sin(d * RAD)]);
  const X = [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG], Y = [-cB * sA, cA * cB, sB], Z = [cA * sG + cG * sA * sB, sA * sG - cA * cG * sB, cB * cG]; // east, north, up
  const c = Math.cos(screen * RAD), s = Math.sin(screen * RAD), cy = Math.cos(yaw * RAD), sy = Math.sin(yaw * RAD);
  const hor = ([e, n, u]) => [n * cy - e * sy, -(e * cy + n * sy), u];
  return { F: hor(Z.map(x => -x)), R: hor(X.map((x, i) => x * c - Y[i] * s)), U: hor(X.map((x, i) => x * s + Y[i] * c)) };
}
const azimuth = h => (Math.atan2(-h[1], h[0]) / RAD + 360) % 360, height = h => Math.asin(Math.max(-1, Math.min(1, h[2]))) / RAD;

class Pointer {
  constructor() { this.trim = 0; this.compass = null; this.locked = false; this.raw = null; this.now = null; this.on = e => this.read(e); }
  // Android gives angles measured from north; iOS gives them from an arbitrary start, plus a compass heading.
  read(e) {
    if (e.alpha === null || e.beta === null || e.alpha === undefined) return;
    const abs = e.type === 'deviceorientationabsolute' || e.absolute === true, ios = typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0;
    if (abs) this.absolute = true; else if (this.absolute) return; // once there is a real north, ignore the relative events
    if (ios && !this.locked) {
      // The heading is only dependable with the phone tilted forward, not when it points above the horizon.
      const good = e.beta > 10 && e.beta < 80 && Math.abs(e.gamma) < 40, off = wrap(e.webkitCompassHeading - azimuth(axes(e.alpha, e.beta, e.gamma).F));
      if (this.compass === null || (good && !this.sure)) { this.compass = off; this.sure = good; } else if (good) this.compass = wrap(this.compass + wrap(off - this.compass) * .04);
    }
    this.north = abs || ios || this.locked; this.raw = [e.alpha, e.beta, e.gamma]; this.stamp = Date.now();
  }
  start() { this.trim = 0; this.locked = this.sure = this.absolute = false; this.compass = this.raw = this.now = null; addEventListener('deviceorientationabsolute', this.on); addEventListener('deviceorientation', this.on); }
  stop() { removeEventListener('deviceorientationabsolute', this.on); removeEventListener('deviceorientation', this.on); }
  // Smoothed axes for this frame; dt in milliseconds.
  frame(dt, screen) {
    if (!this.raw) return null; const t = axes(...this.raw, screen, (this.compass || 0) + this.trim); if (!this.now) return this.now = t;
    const k = 1 - Math.exp(-dt / 110), mix = (a, b) => a.map((x, i) => x + (b[i] - x) * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    if (dot(this.now.F, t.F) < -.5 || dot(this.now.U, t.U) < -.5) return this.now = t;
    const F = unit(mix(this.now.F, t.F)), u = mix(this.now.U, t.U), d = dot(u, F), U = unit(u.map((x, i) => x - F[i] * d));
    return this.now = { F, U, R: [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]] };
  }
  turn(d) { this.trim = wrap(this.trim + d); }
  // Say that the phone now points at this azimuth. False when it points too steeply to tell.
  align(az) { if (!this.now || Math.abs(height(this.now.F)) > 72) return false; this.turn(wrap(az - azimuth(this.now.F))); this.locked = this.north = true; this.now = null; return true; }
}
const api = { axes, azimuth, height, wrap, Pointer };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Point = api;
})(typeof window !== 'undefined' ? window : globalThis);
