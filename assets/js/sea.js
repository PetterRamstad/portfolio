// Full-page 3D sea chart. The camera sails to each project's buoy as you scroll,
// the water deepens and darkens further down, a lighthouse beam sweeps the chart,
// contour lines light up under the pointer, and a click sends out a sonar ring.
import * as THREE from '../vendor/three-bundle.min.js';
import { RoomEnvironment } from '../vendor/three-bundle.min.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function makeNoise(seed) {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const size = 64, grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const smooth = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi);
    const g = (a, b) => grid[((b & 63) * size) + (a & 63)];
    const top = g(xi, yi) * (1 - xf) + g(xi + 1, yi) * xf;
    const bot = g(xi, yi + 1) * (1 - xf) + g(xi + 1, yi + 1) * xf;
    return top * (1 - yf) + bot * yf;
  };
}
function heightAt(noise, u, v) {
  let h = noise(u * 4, v * 2.2) + noise(u * 8 + 11, v * 4.4 + 5) * 0.45 + noise(u * 16 + 3, v * 8.8 + 17) * 0.18;
  return h + Math.pow(Math.max(u - 0.7, 0), 1.5) * 3.2;
}

const W = 22, D = 12; // chart size in world units

export function initSea({ canvas, buoys, sections, avoid, onSelect }) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const bg = new THREE.Color();
  scene.background = bg;
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xdde7ec, 0x0f2a3a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(3, 8, 5); scene.add(sun);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  const noise = makeNoise(42);

  // ---- terrain ----
  const geo = new THREE.PlaneGeometry(W, D, 300, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(noise, pos.getX(i) / W + 0.5, pos.getZ(i) / D + 0.5) * 1.1);
  geo.computeVertexNormals();

  // Colours come from the page's theme variables, so the 3D scene always matches the page.
  const css = getComputedStyle(document.documentElement);
  const themeColor = (name, fallback) => new THREE.Color((css.getPropertyValue(name) || fallback).trim());
  const markC = themeColor('--mark', '#2EE6A0'), linkC = themeColor('--link', '#5FAFDD');
  const uniforms = {
    uRing: { value: new THREE.Vector3(linkC.r, linkC.g, linkC.b) },
    uTime: { value: 0 }, uDepth: { value: 0 },
    uMouse: { value: new THREE.Vector3(999, 0, 999) },
    uRipple: { value: new THREE.Vector4(0, 0, -99, 0) },
    uBeam: { value: new THREE.Vector3(W * 0.42, 0, -D * 0.1) },
    uFog: { value: new THREE.Vector3() },
    // Pointer wake: the last few points the pointer crossed (x, z, time).
    uTrail: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -99)) },
    // Soft sonar pulse sent out when you move on to a new section (x, z, time).
    uPulse: { value: new THREE.Vector3(0, 0, -99) },
  };
  const terrain = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying float vH; varying vec3 vN; varying vec3 vW; varying float vDepth;
      void main(){ vH = position.y; vN = normal; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
        vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying float vH; varying vec3 vN; varying vec3 vW; varying float vDepth;
      uniform float uTime; uniform float uDepth; uniform vec3 uMouse; uniform vec4 uRipple; uniform vec3 uBeam; uniform vec3 uFog; uniform vec3 uTrail[8]; uniform vec3 uPulse; uniform vec3 uRing;
      float band(float x, float k){ float b = x * k; float f = abs(fract(b) - 0.5); float w = fwidth(b); return smoothstep(0.5 - w * 1.4, 0.5, f); }
      void main(){
        vec3 shallow = mix(vec3(0.040,0.095,0.130), vec3(0.020,0.040,0.080), uDepth);
        vec3 deep    = mix(vec3(0.020,0.055,0.085), vec3(0.010,0.018,0.045), uDepth);
        vec3 lineC   = mix(vec3(0.22,0.34,0.42), vec3(0.18,0.24,0.40), uDepth);
        vec3 majorC  = mix(vec3(0.45,0.60,0.70), vec3(0.38,0.46,0.66), uDepth);
        float light = 0.55 + 0.45 * max(dot(normalize(vN), normalize(vec3(0.3,1.0,0.4))), 0.0);
        vec3 col = mix(deep, shallow, clamp(vH * 0.6, 0.0, 1.0)) * light;
        // Contours sway a little, as if seen through moving water.
        float sway = 0.022 * sin(vW.x * 0.9 + uTime * 0.6) * cos(vW.z * 0.7 - uTime * 0.45)
                   + 0.012 * sin(vW.z * 1.7 + uTime * 0.9);
        float line = band(vH + sway, 9.0), major = band(vH + sway * 0.6, 2.25);
        float wake = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = uTime - uTrail[i].z;
          if (a > 0.0 && a < 2.2) wake = max(wake, (1.0 - smoothstep(0.0, 0.35 + a * 0.45, distance(vW.xz, uTrail[i].xy))) * (1.0 - a / 2.2));
        }
        float near = 1.0 - smoothstep(0.0, 2.4, distance(vW.xz, uMouse.xz));
        col = mix(col, lineC * (1.0 + near * 1.6 + wake * 1.4), line * 0.7);
        col += vec3(0.55,0.75,0.85) * wake * 0.05;
        col = mix(col, majorC * (1.0 + near * 0.8), major * 0.8);
        float age = uTime - uRipple.z;
        if (age > 0.0 && age < 3.0) {
          float r = age * 3.2; float d = distance(vW.xz, uRipple.xy);
          float ring = (1.0 - smoothstep(0.0, 0.12, abs(d - r))) * (1.0 - age / 3.0);
          col += uRing * ring * 0.9;
        }
        float pa = uTime - uPulse.z;
        if (pa > 0.0 && pa < 4.5) {
          float pr = pa * 4.0; float pd = distance(vW.xz, uPulse.xy);
          float pring = (1.0 - smoothstep(0.0, 0.35, abs(pd - pr))) * (1.0 - pa / 4.5);
          col += vec3(0.60,0.80,0.90) * pring * (0.10 + line * 0.25);
        }
        vec2 toP = vW.xz - uBeam.xz; float ang = atan(toP.y, toP.x);
        float sweep = uTime * 0.35; float da = abs(mod(ang - sweep + 3.14159, 6.28318) - 3.14159);
        float beam = (1.0 - smoothstep(0.0, 0.10, da)) * (1.0 - smoothstep(2.0, 16.0, length(toP)));
        col += vec3(0.85,0.88,0.80) * beam * (0.05 + 0.10 * uDepth) * (0.6 + line);
        float fog = smoothstep(10.0, 26.0, vDepth);
        gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(terrain);

  // ---- drifting particles, more visible deeper down ----
  const N = 900, pgeo = new THREE.BufferGeometry(), pp = new Float32Array(N * 3), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - 0.5) * W; pp[i * 3 + 1] = Math.random() * 6; pp[i * 3 + 2] = (Math.random() - 0.5) * D; speed[i] = 0.05 + Math.random() * 0.12; }
  pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pmat = new THREE.PointsMaterial({ color: 0xb9d4e0, size: 0.035, transparent: true, opacity: 0, depthWrite: false });
  scene.add(new THREE.Points(pgeo, pmat));

  // ---- buoys: small lateral marks in the theme colour with a can topmark and a slow flashing light ----
  // Buoy paint: the deep shade of the theme colour, lit from inside by the bright shade, so it stays vivid under the scene lights.
  const redPaint = new THREE.MeshStandardMaterial({ color: themeColor('--mark-deep', '#128A5E'), roughness: 0.5, envMapIntensity: 0.2, toneMapped: false });
  const whitePaint = new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a3640, roughness: 0.5, metalness: 0.6 });
  const poleMat = new THREE.LineBasicMaterial({ color: 0xe8eef0, transparent: true, opacity: 0.35 });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); const mr = (css.getPropertyValue('--mark-rgb') || '46,230,160').trim(); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, `rgba(${mr},.55)`); g.addColorStop(1, `rgba(${mr},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  // Shared shapes: a flared float, a tapered body with one white band, a mast, a can topmark.
  const floatGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.05, 32);
  const bodyGeo = new THREE.CylinderGeometry(0.085, 0.125, 0.28, 32);
  const bandGeo = new THREE.CylinderGeometry(0.098, 0.106, 0.04, 32);
  const mastGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8);
  const topGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.07, 20);
  const lampGeo = new THREE.SphereGeometry(0.03, 16, 12);
  const buoyObjs = buoys.map(b => {
    const g = new THREE.Group();
    const ground = heightAt(noise, b.u, b.v) * 1.1;
    const sphere = new THREE.Group();          // the floating mark (name kept from the glass ball)
    const fl = new THREE.Mesh(floatGeo, redPaint); fl.position.y = 0.03;
    const body = new THREE.Mesh(bodyGeo, redPaint); body.position.y = 0.19;
    const band = new THREE.Mesh(bandGeo, whitePaint); band.position.y = 0.2;
    const mast = new THREE.Mesh(mastGeo, metal); mast.position.y = 0.4;
    const top = new THREE.Mesh(topGeo, redPaint); top.position.y = 0.5;
    const core = new THREE.Mesh(lampGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: markC, emissiveIntensity: 0.3 }));
    core.position.y = 0.57;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    glow.scale.setScalar(0.42); glow.position.y = 0.57;
    sphere.add(fl, body, band, mast, top, core, glow);
    const baseY = ground + 0.5; sphere.position.y = baseY;
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.34, 48), new THREE.MeshBasicMaterial({ color: markC, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = ground + 0.02;
    const pole = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, ground, 0), new THREE.Vector3(0, baseY, 0)]), poleMat);
    // An invisible, still column around the buoy is what the pointer hits, so the mark can
    // rise on hover without slipping out from under the cursor.
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1, 12), hitMat);
    hit.scale.y = baseY + 1.1 - ground; hit.position.y = (ground + baseY + 1.1) / 2;
    g.add(pole, sphere, halo, hit);
    g.position.set((b.u - 0.5) * W, 0, (b.v - 0.5) * D);
    scene.add(g);
    return { ...b, group: g, pole, hit, sphere, core, glow, halo, baseY, home: g.position.clone(), lift: 0, target: 0, focus: 0, show: 1, phase: Math.random() * 6 };
  });

  // ---- camera stops: hero overview, one per project, and a high view for the rest ----
  const cluster = new THREE.Vector3();
  buoyObjs.forEach(b => cluster.add(b.group.position)); cluster.divideScalar(buoyObjs.length);
  const stops = { hero: { target: new THREE.Vector3(2.6, 0, 1.2), offset: new THREE.Vector3(-1.2, 6.4, 9.4), depth: 0 } };
  buoyObjs.forEach((b, i) => { stops[b.id] = { target: b.group.position.clone().setY(0.8), offset: new THREE.Vector3(-3.4 + i * 0.4, 3.0, 5.0), depth: 0.25 + i * 0.1, buoy: b }; });
  stops.after = { target: new THREE.Vector3(W * 0.2, 0, 0), offset: new THREE.Vector3(-6, 9, 7), depth: 0.9 };
  let current = 'hero';
  const probe = camera.clone(), pv = new THREE.Vector3(), frame = { zoom: 1, x: 0, y: 0 };
  // Scroll position drives the camera continuously: find the two sections whose centres
  // sit either side of the middle of the screen and blend their stops by how far between
  // them you are. Nothing switches at once, so the chart glides like water.
  const marks = sections.filter(el => stops[el.dataset.stop]);
  const want = { target: new THREE.Vector3(), offset: new THREE.Vector3(), depth: 0 }, weights = {};
  const ease = x => x * x * (3 - 2 * x);
  const blendStops = () => {
    const mid = innerHeight / 2;
    const c = marks.map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; });
    let a = 0, b = 0, f = 0;
    if (mid >= c[c.length - 1]) a = b = c.length - 1;
    else if (mid > c[0]) { b = c.findIndex(y => y >= mid); a = b - 1; f = ease((mid - c[a]) / Math.max(1, c[b] - c[a])); }
    const sa = stops[marks[a].dataset.stop], sb = stops[marks[b].dataset.stop];
    want.target.copy(sa.target).lerp(sb.target, f);
    want.offset.copy(sa.offset).lerp(sb.offset, f);
    want.depth = sa.depth + (sb.depth - sa.depth) * f;
    for (const key in weights) weights[key] = 0;
    weights[marks[a].dataset.stop] = (weights[marks[a].dataset.stop] || 0) + (1 - f);
    weights[marks[b].dataset.stop] = (weights[marks[b].dataset.stop] || 0) + f;
    current = f < 0.5 ? marks[a].dataset.stop : marks[b].dataset.stop;
  };

  const camTarget = stops.hero.target.clone(), camOffset = stops.hero.offset.clone();
  let depth = 0, lastStop = null;

  // ---- pointer: drag to turn the chart, hover to light lines and lift buoys, click for sonar ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let yaw = 0, pitch = 0, dragging = null, hovered = null, clickAt = null, trailI = 0;
  const setNdc = e => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const pickBuoy = () => { const h = ray.intersectObjects(buoyObjs.filter(b => b.sphere.visible && b.show > 0.5).map(b => b.hit), false)[0]; return h ? buoyObjs.find(b => b.hit === h.object) : null; };
  const hoverOn = b => { if (b === hovered) return; if (hovered) { hovered.target = 0; hovered.label.classList.remove('is-hot'); } hovered = b; if (b) { b.target = 1; b.label.classList.add('is-hot'); } };
  addEventListener('pointermove', e => {
    if (e.target !== canvas && !dragging) { uniforms.uMouse.value.set(999, 0, 999); return; }
    setNdc(e);
    const hit = ray.intersectObject(terrain, false)[0];
    if (hit) {
      uniforms.uMouse.value.copy(hit.point);
      // Leave a faint wake: drop a new point each time the pointer has moved a little.
      const tr = uniforms.uTrail.value, last = tr[trailI];
      if (!reduceMotion && Math.hypot(hit.point.x - last.x, hit.point.z - last.y) > 0.35) { trailI = (trailI + 1) % tr.length; tr[trailI].set(hit.point.x, hit.point.z, uniforms.uTime.value); }
    }
    if (dragging) { yaw = Math.max(-0.7, Math.min(0.7, dragging.yaw + (e.clientX - dragging.x) * 0.004)); pitch = Math.max(-0.25, Math.min(0.35, dragging.pitch + (e.clientY - dragging.y) * 0.002)); return; }
    const b = pickBuoy(); hoverOn(b); canvas.style.cursor = b ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerdown', e => { dragging = { x: e.clientX, y: e.clientY, yaw, pitch }; clickAt = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', e => {
    dragging = null;
    if (!clickAt || Math.hypot(e.clientX - clickAt[0], e.clientY - clickAt[1]) > 6) return;
    setNdc(e);
    const b = pickBuoy();
    if (b) return onSelect(b.id);
    const hit = ray.intersectObject(terrain, false)[0];
    if (hit) uniforms.uRipple.value.set(hit.point.x, hit.point.z, uniforms.uTime.value, 1);
  });
  buoyObjs.forEach(b => {
    b.label.addEventListener('mouseenter', () => hoverOn(b));
    b.label.addEventListener('mouseleave', () => hoverOn(null));
    b.label.addEventListener('focus', () => hoverOn(b));
    b.label.addEventListener('blur', () => hoverOn(null));
  });

  let narrow = false;
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // Too little open water beside the intro for buoys and labels: show the buoy list instead.
    const pl = avoid[1] && avoid[1].getBoundingClientRect();
    narrow = w < 760 || (pl && w - pl.right < 380); document.body.classList.toggle('narrow', narrow);
    camera.fov = narrow ? 55 : 38; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const palette = [new THREE.Color(0x0b2231), new THREE.Color(0x050d1c)];
  const v = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), t0 = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) loop(); });

  function loop() {
    if (!running) return;
    const t = (performance.now() - t0) / 1000;
    uniforms.uTime.value = reduceMotion ? 0.0001 * t : t;
    blendStops();
    const stop = stops[current] || stops.hero;
    const heroW = weights.hero || 0;
    if (current !== lastStop) {
      // A soft sonar pulse rolls out from where the camera is heading.
      if (lastStop && !reduceMotion) uniforms.uPulse.value.set(stop.target.x, stop.target.z, uniforms.uTime.value);
      lastStop = current;
    }
    // A little inertia on top of the scroll blend, so the view settles softly.
    const k = reduceMotion ? 1 : 0.07;
    camTarget.lerp(want.target, k); camOffset.lerp(want.offset, k);
    depth += (want.depth - depth) * k; uniforms.uDepth.value = depth;
    if (!dragging) { yaw *= 0.97; pitch *= 0.97; }
    const drift = reduceMotion ? 0 : Math.sin(t * 0.12) * 0.12;
    tmp.copy(camOffset).applyAxisAngle(up, yaw + drift);
    tmp.y += pitch * 6;
    camera.position.copy(camTarget).add(tmp);
    camera.lookAt(camTarget);

    bg.copy(palette[0]).lerp(palette[1], depth);
    uniforms.uFog.value.set(bg.r, bg.g, bg.b);
    pmat.opacity = 0.15 + depth * 0.55;
    if (!reduceMotion) { for (let i = 0; i < N; i++) { pp[i * 3 + 1] += speed[i] * 0.01; if (pp[i * 3 + 1] > 6) pp[i * 3 + 1] = 0; } pgeo.attributes.position.needsUpdate = true; }

    const inHero = current === 'hero';
    const r = canvas.getBoundingClientRect();

    const blocks = avoid.map(el => el.getBoundingClientRect());
    // In the hero, the camera (not the buoys) frames the chart so every buoy and its label
    // lands in the open water right of the intro panel. Buoys never leave their map spot.
    const bar = blocks[0], plateBox = blocks[1];
    let wantZoom = 1, wantX = 0, wantY = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    if (heroW > 0.001 && r.width >= 760 && plateBox && plateBox.bottom > 0) {
      probe.position.copy(camera.position); probe.quaternion.copy(camera.quaternion);
      probe.aspect = camera.aspect; probe.fov = camera.fov; probe.updateProjectionMatrix(); probe.updateMatrixWorld(true);
      buoyObjs.forEach(b => {
        pv.set(b.group.position.x, b.baseY + 0.32, b.group.position.z).project(probe);
        const sx = (pv.x * 0.5 + 0.5) * r.width, sy = (-pv.y * 0.5 + 0.5) * r.height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      });
      const f = { l: plateBox.right + 70, r: r.width - (narrow ? 40 : 210), t: bar.bottom + 50, b: Math.min(r.height, plateBox.bottom) - 30 };
      if (f.r - f.l > 150 && f.b - f.t > 150) {
        wantZoom = Math.min(1.6, (f.r - f.l) / Math.max(1, x1 - x0), (f.b - f.t) / Math.max(1, y1 - y0)); wantZoom = Math.max(0.7, wantZoom);
        const cx = r.width / 2, cy = r.height / 2;
        wantX = ((f.l + f.r) / 2 - (cx + ((x0 + x1) / 2 - cx) * wantZoom)) * heroW;
        wantY = ((f.t + f.b) / 2 - (cy + ((y0 + y1) / 2 - cy) * wantZoom)) * heroW;
        wantZoom = 1 + (wantZoom - 1) * heroW;
      }
    }
    const ease = reduceMotion ? 1 : 0.06;
    frame.zoom += (wantZoom - frame.zoom) * ease; frame.x += (wantX - frame.x) * ease; frame.y += (wantY - frame.y) * ease;
    camera.zoom = frame.zoom;
    camera.setViewOffset(r.width, r.height, -frame.x, -frame.y, r.width, r.height);
    camera.updateProjectionMatrix();
    buoyObjs.forEach(b => {
      const focused = stop.buoy === b, fw = weights[b.id] || 0;
      b.focus += (fw - b.focus) * 0.12;
      b.lift += (Math.max(b.target, b.focus) - b.lift) * 0.12;
      const bob = reduceMotion ? 0 : Math.sin(t * 1.3 + b.phase) * 0.04;
      b.sphere.position.y = b.baseY + bob + b.lift * 0.3;
      // Rock gently in the swell.
      b.sphere.rotation.z = reduceMotion ? 0 : Math.sin(t * 1.1 + b.phase) * 0.07;
      b.sphere.rotation.x = reduceMotion ? 0 : Math.cos(t * 0.9 + b.phase * 1.7) * 0.05;
      // Light flashes once every four seconds, each mark at its own moment; brighter on hover.
      const fl = reduceMotion ? 0 : Math.max(0, 1 - ((t + b.phase) % 4) / 0.45);
      const lamp = Math.max(fl, b.lift * 0.8);
      b.show += (Math.max(heroW, fw) - b.show) * 0.12;
      b.sphere.scale.setScalar((1 + b.lift * 0.25) * b.show + 0.0001);
      b.group.children[0].visible = b.show > 0.05;
      b.core.material.emissiveIntensity = 0.3 + lamp * 2.2;
      b.glow.material.opacity = lamp * 0.9 * b.show;
      b.halo.material.opacity = b.focus * (0.5 + 0.4 * Math.sin(t * 3));
      b.halo.scale.setScalar(1 + b.focus * (0.5 + 0.5 * ((t * 0.8) % 1)));
      b.sphere.visible = true;
      if (narrow) { b.label.style.opacity = ''; b.label.style.transform = ''; return; }
      if (heroW < 0.05) { b.label.style.opacity = 0; return; }
      // Labels sit next to their buoy but never on the menu bar or the intro panel.
      b.core.getWorldPosition(v); v.y -= 0.25; v.project(camera);
      const x = (v.x * 0.5 + 0.5) * r.width, y = (-v.y * 0.5 + 0.5) * r.height;
      const covered = blocks.some(q => x > q.left - 14 && x < q.right + 14 && y > q.top - 14 && y < q.bottom + 14);
      b.sphere.visible = !covered;
      const lw = b.label.offsetWidth, lh = b.label.offsetHeight;
      let lx = x + 18; if (lx + lw > r.width - 12) lx = x - 18 - lw;
      const ly = y - lh / 2;
      const clash = blocks.some(q => lx < q.right + 8 && lx + lw > q.left - 8 && ly < q.bottom + 8 && ly + lh > q.top - 8);
      b.label.style.transform = `translate(${lx}px, ${ly}px)`;
      b.label.style.opacity = !covered && !clash && v.z < 1 ? Math.max(0, Math.min(1, (heroW - 0.55) * 2.5)).toFixed(2) : 0;
    });
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();
  return { stop: () => (running = false) };
}
