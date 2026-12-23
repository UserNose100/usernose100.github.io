// Interactive 3D hero: a dotted globe centred on Bishkek, with achievements
// orbiting it as clickable "satellites". Built with three.js, bundled by esbuild.
import * as THREE from 'three';

const ACCENT = 0x7de3ff; // cyan
const ORANGE = 0xf2c46d; // gold
const DOT = 0x9fa8ff;
const BISHKEK = { lat: 42.87, lon: 74.59 };

// Achievements shown as satellites. `target` is the section they link to.
const NODES = [
  { label: 'Best Student', sub: 'Top of 3,600+ students', target: '#awards', color: ORANGE },
  { label: 'Kalkan', sub: 'Anti-scam tool for Kyrgyzstan', target: '#projects', color: ACCENT },
  { label: 'Resonance', sub: 'Physics & engineering hackathon', target: '#projects', color: ORANGE },
  { label: 'Deputy Minister', sub: 'Education · FLA', target: '#leadership', color: ACCENT },
  { label: 'MIT “Kelechek”', sub: '1st place · History olympiad', target: '#awards', color: ORANGE },
  { label: 'World Talk', sub: 'Co-founder · youth dialogue', target: '#leadership', color: ACCENT },
  { label: '5 volunteer orgs', sub: '$600+ raised for families', target: '#volunteering', color: ORANGE },
];

// Partner points the arcs fly to: places World Talk discussions are about.
const DESTS = [
  { lat: 51.5, lon: -0.12 },   // London
  { lat: 40.7, lon: -74.0 },   // New York
  { lat: 35.7, lon: 139.7 },   // Tokyo
  { lat: 25.2, lon: 55.3 },    // Dubai
  { lat: 52.5, lon: 13.4 },    // Berlin
  { lat: -1.29, lon: 36.8 },   // Nairobi
  { lat: 55.75, lon: 37.6 },   // Moscow
  { lat: 1.35, lon: 103.8 },   // Singapore
];

function latLonToVec(lat, lon, r) {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (lon + 180) * Math.PI / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function makeDotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function initScene(container) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    container.classList.add('is-fallback');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0, 10.5);

  const world = new THREE.Group();
  scene.add(world);
  const globe = new THREE.Group();
  world.add(globe);

  const R = 2;
  const dotTex = makeDotTexture();

  // Inner sphere so back-facing dots are hidden and the globe reads as solid
  globe.add(new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.985, 64, 64),
    new THREE.MeshBasicMaterial({ color: 0x0a0c24 })
  ));

  // Fibonacci-distributed dots across the sphere
  const N = 2600;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const th = Math.PI * (3 - Math.sqrt(5)) * i;
    pos[i * 3] = Math.cos(th) * rad * R;
    pos[i * 3 + 1] = y * R;
    pos[i * 3 + 2] = Math.sin(th) * rad * R;
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  globe.add(new THREE.Points(dotGeo, new THREE.PointsMaterial({
    size: 0.05, map: dotTex, color: DOT, transparent: true, depthWrite: false, opacity: 0.85, blending: THREE.AdditiveBlending,
  })));

  // Latitude/longitude rings
  const ringMat = new THREE.LineBasicMaterial({ color: DOT, transparent: true, opacity: 0.14 });
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 4) pts.push(latLonToVec(lat, lon, R * 1.002));
    globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }

  // Atmosphere glow behind the planet
  const glowC = document.createElement('canvas');
  glowC.width = glowC.height = 256;
  const gg = glowC.getContext('2d');
  const grad = gg.createRadialGradient(128, 128, 60, 128, 128, 128);
  grad.addColorStop(0, 'rgba(139,123,255,0.55)');
  grad.addColorStop(0.45, 'rgba(110,140,255,0.22)');
  grad.addColorStop(1, 'rgba(110,140,255,0)');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(glowC);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const atmo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  atmo.scale.setScalar(R * 3.4);
  world.add(atmo);

  // Asteroid belt: a slowly spinning ring of particles
  const BELT = 900;
  const beltPos = new Float32Array(BELT * 3);
  for (let i = 0; i < BELT; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = R * 1.45 + (Math.random() - 0.5) * 0.5;
    beltPos[i * 3] = Math.cos(a) * r;
    beltPos[i * 3 + 1] = (Math.random() - 0.5) * 0.08;
    beltPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const beltGeo = new THREE.BufferGeometry();
  beltGeo.setAttribute('position', new THREE.BufferAttribute(beltPos, 3));
  const belt = new THREE.Points(beltGeo, new THREE.PointsMaterial({
    size: 0.035, map: dotTex, color: 0xf2c46d, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  belt.rotation.x = -0.45;
  belt.rotation.z = 0.25;
  world.add(belt);

  // Bishkek marker + pulsing ring
  const home = latLonToVec(BISHKEK.lat, BISHKEK.lon, R);
  const homeDot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 24), new THREE.MeshBasicMaterial({ color: ORANGE }));
  homeDot.position.copy(home);
  globe.add(homeDot);
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.1, 48),
    new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, side: THREE.DoubleSide })
  );
  pulse.position.copy(home).multiplyScalar(1.003);
  pulse.lookAt(home.clone().multiplyScalar(2));
  globe.add(pulse);

  // Arcs from Bishkek to the world, with a travelling spark on each
  const arcs = [];
  DESTS.forEach((d, i) => {
    const end = latLonToVec(d.lat, d.lon, R);
    const mid = home.clone().add(end).multiplyScalar(0.5);
    mid.setLength(R + home.distanceTo(end) * 0.45);
    const curve = new THREE.QuadraticBezierCurve3(home.clone(), mid, end);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(80));
    globe.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.45 })));
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 12), new THREE.MeshBasicMaterial({ color: ORANGE }));
    globe.add(spark);
    const endDot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), new THREE.MeshBasicMaterial({ color: ACCENT }));
    endDot.position.copy(end);
    globe.add(endDot);
    arcs.push({ curve, spark, offset: i / DESTS.length });
  });

  // Orbiting achievement satellites
  const orbit = new THREE.Group();
  orbit.rotation.x = 0.35;
  orbit.rotation.z = -0.15;
  world.add(orbit);
  const ORBIT_R = 3.15;
  const orbitLine = new THREE.Mesh(
    new THREE.TorusGeometry(ORBIT_R, 0.006, 8, 200),
    new THREE.MeshBasicMaterial({ color: DOT, transparent: true, opacity: 0.3 })
  );
  orbitLine.rotation.x = Math.PI / 2;
  orbit.add(orbitLine);

  const labelsLayer = document.createElement('div');
  labelsLayer.className = 'scene__labels';
  container.appendChild(labelsLayer);

  const sats = NODES.map((n, i) => {
    const a = (i / NODES.length) * Math.PI * 2;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 32, 32),
      new THREE.MeshBasicMaterial({ color: n.color })
    );
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: n.color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(0.8);
    mesh.add(halo);
    mesh.position.set(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R);
    mesh.userData = { index: i, angle: a };
    orbit.add(mesh);

    const el = document.createElement('a');
    el.className = 'scene__label';
    el.href = n.target;
    el.innerHTML = `<strong>${n.label}</strong><span>${n.sub}</span>`;
    el.addEventListener('mouseenter', () => setHover(i));
    el.addEventListener('mouseleave', () => setHover(-1));
    el.addEventListener('focus', () => setHover(i));
    el.addEventListener('blur', () => setHover(-1));
    labelsLayer.appendChild(el);
    return { mesh, halo, el, data: n };
  });

  // Interaction state
  let hovered = -1;
  function setHover(i) {
    hovered = i;
    sats.forEach((s, j) => s.el.classList.toggle('is-active', j === i));
    container.style.cursor = i >= 0 ? 'pointer' : 'grab';
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(10, 10);
  const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
  let dragging = false, dragMoved = false, lastX = 0, lastY = 0;
  let spinVel = 0, tiltTarget = 0.25;
  let orbitSpeed = reduceMotion ? 0 : 0.12;

  function updatePointer(e) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    parallax.tx = pointer.x * 0.25;
    parallax.ty = pointer.y * 0.15;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    dragging = true; dragMoved = false;
    lastX = e.clientX; lastY = e.clientY;
    container.style.cursor = 'grabbing';
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    updatePointer(e);
    if (dragging) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
      spinVel = dx * 0.005;
      globe.rotation.y += dx * 0.008;
      tiltTarget = THREE.MathUtils.clamp(tiltTarget + dy * 0.004, -0.8, 0.9);
      lastX = e.clientX; lastY = e.clientY;
    }
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    container.style.cursor = hovered >= 0 ? 'pointer' : 'grab';
    if (!dragMoved && hovered >= 0) {
      document.querySelector(sats[hovered].data.target)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  };
  renderer.domElement.addEventListener('pointerup', endDrag);
  renderer.domElement.addEventListener('pointercancel', endDrag);
  renderer.domElement.addEventListener('pointerleave', () => { pointer.set(10, 10); if (!dragging) setHover(-1); });

  // Sizing
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Pull the camera back on narrow screens so the orbit fits
    camera.position.z = 10.5;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  // Only render while visible
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(container);

  // Scroll: tilt and shrink as the hero leaves
  let scrollP = 0;
  window.addEventListener('scroll', () => {
    scrollP = Math.min(window.scrollY / (container.offsetHeight || 1), 1);
  }, { passive: true });

  let lastT = performance.now();
  let elapsed = 0;
  const tmp = new THREE.Vector3();
  let running = false;

  // Face Bishkek towards the viewer at start
  globe.rotation.y = -(BISHKEK.lon + 90) * Math.PI / 180 + 0.5;

  function loop() {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }

  function frame() {
    if (!visible) { running = false; return; }
    const now = performance.now();
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    elapsed += dt;
    const t = elapsed;

    if (!dragging) {
      spinVel *= 0.95;
      globe.rotation.y += spinVel + (reduceMotion ? 0 : dt * 0.08);
    }
    globe.rotation.x += (tiltTarget - globe.rotation.x) * 0.08;

    const slow = hovered >= 0 ? 0.15 : 1;
    orbit.rotation.y += dt * orbitSpeed * slow;
    if (!reduceMotion) belt.rotation.y -= dt * 0.05;

    parallax.x += (parallax.tx - parallax.x) * 0.05;
    parallax.y += (parallax.ty - parallax.y) * 0.05;
    world.rotation.y = parallax.x;
    world.rotation.x = -parallax.y;
    const s = 1 - scrollP * 0.25;
    world.scale.setScalar(s);
    world.position.y = scrollP * 0.8;

    // Pulse + arcs
    const ps = 1 + ((t * 0.8) % 1) * 2.5;
    pulse.scale.setScalar(ps);
    pulse.material.opacity = 1 - ((t * 0.8) % 1);
    arcs.forEach((a) => {
      const p = reduceMotion ? 0.5 : (t * 0.25 + a.offset) % 1;
      a.spark.position.copy(a.curve.getPoint(p));
      a.spark.visible = p < 0.98;
    });

    // Hover via raycast
    if (!dragging) {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(sats.map((s) => s.mesh), false)[0];
      const idx = hit ? hit.object.userData.index : -1;
      const labelHeld = hovered >= 0 && sats[hovered].el.matches(':hover, :focus');
      if (idx !== hovered && !(idx === -1 && labelHeld)) setHover(idx);
    }

    // Satellites: scale on hover, project labels
    const w = container.clientWidth, h = container.clientHeight;
    sats.forEach((sat, i) => {
      const target = i === hovered ? 1.6 : 1;
      const cur = sat.mesh.scale.x + (target - sat.mesh.scale.x) * 0.15;
      sat.mesh.scale.setScalar(cur);
      sat.mesh.getWorldPosition(tmp);
      const depth = tmp.z;
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      const front = depth > -0.5;
      // Flip the label to the left of its satellite when it would leave the scene
      const lw = sat.el.offsetWidth + 18;
      const lx = x + lw > w ? x - lw - 10 : x;
      sat.el.style.transform = `translate(${Math.max(lx, -10)}px, ${y}px)`;
      sat.el.classList.toggle('is-back', !front);
      sat.el.style.zIndex = String(Math.round((depth + 5) * 10));
    });

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  container.classList.add('is-ready');
  loop();
}

const el = document.getElementById('scene');
if (el) initScene(el);
