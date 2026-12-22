// Draws the dome: a WebGL layer (air, twilight, Milky Way, land) under a 2D layer (stars, lines, planets, names).
(function () {
'use strict';
const T = window.Tour, { A, RAD, rot, dot, vec, altaz } = T, D = window.SKY_DATA, TAU = Math.PI * 2;
const ACC = '#ff8f78', INK = '#e6f2ec', LINE = '#7fb9b4';

// ---- catalogue ----
const raw = Uint8Array.from(atob(D.stars), c => c.charCodeAt(0)), dv = new DataView(raw.buffer), COUNT = raw.length / 6;
const SV = new Float32Array(COUNT * 3), HV = new Float32Array(COUNT * 3), MAG = new Float32Array(COUNT), COL = new Uint8Array(COUNT);
const TINTS = ['#9dbcff', '#bcd2ff', '#e4ecff', '#fff9f0', '#ffecca', '#ffd3a0', '#ffb87c'];
for (let i = 0; i < COUNT; i++) {
  const v = vec(dv.getUint16(i * 6, true) / 65536 * 360, dv.getInt16(i * 6 + 2, true) / 32767 * 90), bv = raw[i * 6 + 5] / 80 - .5;
  SV.set(v, i * 3); MAG[i] = raw[i * 6 + 4] / 25 - 2;
  COL[i] = bv < -.1 ? 0 : bv < .1 ? 1 : bv < .35 ? 2 : bv < .7 ? 3 : bv < 1.05 ? 4 : bv < 1.45 ? 5 : 6;
}
const starVec = i => [SV[i * 3], SV[i * 3 + 1], SV[i * 3 + 2]];
const GREEK = { α: 'Alpha', β: 'Beta', γ: 'Gamma', δ: 'Delta', ε: 'Epsilon', ζ: 'Zeta', η: 'Eta', θ: 'Theta', ι: 'Iota', κ: 'Kappa', λ: 'Lambda', μ: 'Mu', ν: 'Nu', ξ: 'Xi', ο: 'Omicron', π: 'Pi', ρ: 'Rho', σ: 'Sigma', τ: 'Tau', υ: 'Upsilon', φ: 'Phi', χ: 'Chi', ψ: 'Psi', ω: 'Omega' };
const NAMED = D.named.map(([i, name, b, c]) => ({ kind: 'star', i, key: 's' + i, proper: !!name, name: { Polaris: 'Poolster', Vega: 'Wega', Betelgeuse: 'Betelgeuze' }[name] || name || `${GREEK[b[0]] || b}${b.slice(1)} (${T.CON[c] || c})`, en: name, con: T.CON[c] || c, mag: MAG[i], v: starVec(i) }));
const LINES = Object.entries(D.lines).map(([c, ls]) => ({ c, ls: ls.map(l => l.map(p => vec(p[0], p[1]))) }));
const CONS = Object.entries(D.cons).map(([c, [name, en, rank, ra, de]]) => {
  // Name goes in the middle of the drawn figure.
  const m = [0, 0, 0]; let n = 0; for (const l of (D.lines[c] || [])) for (const p of l) { const q = vec(p[0], p[1]); m[0] += q[0]; m[1] += q[1]; m[2] += q[2]; n++; }
  const L = Math.hypot(...m), v = n && L ? m.map(x => x / L) : vec(ra, de);
  return { kind: 'con', key: 'c' + c, c, name: T.CON[c] || name, latin: name, en: `${name} ${en}`, rank, v };
});
const DSO = [['Andromedastelsel', 'M31', 10.68, 41.27, 3.4, 1.5, .5, 'Een spiraalstelsel op 2,5 miljoen lichtjaar.'], ['Orionnevel', 'M42', 83.82, -5.39, 4, .55, .5, 'Een wolk waarin sterren ontstaan, op 1300 lichtjaar.'],
  ['Kribbe', 'M44', 130.05, 19.62, 3.7, .7, .7, 'Ongeveer duizend sterren op 600 lichtjaar. Prachtig in een verrekijker.'], ['Dubbele sterrenhoop', 'NGC 869 en 884', 34.97, 57.14, 4.3, .5, .3, 'Twee jonge sterrenhopen naast elkaar, op 7500 lichtjaar.'],
  ['Bolhoop in Hercules', 'M13', 250.42, 36.46, 5.8, .25, .25, 'Een bol van honderdduizenden oude sterren.'], ['Omega Centauri', 'NGC 5139', 201.7, -47.48, 3.9, .4, .4, 'De grootste bolhoop van ons sterrenstelsel.'],
  ['Lagunenevel', 'M8', 270.9, -24.38, 6, .7, .4, 'Een wolk in de Boogschutter waarin sterren ontstaan.'], ['Sterrenhoop van Ptolemaeus', 'M7', 268.46, -34.79, 3.3, .6, .6, 'Een open sterrenhoop bij de staart van de Schorpioen, al bekend in de oudheid.'],
  ['Carinanevel', 'NGC 3372', 161.27, -59.87, 3, 1, .8, 'Een enorme wolk waarin sterren ontstaan, rond de onrustige ster Eta Carinae.'], ['Grote Magelhaense Wolk', 'LMC', 80.9, -69.75, .9, 5, 4.4, 'Een begeleider van ons sterrenstelsel, op 160.000 lichtjaar.'],
  ['Kleine Magelhaense Wolk', 'SMC', 13.2, -72.8, 2.7, 2.8, 1.8, 'Een begeleider van ons sterrenstelsel, op 200.000 lichtjaar.'], ['Pleiaden', 'M45', 56.75, 24.12, 1.6, 1, 1, 'Het Zevengesternte: een sterrenhoop van zo’n 100 miljoen jaar oud, op 440 lichtjaar.'],
].map(([name, cat, ra, de, mag, w, , note]) => ({ kind: 'dso', key: 'd' + cat, name, cat, mag, w, note, v: vec(ra, de) }));
const PCOL = { Mercury: '#e0d2c0', Venus: '#fff6dc', Mars: '#ff9b6a', Jupiter: '#ffeccb', Saturn: '#f5dfae', Uranus: '#b6ecea', Moon: '#f4f1e4', Sun: '#fff3cf' };
const PSIZE = { Mercury: 'De kleinste planeet, het dichtst bij de zon.', Venus: 'Bijna even groot als de aarde, maar heet genoeg om lood te smelten.', Mars: 'Half zo breed als de aarde, koud en stoffig.', Jupiter: 'Elf keer zo breed als de aarde.', Saturn: 'De ringen bestaan vooral uit waterijs.', Uranus: 'Net op de grens van wat je met het blote oog kunt zien. Een verrekijker helpt.', Moon: 'Gemiddeld zo’n 384.000 km bij ons vandaan.', Sun: 'Kijk er nooit naar zonder een goed zonnefilter.' };

// ---- skyline: tree line and far hills as height tables around the horizon ----
const HN = 4096, NEAR = new Float32Array(HN), FAR = new Float32Array(HN);
{
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wave = (list) => i => list.reduce((s, [f, a, p]) => s + a * Math.sin(i / HN * TAU * f + p), 0);
  const base = wave([[3, .35, 1], [7, .25, 2.2], [13, .16, .4]]), hill = wave([[2, .7, 4], [5, .5, 1.4], [9, .25, 3]]);
  for (let i = 0; i < HN; i++) { NEAR[i] = 1.1 + base(i) * .6; FAR[i] = 2.1 + hill(i) * .7; }
  for (let k = 0; k < 420; k++) {
    const c = Math.floor(rnd() * HN), grove = Math.sin(c / HN * TAU * 5 + 1) + Math.sin(c / HN * TAU * 11), h = (.55 + rnd() * rnd() * 1.5) * (grove > .1 ? 1 : .4), fir = rnd() < .3, w = Math.round((fir ? 3 : 5) + h * (fir ? 4 : 7) * (.8 + rnd() * .7)), b = base(c) * .6 + 1.1, p1 = rnd() * 9, p2 = rnd() * 9;
    for (let j = -w; j <= w; j++) { const i = (c + j + HN) % HN, u = Math.abs(j) / w, y = fir ? Math.pow(1 - u, .85) * (.9 + .1 * Math.sin(j * 2.1)) : Math.pow(1 - Math.pow(u, 2.2), .8) * (.86 + .08 * Math.sin(j * .55 + p1) + .06 * Math.sin(j * 1.3 + p2)); NEAR[i] = Math.max(NEAR[i], b - .1 + h * y); }
  }
  for (const [az, w, h] of [[152, 9, 1.5], [168, 13, 1.35], [236, 10, 1.6], [318, 11, 1.4], [62, 10, 1.5]]) { // small houses
    const c = Math.round(az / 360 * HN), b = 1.15; for (let j = -w; j <= w; j++) NEAR[c + j] = b + h * (.62 + .38 * (1 - Math.abs(j) / w));
    for (let j = 3; j < 5; j++) NEAR[c + j] = b + h * 1.05;
  }
}
const LAMPS = [[151.8, 1.6], [152.3, 1.6], [167.7, 1.55], [236.2, 1.7], [317.7, 1.6], [62.2, 1.65]];
const skyline = az => { const i = Math.floor((az + 360) % 360 / 360 * HN) % HN; return Math.max(NEAR[i], FAR[i]); };

// ---- WebGL layer ----
const FRAG = `precision highp float;
uniform vec2 uC;uniform float uS;uniform vec3 F,R,U,uSun,uMoon,g0,g1,g2;uniform float uSunAlt,uMoonLit,uPol,uLand,uH;uniform sampler2D uT;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
void main(){
 vec2 q=(vec2(gl_FragCoord.x,uH-gl_FragCoord.y)-uC)/uS;q.y=-q.y;float r2=dot(q,q);
 vec3 d=normalize((R*4.*q.x+U*4.*q.y+F*(4.-r2))/(4.+r2));
 float alt=asin(clamp(d.z,-1.,1.))*57.29578,az=atan(-d.y,d.x)/6.2831853;az=fract(az+1.);
 float up=max(alt,0.),e=exp(-up/11.),e2=exp(-up/32.);
 vec2 hd=normalize(d.xy+1e-5),hs=normalize(uSun.xy+1e-5);float side=.5+.5*dot(hd,hs);
 float day=smoothstep(-7.,4.,uSunAlt),tw=smoothstep(-18.,-5.,uSunAlt)*(1.-smoothstep(2.,14.,uSunAlt));
 vec3 night=mix(vec3(.012,.052,.075),vec3(.045,.145,.17),e2)+vec3(.035,.075,.075)*e;
 vec3 dayc=mix(vec3(.16,.43,.62),vec3(.62,.80,.84),e2);
 vec3 c=mix(night,dayc,day);
 c+=tw*(vec3(.95,.42,.27)*e*pow(side,2.5)*.85+vec3(.42,.20,.26)*e2*pow(side,1.4)*.42+vec3(.05,.13,.16)*e2);
 c+=uPol*(vec3(.30,.19,.12)*e*.75+vec3(.06,.055,.045)*e2);
 float mk=max(0.,dot(d,uMoon)),ml=uMoonLit*(1.-day);
 c+=ml*vec3(.75,.9,.88)*(pow(mk,900.)*.35+pow(mk,60.)*.10+pow(mk,6.)*.045+.012);
 if(day>0.)c+=day*vec3(1.,.93,.75)*(pow(max(0.,dot(d,uSun)),900.)*.8+pow(max(0.,dot(d,uSun)),24.)*.25);
 float mw=(1.-smoothstep(-16.,-7.,uSunAlt))*(1.-.62*ml)*(1.-.85*uPol)*(1.-e*.9);
 if(mw>.01&&alt>-1.){
  vec3 g=vec3(dot(g0,d),dot(g1,d),dot(g2,d));float b=asin(clamp(g.z,-1.,1.))*57.3,cl=g.x;
  float wob=(fbm(g*3.)-.5)*9.;float w=7.5+5.*smoothstep(.2,1.,cl);float band=exp(-pow((b+wob*.6)/w,2.));
  float bulge=exp(-(pow((1.-cl)*9.,2.)+pow(b/11.,2.)));float cl2=fbm(g*9.+3.);
  float dust=smoothstep(.42,.66,fbm(g*5.5+vec3(1.7,9.2,3.1)))*exp(-pow((b-1.+wob*.5)/4.6,2.))*smoothstep(-.7,.5,cl+.35*g.y);
  float v=band*(.30+.62*smoothstep(-.6,1.,cl)+.16*g.y)*(.35+1.25*cl2)+bulge*.55*cl2*1.6;v*=1.-.82*dust;
  c+=mw*v*mix(vec3(.30,.42,.44),vec3(.60,.47,.37),bulge*.8+.12)*.62;
 }
 float hz=0.;vec2 t=texture2D(uT,vec2(az,.5)).ra*8.;
 float px=57.3/uS*(1.+r2*.25);
 vec3 far=mix(vec3(.016,.062,.075),vec3(.30,.44,.42),day)+tw*side*vec3(.10,.045,.04)+ml*.01;
 vec3 near=mix(vec3(.006,.024,.030),vec3(.11,.20,.15),day);near*=1.+.5*smoothstep(0.,-25.,alt)*(1.-day);
 if(uLand>.5){c=mix(c,far,1.-smoothstep(t.y-px,t.y+px,alt));c=mix(c,near,1.-smoothstep(t.x-px,t.x+px,alt));}
 else if(alt<0.)c=mix(c*.45,c,smoothstep(-1.5,0.,alt));
 c+=(h3(vec3(gl_FragCoord.xy,1.))-.5)/160.;
 gl_FragColor=vec4(c,1.);}`;

class Sky {
  constructor(back, front) {
    this.back = back; this.front = front; this.ctx = front.getContext('2d');
    this.view = { az: 135, alt: 28, fov: 95 }; this.cx = .5; this.cy = .5;
    this.opt = { lines: true, names: true, grid: false, land: true, limit: 5.6 };
    this.focus = new Set(); this.target = null; this.radiant = null; this.hits = []; this.sprites = {};
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.initGL();
  }
  initGL() {
    const gl = this.gl = this.back.getContext('webgl', { antialias: false, alpha: false }); if (!gl) return;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { this.gl = null; return; }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
    const px = new Uint8Array(HN * 2); for (let i = 0; i < HN; i++) { px[i * 2] = NEAR[i] / 8 * 255; px[i * 2 + 1] = FAR[i] / 8 * 255; }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, HN, 1, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.u = {}; for (const n of ['uC', 'uS', 'F', 'R', 'U', 'uSun', 'uMoon', 'g0', 'g1', 'g2', 'uSunAlt', 'uMoonLit', 'uPol', 'uLand', 'uH']) this.u[n] = gl.getUniformLocation(p, n);
    this.back.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    this.back.addEventListener('webglcontextrestored', () => { this.lost = false; this.initGL(); this.dirty = true; });
  }
  resize() {
    const W = this.W = this.front.clientWidth, H = this.H = this.front.clientHeight, d = this.dpr = Math.min(devicePixelRatio || 1, 2), b = this.bd = this.pointing ? .7 : Math.min(d, 1.25);
    this.front.width = W * d; this.front.height = H * d; this.back.width = W * b; this.back.height = H * b; this.dirty = true;
  }
  setPlace(obs) { this.obs = obs; this.time = null; }
  setTime(date) {
    if (this.time && +this.time === +date) return;
    this.time = date; const t = A.MakeTime(date), m = this.m = T.matrix(date, this.obs);
    for (let i = 0; i < COUNT; i++) { const a = SV[i * 3], b = SV[i * 3 + 1], c = SV[i * 3 + 2]; HV[i * 3] = m[0][0] * a + m[1][0] * b + m[2][0] * c; HV[i * 3 + 1] = m[0][1] * a + m[1][1] * b + m[2][1] * c; HV[i * 3 + 2] = m[0][2] * a + m[1][2] * b + m[2][2] * c; }
    if (!this.bodies || Math.abs(+date - this.bodyT) > 2 * 36e5) { this.bodyT = +date; this.info = {}; for (const n of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Moon']) this.info[n] = A.Illumination(n, t); }
    this.bodies = ['Sun', ...T.PLANETS, 'Uranus', 'Moon'].map(name => { const v = T.bodyVec(name, date, this.obs); return { kind: 'body', key: 'b' + name, name, label: T.NL[name], en: name, v, h: rot(m, v), mag: name === 'Sun' ? -26.7 : this.info[name].mag }; });
    this.sun = this.bodies[0]; this.moon = this.bodies[7]; this.sunAlt = altaz(this.sun.h).alt; this.moonAlt = altaz(this.moon.h).alt;
    const G = A.Rotation_EQJ_GAL().rot, ax = [0, 1, 2].map(k => rot(m, [G[0][k], G[1][k], G[2][k]])); this.gal = ax;
    this.dirty = true;
  }
  // While pointing the phone you look straight through the daylight.
  get air() { return this.pointing ? Math.min(this.sunAlt, -16) : this.sunAlt; }
  body(n) { return this.bodies.find(b => b.name === n); }

  // ---- projection (stereographic, like a real dome) ----
  basis() {
    const { az, alt, fov } = this.view, a = az * RAD, h = alt * RAD;
    this.F = [Math.cos(h) * Math.cos(a), -Math.cos(h) * Math.sin(a), Math.sin(h)]; this.R = [-Math.sin(a), -Math.cos(a), 0];
    const r = this.R, f = this.F; this.U = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    if (this.att) { ({ F: this.F, R: this.R, U: this.U } = this.att); } // the phone decides, tilt included
    this.S = (this.W + this.H) / 4 / (2 * Math.tan(fov / 4 * RAD)); this.X = this.cx * this.W; this.Y = this.cy * this.H;
  }
  proj(p) { const k = 1 + dot(p, this.F); if (k < .12) return null; const s = 2 * this.S / k; return [this.X + dot(p, this.R) * s, this.Y - dot(p, this.U) * s]; }
  unproj(x, y) { const a = (x - this.X) / this.S, b = -(y - this.Y) / this.S, r = a * a + b * b, k = 1 / (4 + r); return [0, 1, 2].map(i => (this.R[i] * 4 * a + this.U[i] * 4 * b + this.F[i] * (4 - r)) * k); }
  hidden(p) { if (p[2] > .16) return false; const q = altaz(p); return q.alt < (this.opt.land ? skyline(q.az) : 0); }
  on(q, m = 0) { return q && q[0] > -m && q[0] < this.W + m && q[1] > -m && q[1] < this.H + m; }

  // ---- drawing ----
  glow(color, hard) {
    const k = color + hard; if (this.sprites[k]) return this.sprites[k];
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (hard) { g.addColorStop(0, '#fff'); g.addColorStop(.16, '#fff'); g.addColorStop(.26, color); g.addColorStop(.4, color + '55'); g.addColorStop(.65, color + '16'); g.addColorStop(1, color + '00'); }
    else { g.addColorStop(0, color + 'cc'); g.addColorStop(.3, color + '66'); g.addColorStop(1, color + '00'); }
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return this.sprites[k] = c;
  }
  drawBack() {
    const gl = this.gl, u = this.u, b = this.bd; if (this.lost) return;
    const pol = this.opt.limit < 4.5 ? 1 : this.opt.limit < 6 ? .3 : 0, moonLit = this.moonAlt > 0 ? this.info.Moon.phase_fraction * Math.min(1, this.moonAlt / 12) : 0;
    if (!gl) return;
    gl.viewport(0, 0, this.back.width, this.back.height); gl.uniform2f(u.uC, this.X * b, this.Y * b); gl.uniform1f(u.uS, this.S * b); gl.uniform1f(u.uH, this.back.height);
    gl.uniform3fv(u.F, this.F); gl.uniform3fv(u.R, this.R); gl.uniform3fv(u.U, this.U); gl.uniform3fv(u.uSun, this.sun.h); gl.uniform3fv(u.uMoon, this.moon.h); this.gal.forEach((g, i) => gl.uniform3fv(u['g' + i], g));
    gl.uniform1f(u.uSunAlt, this.air); gl.uniform1f(u.uMoonLit, moonLit); gl.uniform1f(u.uPol, pol); gl.uniform1f(u.uLand, this.opt.land ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  flatBack(c) { // no WebGL: plain gradient and skyline
    const g = c.createLinearGradient(0, 0, 0, this.H), day = this.air > -3; g.addColorStop(0, day ? '#2f7196' : '#041820'); g.addColorStop(1, day ? '#a5cdd2' : '#1b444c'); c.fillStyle = g; c.fillRect(0, 0, this.W, this.H);
    c.fillStyle = '#03090c'; const a0 = this.view.az; c.beginPath(); let first = true;
    for (let d = -100; d <= 100; d += .4) { const az = a0 + d, h = (this.opt.land ? skyline(az) : 0) * RAD, p = this.proj([Math.cos(h) * Math.cos(az * RAD), -Math.cos(h) * Math.sin(az * RAD), Math.sin(h)]); if (!p) continue; first ? c.moveTo(p[0], this.H * 3) : 0; first = false; c.lineTo(p[0], p[1]); }
    c.lineTo(this.W * 3, this.H * 3); c.lineTo(-this.W * 2, this.H * 3); c.fill();
  }
  seg(c, a, b) { // one line, cut where it goes behind the land
    const ha = this.hidden(a), hb = this.hidden(b); if (ha && hb) return;
    if (ha !== hb) { let lo = ha ? b : a, hi = ha ? a : b; const keep = lo; for (let i = 0; i < 9; i++) { const m = [0, 1, 2].map(k => lo[k] + hi[k]), L = Math.hypot(...m), n = m.map(x => x / L); this.hidden(n) ? hi = n : lo = n; } a = keep; b = lo; }
    const p = this.proj(a), q = this.proj(b); if (!p || !q || !(this.on(p, 400) || this.on(q, 400)) || Math.hypot(p[0] - q[0], p[1] - q[1]) > 3000) return;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), g = Math.min(5, l / 5) / (l || 1); // small gap at the stars, as in an atlas
    c.moveTo(p[0] + (q[0] - p[0]) * g, p[1] + (q[1] - p[1]) * g); c.lineTo(q[0] - (q[0] - p[0]) * g, q[1] - (q[1] - p[1]) * g);
  }
  draw(now) {
    this.basis(); const c = this.ctx, o = this.opt, m = this.m; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.W, this.H);
    if (this.dirty) { this.drawBack(); this.dirty = false; } if (!this.gl) this.flatBack(c);
    const zoom = Math.min(2.2, Math.pow(80 / this.view.fov, .4)), H = this.hits = [], boxes = [];
    // How faint you can see: set by town lights, twilight, moonlight.
    const moonDim = this.moonAlt > 0 ? this.info.Moon.phase_fraction * .55 : 0, tw = Math.max(0, Math.min(1, (this.air + 13) / 13));
    const lim = this.lim = o.limit - moonDim - tw * 8 + Math.max(0, Math.log2(70 / this.view.fov)) * .6, fade = Math.max(0, Math.min(1, lim / 2.5));
    const label = (t, x, y, font, color, a, align = 'left', force) => {
      c.font = font; const w = c.measureText(t).width, l = align === 'center' ? x - w / 2 : x, b = [l - 3, y - 9, l + w + 3, y + 9];
      if (!force && boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return false;
      boxes.push(b); c.globalAlpha = a; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y); c.globalAlpha = 1; return true;
    };
    const body = '"Hanken Grotesk",system-ui,sans-serif', deco = '"Josefin Sans","Hanken Grotesk",sans-serif';

    if (o.grid) {
      c.strokeStyle = LINE; c.globalAlpha = .22; c.lineWidth = 1; c.beginPath(); const P = (az, al) => [Math.cos(al * RAD) * Math.cos(az * RAD), -Math.cos(al * RAD) * Math.sin(az * RAD), Math.sin(al * RAD)];
      for (let al = 0; al < 90; al += 15) for (let az = 0; az < 360; az += 4) this.seg(c, P(az, al), P(az + 4, al)); for (let az = 0; az < 360; az += 30) for (let al = 0; al < 85; al += 5) this.seg(c, P(az, al), P(az, al + 5)); c.stroke();
      for (let al = 15; al < 90; al += 15) { const p = this.proj(P(this.view.az, al)); if (this.on(p)) label(al + '°', p[0] + 5, p[1] - 8, '500 13px ' + body, LINE, .8); }
    }
    if (o.lines && fade > .15) for (const pass of [0, 1]) {
      c.beginPath(); for (const L of LINES) { if (this.focus.has(L.c) !== !!pass) continue; for (const l of L.ls) { let a = rot(m, l[0]); for (let i = 1; i < l.length; i++) { const b = rot(m, l[i]); this.seg(c, a, b); a = b; } } }
      c.strokeStyle = pass ? ACC : LINE; c.globalAlpha = (pass ? .85 : this.focus.size ? .2 : .36) * fade; c.lineWidth = pass ? 1.6 : 1; c.stroke();
    }
    c.globalCompositeOperation = 'lighter';
    for (const d of DSO) { d.h = rot(m, d.v); if (d.cat === 'M45' || this.hidden(d.h)) continue; const p = this.proj(d.h); if (!this.on(p, 50)) continue;
      const s = this.S * RAD, w = Math.max(7, d.w * s * 1.6), h = Math.max(6, (DSH[d.cat] || d.w) * s * 1.6); c.globalAlpha = Math.max(0, Math.min(.5, (lim - d.mag + 1.2) * .16)); c.save(); c.translate(p[0], p[1]); c.rotate(-.6); c.drawImage(this.glow(d.cat === 'M42' ? '#ffb9c4' : '#cfe6e6', 0), -w, -h, w * 2, h * 2); c.restore(); }
    // stars
    const F = this.F, R = this.R, U = this.U, S2 = this.S * 2, W = this.W, HH = this.H, tw0 = now / 1000, cosv = this.view.fov > 140 ? -.8 : -.35;
    for (let i = 0; i < COUNT; i++) {
      const g = MAG[i]; if (g > lim) break;
      const x = HV[i * 3], y = HV[i * 3 + 1], z = HV[i * 3 + 2]; if (z < 0) continue;
      const f = x * F[0] + y * F[1] + z * F[2]; if (f < cosv) continue;
      const k = S2 / (1 + f), sx = this.X + (x * R[0] + y * R[1] + z * R[2]) * k, sy = this.Y - (x * U[0] + y * U[1] + z * U[2]) * k;
      if (sx < -20 || sx > W + 20 || sy < -20 || sy > HH + 20 || (z < .16 && this.hidden([x, y, z]))) continue;
      const ext = z < .35 ? (.35 - z) * 2.2 : 0, em = g + ext; if (em > lim) continue; // dimmer near the horizon
      const tk = this.still ? 1 : 1 - (.10 + ext * .35) * (.5 + .5 * Math.sin(tw0 * (3 + i % 7) + i * 1.7)) * (g < 3.5 ? 1 : .4);
      const a = Math.min(1, .42 + (lim - em) * .26) * tk;
      if (em > 3.6) { const r = Math.max(.8, (1.75 - (em - 3.6) * .3)) * zoom * .9; c.globalAlpha = a * .95; c.fillStyle = TINTS[COL[i]]; c.fillRect(sx - r / 2, sy - r / 2, r, r); }
      else { const r = (3.2 + Math.pow(3.9 - em, 1.18) * 2.8) * zoom; c.globalAlpha = a; c.drawImage(this.glow(TINTS[COL[i]], 1), sx - r, sy - r, r * 2, r * 2); }
    }
    // planets
    for (const b of this.bodies) { if (b.name === 'Moon' || b.name === 'Sun' || this.hidden(b.h) || b.mag > lim) continue; const p = this.proj(b.h); if (!this.on(p, 20)) continue;
      const r = (8.5 + Math.max(0, 1.5 - b.mag) * 3) * zoom; c.globalAlpha = Math.min(1, .4 + (lim - b.mag) * .2); c.drawImage(this.glow(PCOL[b.name], 1), p[0] - r, p[1] - r, r * 2, r * 2); b.p = p; H.push({ o: b, p, r: 24 }); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    if (this.sunAlt > -1.5) { const p = this.proj(this.sun.h); if (this.on(p, 100)) { const r = Math.max(15, this.S * RAD * .27); if (!this.hidden(this.sun.h)) { c.globalAlpha = .7; c.drawImage(this.glow('#ffe2a0', 0), p[0] - r * 4, p[1] - r * 4, r * 8, r * 8); c.globalAlpha = 1; c.fillStyle = '#fffbea'; c.beginPath(); c.arc(p[0], p[1], r, 0, TAU); c.fill(); H.push({ o: this.sun, p, r: 28 }); } } }
    if (!this.hidden(this.moon.h)) { const p = this.proj(this.moon.h); if (this.on(p, 80)) { const r = this.moonR = Math.max(13, this.S * RAD * .27); drawMoon(c, p[0], p[1], r, this.info.Moon.phase_fraction, this.angle(this.moon.h, this.sun.h), this.angle(this.moon.h, rot(m, [0, 0, 1])), this.air > -6 ? 0 : 1); H.push({ o: this.moon, p, r: r + 14 }); boxes.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]); } }

    // Things you can tap even without a printed name.
    for (const s of NAMED) { if (s.mag > lim) { s.p = null; continue; } const j = s.i * 3, h = [HV[j], HV[j + 1], HV[j + 2]]; if (h[2] < 0 || this.hidden(h)) { s.p = null; continue; } s.p = this.proj(h); if (this.on(s.p)) H.push({ o: s, p: s.p, r: 18 }); else s.p = null; }
    for (const d of DSO) { if (this.hidden(d.h) || d.mag > lim + .6) { d.p = null; continue; } d.p = this.proj(d.h); if (this.on(d.p)) H.push({ o: d, p: d.p, r: 18 }); else d.p = null; }

    this.drawTarget(c, now, label, deco);
    if (o.names) {
      if (!this.hidden(this.moon.h)) { const p = this.proj(this.moon.h); if (this.on(p)) label('Maan', p[0], p[1] + this.moonR + 13, '600 15px ' + body, INK, 1, 'center'); }
      for (const b of this.bodies) if (b.p && b.mag <= lim && !this.hidden(b.h) && b.name !== 'Moon' && b.name !== 'Sun') { const p = this.proj(b.h); if (this.on(p)) label(b.label, p[0] + (this.target && (this.target.body || this.target.name) === b.name ? 28 : 13), p[1] - 1, '600 15px ' + body, PCOL[b.name], 1); }
      for (const d of DSO) if (d.p && (this.view.fov < 52 || d.w > 2)) label(d.name, d.p[0] + 11, d.p[1] + 13, '500 13px ' + body, '#b8d8e6', .85);
      for (const s of NAMED) if (s.p && s.mag < 2.8) boxes.push([s.p[0] - 7, s.p[1] - 7, s.p[0] + 7, s.p[1] + 7]); // keep names off bright stars
      if (fade > .3 && o.lines) for (const q of CONS) { const f = this.focus.has(q.c); q.p = null; if (!f && (this.view.fov > 125 && q.rank > 1 || q.rank > 2 && this.view.fov > 60)) continue; const h = rot(m, q.v); if (this.hidden(h)) continue; const p = this.proj(h); if (!this.on(p, -20)) continue; for (const dy of [0, 22, -22, 40, -40]) if (label(q.name, p[0], p[1] + dy, `400 ${f ? 19 : 16}px ${deco}`, f ? ACC : '#a9d3cd', f ? 1 : this.focus.size ? .5 : .75, 'center')) { q.p = [p[0], p[1] + dy]; H.push({ o: q, p: q.p, r: 14, weak: 1 }); break; } }
      const ml = this.view.fov > 110 ? 1 : this.view.fov > 70 ? 1.75 : this.view.fov > 35 ? 2.6 : 5;
      for (const s of NAMED) if (s.p && s.proper && s.mag < ml) label(s.name, s.p[0] + 11 + Math.max(0, 2 - s.mag), s.p[1] + 1, '500 13px ' + body, INK, .82);
    }
    if (o.land && this.air < -4) for (const [az, al] of LAMPS) { const p = this.proj([Math.cos(al * RAD) * Math.cos(az * RAD), -Math.cos(al * RAD) * Math.sin(az * RAD), Math.sin(al * RAD)]); if (!this.on(p)) continue; const s = this.S * RAD; c.globalAlpha = .9; c.fillStyle = '#ffd79a'; c.fillRect(p[0], p[1], Math.max(1.5, s * .13), Math.max(2, s * .18)); c.globalAlpha = .3; c.drawImage(this.glow('#ffb36b', 0), p[0] - s * .9, p[1] - s * .9, s * 1.8, s * 1.8); c.globalAlpha = 1; }
    ['Noord', 'NO', 'Oost', 'ZO', 'Zuid', 'ZW', 'West', 'NW'].forEach((t, i) => { const az = i * 45 * RAD, al = -2.6 * RAD, p = this.proj([Math.cos(al) * Math.cos(az), -Math.cos(al) * Math.sin(az), Math.sin(al)]); if (this.on(p, -8)) label(t, p[0], p[1], `600 ${i % 2 ? 15 : 21}px ${deco}`, i % 2 ? '#9cc4bf' : INK, 1, 'center', true); });
  }
  angle(a, b) { const k = dot(a, b), d = b.map((x, i) => x - k * a[i]), L = Math.hypot(...d) || 1, q = a.map((x, i) => x + d[i] / L * .01), p = this.proj(a), r = this.proj(q); return p && r ? Math.atan2(r[1] - p[1], r[0] - p[0]) : 0; }
  drawTarget(c, now, label, deco) {
    if (this.radiant) { const h = rot(this.m, this.radiant), p = this.proj(h); if (p) this.meteors(c, p, now); }
    const t = this.target; if (!t) return; const h = t.kind === 'body' ? this.body(t.name).h : rot(this.m, typeof t.v === 'function' ? t.v(this.time) : t.v), p = this.proj(h); if (this.pointing) this.guide(c, h, p); if (!this.on(p, 40) || (this.hidden(h) && !this.pointing)) return;
    const big = t.body === 'Moon' || t.name === 'Moon', r = (big ? this.moonR || 13 : 9) + 11 + (this.still ? 0 : Math.sin(now / 520) * 2); c.strokeStyle = ACC; c.lineWidth = 1.8;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(p[0], p[1], r, i * TAU / 4 + .38, (i + 1) * TAU / 4 - .38); c.stroke(); }
    if (t.shower) label('Radiant', p[0], p[1] + r + 12, '500 14px "Hanken Grotesk",sans-serif', ACC, 1, 'center', true);
  }
  guide(c, h, p) { // cross-hair, and an arrow towards the target while it is off to one side
    const x = this.X, y = this.Y, off = Math.acos(Math.max(-1, Math.min(1, dot(h, this.F)))) / RAD; c.strokeStyle = INK; c.globalAlpha = .7; c.lineWidth = 1.5; c.beginPath();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 7, y + b * 7); c.lineTo(x + a * 17, y + b * 17); } c.stroke(); c.globalAlpha = 1; if (off < 7 || (p && Math.hypot(p[0] - x, p[1] - y) < 80)) return;
    c.save(); c.translate(x, y); c.rotate(Math.atan2(-dot(h, this.U), dot(h, this.R))); c.fillStyle = ACC; c.beginPath(); c.moveTo(74, 0); c.lineTo(48, -15); c.lineTo(54, 0); c.lineTo(48, 15); c.closePath(); c.fill(); c.restore();
  }
  meteors(c, p, now) {
    if (this.still) return; const slot = Math.floor(now / 850); c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const n = slot - k, r = x => { const s = Math.sin(n * 127.1 + x * 311.7) * 43758.5; return s - Math.floor(s); }, u = (now - n * 850) / 750 - r(4) * .5; if (u < 0 || u > 1) continue;
      const a = r(1) * TAU, d0 = 60 + r(2) * Math.min(this.W, this.H) * .4, len = 60 + r(3) * 130, h = d0 + len * u * 1.5, q = [p[0] + Math.cos(a) * h, p[1] + Math.sin(a) * h], o = Math.max(d0, h - len * .6), s = [p[0] + Math.cos(a) * o, p[1] + Math.sin(a) * o];
      if (this.hidden(this.unproj(...q))) continue; const g = c.createLinearGradient(...s, ...q); g.addColorStop(0, '#ffffff00'); g.addColorStop(1, '#f3fff9'); c.strokeStyle = g; c.globalAlpha = Math.sin(u * Math.PI); c.lineWidth = 1.2 + r(5) * 1.4; c.beginPath(); c.moveTo(...s); c.lineTo(...q); c.stroke(); c.globalAlpha = 1; }
  }
  pick(x, y) { let best = null, bd = 1e9; for (const h of this.hits) { const d = Math.hypot(h.p[0] - x, h.p[1] - y); if (d > h.r + 6) continue; const s = d + (h.weak ? 14 : 0) + (h.o.mag || 0) * 2.2; if (s < bd) { bd = s; best = h.o; } } return best; }
}
const DSH = { M31: .5, M42: .5, M8: .4, LMC: 4.4, SMC: 1.8, 'NGC 869 en 884': .3 };

// ---- Moon and eyepiece pictures ----
const MARIA = [[-.3, .42, .3, .27], [.24, .42, .18, .16], [.4, .13, .22, .17], [.73, .27, .09, .11], [.63, -.1, .12, .18], [.46, -.27, .1, .1], [-.2, -.33, .22, .16], [-.52, -.4, .12, .12], [-.62, .08, .24, .36], [-.05, .77, .34, .05], [.05, .1, .12, .08]];
function drawMoon(c, x, y, r, lit, sunA, northA, glow) {
  c.save(); c.translate(x, y);
  if (glow) { const g = c.createRadialGradient(0, 0, r * .9, 0, 0, r * 3); g.addColorStop(0, `rgba(230,242,232,${.32 * lit})`); g.addColorStop(1, 'rgba(230,242,232,0)'); c.fillStyle = g; c.fillRect(-r * 3, -r * 3, r * 6, r * 6); }
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = glow ? '#1c3238' : 'rgba(120,150,160,.12)'; c.fill();
  c.save(); c.rotate(sunA); c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, r * Math.abs(2 * lit - 1), r, 0, Math.PI / 2, Math.PI * 1.5, lit < .5); c.closePath(); c.restore(); c.clip();
  c.rotate(northA + Math.PI / 2); const g = c.createRadialGradient(-r * .1, -r * .1, r * .1, 0, 0, r); g.addColorStop(0, '#fbf8ec'); g.addColorStop(.75, '#ece8da'); g.addColorStop(1, '#cfcdc2'); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2);
  c.fillStyle = '#8f9c9a'; c.globalAlpha = .5; for (const [a, b, w, h] of MARIA) { c.beginPath(); c.ellipse(a * r, -b * r, w * r, h * r, a * .4, 0, TAU); c.fill(); }
  if (r > 30) { c.globalAlpha = .75; c.strokeStyle = '#fffdf4'; c.lineWidth = r * .012; for (let i = 0; i < 9; i++) { const a = i * .7 + .2, l = r * (.18 + (i * 37 % 10) / 28); c.beginPath(); c.moveTo(-.12 * r, .68 * r); c.lineTo(-.12 * r + Math.cos(a) * l, .68 * r + Math.sin(a) * l); c.stroke(); } c.fillStyle = '#fffdf4'; for (const [a, b, s] of [[-.12, .68, .05], [-.33, -.17, .035], [-.62, -.13, .025]]) { c.beginPath(); c.arc(a * r, b * r, s * r, 0, TAU); c.fill(); } }
  c.restore();
}
// Position of b relative to a on the sky, in degrees: [towards east, towards north].
const offset = (a, b) => { const e = [-a[1], a[0], 0], L = Math.hypot(...e), E = e.map(x => x / L), N = [a[1] * E[2] - a[2] * E[1], a[2] * E[0] - a[0] * E[2], a[0] * E[1] - a[1] * E[0]]; return [dot(b, E) / RAD, dot(b, N) / RAD]; };
// North up and east left, as in binoculars from the northern half of the world; turned over south of the equator.
function eyepiece(cv, stop, date, obs) {
  const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 132; cv.width = cv.height = w * d; const c = cv.getContext('2d'), r = w / 2; c.setTransform(d, 0, 0, d, 0, 0);
  c.beginPath(); c.arc(r, r, r, 0, TAU); c.clip(); const g = c.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, '#07202a'); g.addColorStop(.85, '#031118'); g.addColorStop(1, '#00080c'); c.fillStyle = g; c.fillRect(0, 0, w, w); c.translate(r, r); if (obs.latitude < 0) c.rotate(Math.PI);
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, t = A.MakeTime(date), dotAt = (x, y, q, col = '#fff', a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); c.globalAlpha = 1; };
  const back = n => { for (let i = 0; i < n; i++) dotAt((rnd() - .5) * w, (rnd() - .5) * w, .4 + rnd() * .5, '#cfe', .4 + rnd() * .3); };
  const soft = (x, y, a, b, turn, stops) => { c.save(); c.translate(x, y); c.rotate(turn); c.scale(a, b); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); stops.forEach(([p, k]) => g.addColorStop(p, k)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
  const sunAng = body => { const v = T.bodyVec(body, date, obs), o = offset(v, T.bodyVec('Sun', date, obs)); return Math.atan2(-o[1], -o[0]); };
  const phase = (body, q, a, b) => { const k = A.Illumination(body, t).phase_fraction; c.save(); c.rotate(sunAng(body)); dotAt(0, 0, q, '#0d2a33'); c.beginPath(); c.arc(0, 0, q, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, q * Math.abs(2 * k - 1), q, 0, Math.PI / 2, Math.PI * 1.5, k < .5); const g = c.createLinearGradient(-q, 0, q, 0); g.addColorStop(0, b); g.addColorStop(1, a); c.fillStyle = g; c.fill(); c.restore(); };
  let note = stop.eyeNote;
  switch (stop.eye) {
    case 'moon': drawMoon(c, 0, 0, r * .8, A.Illumination('Moon', t).phase_fraction, sunAng('Moon'), -Math.PI / 2, 1); break;
    case 'venus': phase('Venus', r * .34, '#fffbea', '#d9c9a0'); break;
    case 'mercury': phase('Mercury', r * .2, '#f0e4d4', '#a89a88'); break;
    case 'mars': phase('Mars', r * .32, '#ffb27e', '#c65f3c'); soft(-r * .04, r * .03, r * .17, r * .08, .5, [[0, '#7d392acc'], [1, '#7d392a00']]); dotAt(r * .02, -r * .28, r * .05, '#fff4ea', .9); break;
    case 'jupiter': {
      back(8); const v = A.GeoVector('Jupiter', t, true), L = v.Length(), J = [v.x / L, v.y / L, v.z / L], M = A.JupiterMoons(t.AddDays(-L / 173.14)), k = r * .92 / 27, list = [];
      for (const n of ['io', 'europa', 'ganymede', 'callisto']) { const m = M[n], o = offset(J, [m.x, m.y, m.z]).map(x => x * RAD * A.KM_PER_AU / 71492), depth = dot([m.x, m.y, m.z], J), hid = depth > 0 && Math.hypot(...o) < 1; list.push([o[0], n === 'ganymede' ? 'Ganymedes' : n[0].toUpperCase() + n.slice(1), hid]); if (!hid) dotAt(-o[0] * k, -o[1] * k, n === 'ganymede' ? 1.9 : 1.5, '#fff8e8'); }
      const p = offset(J, vec(268.06, 64.5)), q = 7; c.save(); c.rotate(Math.atan2(-p[1], -p[0]) + Math.PI / 2); c.beginPath(); c.ellipse(0, 0, q, q * .94, 0, 0, TAU); c.clip(); c.fillStyle = '#f2ddba'; c.fillRect(-q, -q, q * 2, q * 2); c.fillStyle = '#b97f57'; c.fillRect(-q, -q * .35, q * 2, q * .22); c.fillRect(-q, q * .16, q * 2, q * .24); c.restore();
      const sg = obs.latitude < 0 ? -1 : 1, row = [...list.filter(x => !x[2]), [0, 'Jupiter']].sort((a, b) => (b[0] - a[0]) * sg).map(x => x[1]); note = 'Van links naar rechts: ' + row.join(', '); break; }
    case 'saturn': {
      back(8); const tilt = A.Illumination('Saturn', t).ring_tilt, v = T.bodyVec('Saturn', date, obs), p = offset(v, vec(40.59, 83.54)), q = r * .27, k = Math.abs(Math.sin(tilt * RAD)); c.rotate(Math.atan2(-p[1], -p[0]) + Math.PI / 2);
      const ring = (a, b) => { for (const [x, y, col] of [[2.27, 2.03, '#c9b489'], [1.95, 1.53, '#efdcae'], [1.5, 1.26, '#8d7f62']]) { c.beginPath(); c.ellipse(0, 0, q * x, Math.max(.8, q * x * k), 0, a, b, false); c.ellipse(0, 0, q * y, q * y * k, 0, b, a, true); c.closePath(); c.fillStyle = col; c.fill(); } };
      const front = tilt > 0 ? 0 : Math.PI; ring(front + Math.PI, front + TAU); const g = c.createLinearGradient(0, -q, 0, q); ['#cdb27c', '#f3dfae', '#e4c88f', '#f6e6bd', '#c7ab76'].forEach((x, i) => g.addColorStop(i / 4, x)); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, q, q * .91, 0, 0, TAU); c.fill(); ring(front, front + Math.PI); break; }
    case 'field': { const [ra, de, size] = stop.at, v0 = vec(ra, de), k = r / size; for (let i = COUNT - 1; i >= 0; i--) { const v = starVec(i); if (dot(v, v0) < .998) continue; const o = offset(v0, v), q = Math.max(.9, 3.6 - (MAG[i] - 2.8) * .8); c.globalAlpha = .9; c.drawImage(window.sky.glow(TINTS[COL[i]], 1), -o[0] * k - q * 3, -o[1] * k - q * 3, q * 6, q * 6); c.globalAlpha = 1; } break; }
    case 'nebula': back(26); soft(0, 0, r * .85, r * .62, -.5, [[0, '#ffd6dccc'], [.25, '#d98aa299'], [.6, '#6f8fa744'], [1, '#6f8fa700']]); soft(-r * .28, r * .2, r * .5, r * .3, .7, [[0, '#a9c9d288'], [1, '#a9c9d200']]); soft(r * .1, -r * .22, r * .3, r * .14, .3, [[0, '#031118cc'], [1, '#03111800']]); for (const [x, y] of [[-3, -2], [3, -3], [1, 3], [-3, 4]]) dotAt(x, y, 1.3); break;
    case 'galaxy': back(30); soft(0, 0, r * .9, r * .27, -.95, [[0, '#fff3dcee'], [.12, '#f3e2c4aa'], [.5, '#a9bfc455'], [1, '#a9bfc400']]); soft(r * .32, r * .12, r * .08, r * .06, 0, [[0, '#e8eee4bb'], [1, '#e8eee400']]); soft(-r * .3, -r * .2, r * .13, r * .07, -.7, [[0, '#e8eee477'], [1, '#e8eee400']]); break;
    case 'globular': back(14); soft(0, 0, r * .5, r * .5, 0, [[0, '#fff1d6cc'], [.3, '#e9dcc466'], [1, '#e9dcc400']]); for (let i = 0; i < 420; i++) { const q = Math.pow(rnd(), 1.9) * r * .75, a = rnd() * TAU; dotAt(Math.cos(a) * q, Math.sin(a) * q, .4 + rnd() * .7, rnd() < .2 ? '#ffd2a0' : '#fff', .75); } break;
    case 'double': back(16); for (const [x, y, q] of [[-7, 4, 26], [8, -5, 21]]) c.drawImage(window.sky.glow('#dfe9ff', 1), x - q, y - q, q * 2, q * 2); break;
  }
  return note;
}
window.SkyView = { Sky, eyepiece, NAMED, CONS, DSO, PCOL, PSIZE, starVec };
})();
