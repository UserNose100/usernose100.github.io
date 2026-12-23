// INTERSTELLAR — the 3D universe behind the page.
// One primary planet, a moon, a ringed planet, a distant gas giant, an asteroid field,
// layered stars and soft nebulae. The camera travels between chapters as the page scrolls.
import * as THREE from 'three';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = window.matchMedia('(max-width: 760px)').matches;
const lowPower = isSmall || (navigator.hardwareConcurrency || 8) <= 4;

/* ---------- small procedural noise (value noise + fbm) ---------- */
function makeNoise(seed) {
  const p = new Uint8Array(512);
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const vals = new Float32Array(256).map(() => rnd());
  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const h = (a, b, c) => vals[p[p[p[a] + b] + c] & 255];
    const u = fade(xf), v = fade(yf), w = fade(zf);
    return lerp(
      lerp(lerp(h(X, Y, Z), h(X + 1, Y, Z), u), lerp(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v),
      lerp(lerp(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), lerp(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v),
      w
    );
  }
  return function fbm(x, y, z, oct = 5) {
    let a = 0.5, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) { sum += a * n3(x * f, y * f, z * f); norm += a; a *= 0.5; f *= 2.03; }
    return sum / norm;
  };
}

// Paint an equirectangular texture by sampling noise on the sphere (no seams at the poles).
function sphereTexture(w, h, seed, paint) {
  const fbm = makeNoise(seed);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const lat = (y / (h - 1)) * Math.PI;
    const sy = Math.cos(lat), sr = Math.sin(lat);
    for (let x = 0; x < w; x++) {
      const lon = (x / w) * Math.PI * 2;
      const nx = sr * Math.cos(lon), nz = sr * Math.sin(lon);
      const col = paint(fbm, nx, sy, nz, y / (h - 1));
      const i = (y * w + x) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

function softSprite(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Cloudy nebula texture: several overlapping soft blobs.
function nebulaTexture(seed, rgb) {
  const fbm = makeNoise(seed);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x / S - 0.5, dy = y / S - 0.5;
    const r = Math.sqrt(dx * dx + dy * dy) * 2;
    const n = fbm(x / 48, y / 48, seed * 0.1, 5);
    const a = clamp01((n - 0.35) * 2.2) * clamp01(1 - r) ** 1.6;
    const i = (y * S + x) * 4;
    img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2];
    img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- atmosphere (fresnel rim) ---------- */
function atmosphere(radius, color, power, intensity) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uIntensity: { value: intensity }, uLightDir: { value: new THREE.Vector3(-1, 0.4, 0.6).normalize() } },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView; varying vec3 vWorldNormal;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uPower; uniform float uIntensity; uniform vec3 uLightDir;
      varying vec3 vNormal; varying vec3 vView; varying vec3 vWorldNormal;
      void main() {
        float rim = pow(1.0 - abs(dot(vNormal, vView)), uPower);
        float lit = smoothstep(-0.35, 0.6, dot(vWorldNormal, uLightDir));
        gl_FragColor = vec4(uColor * rim * uIntensity * (0.25 + 0.75 * lit), rim * (0.25 + 0.75 * lit));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 64), mat);
}


/* ---------- outer glow (back faces, fades outward from the limb) ---------- */
function outerGlow(radius, color, intensity) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: intensity }, uLightDir: { value: new THREE.Vector3(-1, 0.4, 0.6).normalize() } },
    vertexShader: `
      varying vec3 vNormal; varying vec3 vView; varying vec3 vWorldNormal;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uIntensity; uniform vec3 uLightDir;
      varying vec3 vNormal; varying vec3 vView; varying vec3 vWorldNormal;
      void main() {
        float f = pow(clamp(dot(-vNormal, vView), 0.0, 1.0), 5.0);
        float lit = 0.3 + 0.7 * smoothstep(-0.6, 0.6, dot(vWorldNormal, uLightDir));
        gl_FragColor = vec4(uColor * f * uIntensity * lit, f * lit);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 64), mat);
}

/* ---------- twinkling star layer ---------- */
function starLayer(count, spread, depthMin, depthMax, size, palette) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const ph = new Float32Array(count);
  const sz = new Float32Array(count);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // Points on a thick shell around the scene
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
    const r = depthMin + Math.random() * (depthMax - depthMin);
    const s = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(th) * s * r * spread;
    pos[i * 3 + 1] = u * r;
    pos[i * 3 + 2] = Math.sin(th) * s * r;
    c.set(palette[Math.floor(Math.random() * palette.length)]);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    ph[i] = Math.random() * 6.28;
    sz[i] = size * (0.4 + Math.random() * Math.random() * 1.6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  geo.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixel: { value: Math.min(window.devicePixelRatio, 1.5) }, uTwinkle: { value: reduceMotion ? 0 : 1 } },
    vertexShader: `
      attribute float phase; attribute float size; attribute vec3 color;
      uniform float uTime; uniform float uPixel; uniform float uTwinkle;
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uPixel * (300.0 / -mv.z);
        vColor = color;
        vAlpha = 0.65 + 0.35 * sin(uTime * (0.6 + fract(phase) * 1.4) + phase) * uTwinkle;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        float core = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor, core * core * vAlpha);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
}

/* ---------- chapters: where the camera sits for each section ---------- */
// Most chapters frame one object (focus) from a direction (dir) at a distance (dist),
// pushed to the right of the screen by `side` (share of half the screen width) so the
// text column on the left stays clear. `pos`/`look` give an explicit camera instead.
const PLANET = [0, 0, 0];
const RINGED = [14, 5, -30];
const GIANT = [30, -16, -92];
const BELT = [4, -3, -48];
const CHAPTERS = {
  home:         { focus: PLANET, dir: [0.05, 0.03, 1], dist: 11.5, side: 0.45 },
  about:        { focus: PLANET, dir: [0.55, 0.3, 0.8], dist: 8.2, side: 0.62 },
  journey:      { focus: RINGED, dir: [-0.35, -0.35, 1], dist: 30, side: 0.62 },
  education:    { focus: RINGED, dir: [0.5, 0.45, 0.75], dist: 8.5, side: 0.5 },
  experience:   { focus: RINGED, dir: [-0.6, 0.3, 0.8], dist: 27, side: 0.72 },
  leadership:   { focus: BELT, dir: [0.15, 0.3, 1], dist: 24, side: 0.35 },
  projects:     { focus: GIANT, dir: [-0.45, 0.1, 1], dist: 78, side: 0.75 },
  achievements: { focus: GIANT, dir: [0.35, 0.45, 0.8], dist: 60, side: 0.7 },
  skills:       { focus: PLANET, dir: [-0.75, 0.15, -0.65], dist: 10, side: 0.45 },
  vision:       { pos: [-1.2, 3.9, 1.9], look: [-8, 2.0, -11] },
  contact:      { pos: [0, -1.2, 15], look: [0, 4.6, 0] },
  why:          { pos: [-16, 12, 40], look: [-15, -10, -30] },
};

export function initUniverse({ canvas, onReady, onFail }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    onFail && onFail(e);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.25 : 1.75));
  renderer.setClearColor(0x020309, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x020309, 0.0045);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000);

  /* Light: a distant sun from the upper left gives the planets a lit side and a night side */
  const sunDir = new THREE.Vector3(-1, 0.4, 0.6).normalize();
  const sun = new THREE.DirectionalLight(0xfff3e6, 3.1);
  sun.position.copy(sunDir).multiplyScalar(50);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0x2a3570, 0.22));
  const rimLight = new THREE.DirectionalLight(0x5278ff, 0.6);
  rimLight.position.set(6, -2, -8);
  scene.add(rimLight);

  /* Stars: three depth layers for parallax */
  const starPalette = ['#ffffff', '#dfe6ff', '#b9c6ff', '#ffe9c7', '#c9bcff'];
  const starsFar = starLayer(lowPower ? 1800 : 3600, 1.0, 600, 900, 2.2, starPalette);
  const starsMid = starLayer(lowPower ? 600 : 1200, 1.0, 250, 450, 2.6, starPalette);
  const starsNear = starLayer(lowPower ? 120 : 260, 1.0, 90, 160, 2.4, starPalette);
  scene.add(starsFar, starsMid, starsNear);
  const starLayers = [starsFar, starsMid, starsNear];

  /* Nebulae: few, large, low contrast */
  const nebulae = new THREE.Group();
  const nebDefs = [
    { rgb: [82, 120, 255], pos: [-160, 60, -420], s: 520, o: 0.22, seed: 3 },
    { rgb: [120, 103, 255], pos: [220, -40, -500], s: 640, o: 0.2, seed: 7 },
    { rgb: [60, 90, 200], pos: [60, 140, -380], s: 380, o: 0.14, seed: 11 },
    { rgb: [150, 90, 220], pos: [-260, -120, -300], s: 420, o: 0.12, seed: 19 },
  ];
  nebDefs.forEach((n) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebulaTexture(n.seed, n.rgb), transparent: true, opacity: n.o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sp.position.set(...n.pos);
    sp.scale.setScalar(n.s);
    nebulae.add(sp);
  });
  scene.add(nebulae);

  // A distant spiral-ish galaxy smudge
  const galaxy = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softSprite([[0, 'rgba(255,240,220,0.9)'], [0.08, 'rgba(200,190,255,0.45)'], [0.4, 'rgba(120,103,255,0.12)'], [1, 'rgba(0,0,0,0)']]),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  galaxy.position.set(140, 90, -600);
  galaxy.scale.set(120, 46, 1);
  galaxy.material.rotation = 0.5;
  scene.add(galaxy);

  /* Primary planet */
  const texW = lowPower ? 512 : 1024, texH = texW / 2;
  const planetTex = sphereTexture(texW, texH, 42, (fbm, x, y, z, v) => {
    const warp = fbm(x * 1.4 + 3, y * 1.4, z * 1.4, 3) * 1.4;
    const h = fbm(x * 2.2 + warp, y * 2.2 + warp, z * 2.2, 6);
    const detail = fbm(x * 9, y * 9, z * 9, 3);
    const lat = Math.abs(y);
    let col;
    if (h < 0.5) {
      // deep ocean → shallow
      col = mix([6, 14, 40], [22, 52, 120], smooth(0.3, 0.5, h));
    } else {
      // coast → highlands with violet minerals
      const t = smooth(0.5, 0.72, h);
      col = mix([58, 76, 130], [120, 103, 190], t);
      col = mix(col, [190, 196, 230], smooth(0.66, 0.8, h) * 0.6);
      col = mix(col, col.map((c) => c * 0.7), detail);
    }
    // polar ice
    const ice = smooth(0.78, 0.9, lat + (detail - 0.5) * 0.12);
    col = mix(col, [228, 236, 255], ice);
    return col;
  });
  const bumpTex = sphereTexture(lowPower ? 256 : 512, lowPower ? 128 : 256, 42, (fbm, x, y, z) => {
    const warp = fbm(x * 1.4 + 3, y * 1.4, z * 1.4, 3) * 1.4;
    const h = fbm(x * 2.2 + warp, y * 2.2 + warp, z * 2.2, 6);
    const v = Math.max(h, 0.5) * 255;
    return [v, v, v];
  });
  bumpTex.colorSpace = THREE.NoColorSpace;
  const cloudTex = sphereTexture(lowPower ? 512 : 1024, lowPower ? 256 : 512, 9, (fbm, x, y, z) => {
    const n = fbm(x * 3 + 10, y * 6, z * 3, 5);
    const a = smooth(0.52, 0.75, n) * 255;
    return [a, a, a];
  });
  cloudTex.colorSpace = THREE.NoColorSpace;

  const R = 3;
  const planetGroup = new THREE.Group();
  planetGroup.rotation.z = 0.32;
  scene.add(planetGroup);
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(R, lowPower ? 96 : 160, lowPower ? 64 : 120),
    new THREE.MeshStandardMaterial({ map: planetTex, bumpMap: bumpTex, bumpScale: 2.2, roughness: 0.82, metalness: 0.05 })
  );
  planetGroup.add(planet);
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.012, 96, 64),
    new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: cloudTex, transparent: true, opacity: 0.38, depthWrite: false, roughness: 1 })
  );
  planetGroup.add(clouds);
  const atmoInner = atmosphere(R * 1.02, 0x5c86ff, 3.2, 1.0);
  const atmoOuter = outerGlow(R * 1.16, 0x5278ff, 1.0);
  scene.add(atmoInner, atmoOuter);
  atmoInner.position.copy(planetGroup.position);
  atmoOuter.position.copy(planetGroup.position);

  // Soft halo behind the planet
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softSprite([[0, 'rgba(82,120,255,0.35)'], [0.35, 'rgba(82,120,255,0.12)'], [1, 'rgba(0,0,0,0)']]),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(R * 5.2);
  halo.position.set(0, 0, -1);
  scene.add(halo);

  /* Moon */
  const moonTex = sphereTexture(256, 128, 77, (fbm, x, y, z) => {
    const n = fbm(x * 4, y * 4, z * 4, 5);
    const crater = smooth(0.62, 0.66, fbm(x * 9 + 5, y * 9, z * 9, 2));
    const v = 90 + n * 90 - crater * 40;
    return [v, v * 0.98, v * 1.04];
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), new THREE.MeshStandardMaterial({ map: moonTex, roughness: 1 }));
  scene.add(moon);

  /* Ringed planet */
  const ringedTex = sphereTexture(512, 256, 5, (fbm, x, y, z, v) => {
    const band = Math.sin(y * 18 + fbm(x * 2, y * 2, z * 2, 4) * 5) * 0.5 + 0.5;
    return mix([170, 148, 128], [104, 96, 126], band * 0.55);
  });
  const ringed = new THREE.Group();
  ringed.position.set(...RINGED);
  ringed.rotation.set(0.35, 0, 0.42);
  const ringedBody = new THREE.Mesh(new THREE.SphereGeometry(2.2, 64, 48), new THREE.MeshStandardMaterial({ map: ringedTex, roughness: 0.9 }));
  ringed.add(ringedBody);
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 512; ringCanvas.height = 4;
  {
    const g = ringCanvas.getContext('2d');
    for (let x = 0; x < 512; x++) {
      const t = x / 511;
      const a = (Math.sin(t * 60) * 0.25 + 0.6) * smooth(0, 0.08, t) * smooth(1, 0.85, t) * (t > 0.55 && t < 0.6 ? 0.15 : 1);
      g.fillStyle = `rgba(${210 - t * 60},${190 - t * 50},${170},${a.toFixed(3)})`;
      g.fillRect(x, 0, 1, 4);
    }
  }
  const ringTex = new THREE.CanvasTexture(ringCanvas);
  ringTex.colorSpace = THREE.SRGBColorSpace;
  const ringGeo = new THREE.RingGeometry(3, 5.6, 128, 1);
  // Map ring UVs radially so the texture runs from inner to outer edge
  {
    const posA = ringGeo.attributes.position, uv = ringGeo.attributes.uv, v3 = new THREE.Vector3();
    for (let i = 0; i < posA.count; i++) { v3.fromBufferAttribute(posA, i); uv.setXY(i, (v3.length() - 3) / 2.6, 0.5); }
  }
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }));
  ring.rotation.x = Math.PI / 2;
  ringed.add(ring);
  scene.add(ringed);

  /* Distant gas giant */
  const giantTex = sphereTexture(512, 256, 13, (fbm, x, y, z) => {
    const turb = fbm(x * 3, y * 3, z * 3, 5);
    const band = Math.sin(y * 26 + turb * 7) * 0.5 + 0.5;
    const storm = smooth(0.7, 0.78, fbm(x * 6 + 2, y * 12, z * 6, 3));
    let c = mix([38, 36, 74], [104, 98, 156], band);
    c = mix(c, [190, 180, 220], storm * 0.4);
    return c;
  });
  const giant = new THREE.Mesh(new THREE.SphereGeometry(13, 96, 64), new THREE.MeshStandardMaterial({ map: giantTex, roughness: 1 }));
  giant.position.set(...GIANT);
  scene.add(giant);
  const giantAtmo = atmosphere(13.4, 0x7867ff, 3.0, 1.2);
  giantAtmo.position.copy(giant.position);
  scene.add(giantAtmo);

  /* Asteroid field (instanced) */
  const AST = lowPower ? 70 : 160;
  const astGeo = new THREE.IcosahedronGeometry(1, 1);
  {
    const p = astGeo.attributes.position, v3 = new THREE.Vector3(), fbm = makeNoise(99);
    for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i); v3.multiplyScalar(0.75 + fbm(v3.x * 2, v3.y * 2, v3.z * 2, 3) * 0.5); p.setXYZ(i, v3.x, v3.y, v3.z); }
    astGeo.computeVertexNormals();
  }
  const asteroids = new THREE.InstancedMesh(astGeo, new THREE.MeshStandardMaterial({ color: 0x6b6f86, roughness: 1, flatShading: true }), AST);
  const astData = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sV = new THREE.Vector3(), pV = new THREE.Vector3();
  for (let i = 0; i < AST; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 16 + Math.random() * 14;
    astData.push({
      a, r, y: (Math.random() - 0.5) * 4, s: 0.06 + Math.random() ** 3 * 0.5,
      sp: (0.02 + Math.random() * 0.03) * (Math.random() < 0.5 ? 1 : 1), rot: new THREE.Vector3(Math.random(), Math.random(), Math.random()),
    });
  }
  const astCenter = new THREE.Vector3(...BELT);
  scene.add(asteroids);

  /* Sizing */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 58 : 42;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  /* Camera travel between chapters */
  const ids = Object.keys(CHAPTERS);
  const sections = ids.map((id) => document.getElementById(id)).filter(Boolean);
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const tgtPos = new THREE.Vector3(), tgtLook = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  // Resolve a chapter into a camera position and look-at point for the current screen.
  function resolve(ch, outPos, outLook) {
    if (ch.pos) {
      outPos.set(...ch.pos);
      outLook.set(...ch.look);
      return;
    }
    const F = tmpA.set(...ch.focus);
    const d = tmpB.set(...ch.dir).normalize();
    outPos.copy(F).addScaledVector(d, ch.dist);
    fwd.copy(F).sub(outPos).normalize();
    right.crossVectors(fwd, up).normalize();
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * ch.dist * camera.aspect;
    // On narrow screens the text sits on top, so keep the object centred and a bit lower
    const side = camera.aspect < 0.8 ? 0 : ch.side;
    outLook.copy(F).addScaledVector(right, -halfW * side);
    if (camera.aspect < 0.8) outLook.y -= Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * ch.dist * 0.5;
  }

  const pA = new THREE.Vector3(), lA = new THREE.Vector3(), pB = new THREE.Vector3(), lB = new THREE.Vector3();
  function chapterTarget() {
    // Hold each chapter's view while it is on screen; travel to the next one
    // while the next section's top moves from the bottom of the viewport to its top.
    const vh = window.innerHeight, y = window.scrollY;
    let idx = 0;
    for (let i = 0; i < sections.length; i++) if (sections[i].offsetTop - vh <= y) idx = i;
    let a = sections[idx], b = sections[idx + 1] || null;
    let t = 0;
    if (idx > 0 && a.offsetTop > y) {
      b = a; a = sections[idx - 1];
      t = clamp01((y - (b.offsetTop - vh)) / vh);
    }
    t = t * t * (3 - 2 * t);
    resolve(CHAPTERS[a.id], pA, lA);
    if (b && t > 0) {
      resolve(CHAPTERS[b.id], pB, lB);
      pA.lerp(pB, t);
      lA.lerp(lB, t);
    }
    tgtPos.copy(pA);
    tgtLook.copy(lA);
  }

  /* Pointer parallax (pointer devices only) */
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  if (window.matchMedia('(pointer: fine)').matches && !reduceMotion) {
    window.addEventListener('pointermove', (ev) => {
      pointer.x = ev.clientX / window.innerWidth - 0.5;
      pointer.y = ev.clientY / window.innerHeight - 0.5;
    }, { passive: true });
  }

  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) { last = performance.now(); requestAnimationFrame(frame); } });

  let last = performance.now(), time = 0, first = true;
  const lookTmp = new THREE.Vector3();

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += reduceMotion ? 0 : dt;

    chapterTarget();
    const ease = reduceMotion || first ? 1 : 1 - Math.pow(0.0025, dt);
    camPos.lerp(tgtPos, ease);
    camLook.lerp(tgtLook, ease);
    pointer.sx += (pointer.x - pointer.sx) * 0.04;
    pointer.sy += (pointer.y - pointer.sy) * 0.04;
    camera.position.copy(camPos);
    camera.position.x += pointer.sx * 0.6;
    camera.position.y -= pointer.sy * 0.4;
    lookTmp.copy(camLook);
    camera.up.copy(up);
    camera.lookAt(lookTmp);

    // Slow, elegant motion
    planet.rotation.y = time * 0.035;
    clouds.rotation.y = time * 0.05;
    const ma = time * 0.12 + 1.2;
    moon.position.set(Math.cos(ma) * 6.2, Math.sin(ma) * 1.4 + 0.8, Math.sin(ma) * 6.2);
    moon.rotation.y = -ma;
    ringedBody.rotation.y = time * 0.08;
    giant.rotation.y = time * 0.01;
    starLayers.forEach((l) => { l.material.uniforms.uTime.value = time; });
    starsNear.rotation.y = time * 0.004;
    starsMid.rotation.y = time * 0.002;
    nebulae.rotation.z = time * 0.002;

    for (let i = 0; i < AST; i++) {
      const d = astData[i];
      const a = d.a + time * d.sp;
      pV.set(astCenter.x + Math.cos(a) * d.r, astCenter.y + d.y + Math.sin(a * 2) * 0.3, astCenter.z + Math.sin(a) * d.r * 0.6);
      e.set(d.rot.x * time, d.rot.y * time, d.rot.z * time);
      q.setFromEuler(e);
      sV.setScalar(d.s);
      m4.compose(pV, q, sV);
      asteroids.setMatrixAt(i, m4);
    }
    asteroids.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
    if (first) { first = false; onReady && onReady(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { renderer };
}
