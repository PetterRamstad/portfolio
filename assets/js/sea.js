// Interactive 3D sea chart: contour-line terrain with a glass buoy for each project.
// Drag to rotate the chart, hover a buoy to lift it, click it to jump to the project.
import * as THREE from '../vendor/three-bundle.min.js';
import { OrbitControls, RoomEnvironment } from '../vendor/three-bundle.min.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Small seeded value noise, so the chart looks the same on every visit.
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

export function heightAt(noise, u, v) {
  // u, v in 0..1 across the chart; layered noise plus a coast rising to the right.
  let h = 0;
  h += noise(u * 4, v * 2.2) * 1.0;
  h += noise(u * 8 + 11, v * 4.4 + 5) * 0.45;
  h += noise(u * 16 + 3, v * 8.8 + 17) * 0.18;
  h += Math.pow(Math.max(u - 0.55, 0), 1.5) * 2.2;
  return h;
}

export function initSea({ canvas, buoys, onSelect }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (e) {
    return null; // no WebGL: the page keeps its static chart background
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b2231, 9, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 6.2, 9.5);

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.2;
  controls.minAzimuthAngle = -0.9;
  controls.maxAzimuthAngle = 0.9;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 0.25;
  controls.target.set(0.8, 0, 0);

  // Terrain with contour lines drawn in the shader.
  const W = 16, D = 8, noise = makeNoise(42);
  const geo = new THREE.PlaneGeometry(W, D, 220, 110);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / W + 0.5, v = pos.getZ(i) / D + 0.5;
    pos.setY(i, heightAt(noise, u, v) * 1.1);
  }
  geo.computeVertexNormals();
  const terrainMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: { value: 0 }, uFogColor: { value: new THREE.Vector3(0.022,0.06,0.09) } },
    vertexShader: `
      varying float vH; varying vec3 vN; varying float vDepth;
      void main(){ vH = position.y; vN = normalMatrix * normal;
        vec4 mv = modelViewMatrix * vec4(position,1.0); vDepth = -mv.z;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying float vH; varying vec3 vN; varying float vDepth; uniform float uTime; uniform vec3 uFogColor;
      void main(){
        float bands = vH * 9.0;
        float f = abs(fract(bands) - 0.5);
        float w = fwidth(bands);
        float line = smoothstep(0.5 - w * 1.4, 0.5, f);
        float bm = vH * 2.25; float wm = fwidth(bm); float major = smoothstep(0.5 - wm * 1.8, 0.5, abs(fract(bm) - 0.5));
        vec3 water = mix(vec3(0.020,0.055,0.085), vec3(0.040,0.095,0.130), clamp(vH*0.6,0.0,1.0));
        float light = 0.55 + 0.45 * max(dot(normalize(vN), normalize(vec3(0.3,1.0,0.4))), 0.0);
        vec3 col = water * light;
        col = mix(col, vec3(0.22,0.34,0.42), line * 0.7);
        col = mix(col, vec3(0.45,0.60,0.70), major * 0.8);
        float fog = smoothstep(9.0, 21.0, vDepth);
        gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  terrainMat.extensions = { derivatives: true };
  const terrain = new THREE.Mesh(geo, terrainMat);
  scene.add(terrain);

  // Glass buoys.
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transmission: 1, roughness: 0.05, thickness: 0.25, ior: 1.3, attenuationColor: new THREE.Color(0xdde7ec), attenuationDistance: 2,
    metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true,
  });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xc8102e, emissive: 0xc8102e, emissiveIntensity: 0.35 });
  const poleMat = new THREE.LineBasicMaterial({ color: 0xe8eef0, transparent: true, opacity: 0.45 });
  scene.add(new THREE.HemisphereLight(0xdde7ec, 0x0f2a3a, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(3, 8, 5); scene.add(sun);

  const buoyObjs = buoys.map(b => {
    const g = new THREE.Group();
    const x = (b.u - 0.5) * W, z = (b.v - 0.5) * D;
    const ground = heightAt(noise, b.u, b.v) * 1.1;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 48, 32), glass);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), coreMat);
    sphere.add(core);
    const baseY = ground + 0.75;
    sphere.position.y = baseY;
    const poleGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, ground, 0), new THREE.Vector3(0, baseY, 0)]);
    g.add(new THREE.Line(poleGeo, poleMat), sphere);
    g.position.set(x, 0, z);
    scene.add(g);
    return { ...b, group: g, sphere, baseY, lift: 0, target: 0, phase: Math.random() * 6 };
  });

  // Hover and click with a raycaster.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hovered = null, downAt = null;
  const pick = e => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(buoyObjs.map(b => b.sphere), false)[0];
    return hit ? buoyObjs.find(b => b.sphere === hit.object) : null;
  };
  canvas.addEventListener('pointermove', e => {
    const b = pick(e);
    if (b !== hovered) {
      if (hovered) { hovered.target = 0; hovered.label.classList.remove('is-hot'); }
      hovered = b;
      if (b) { b.target = 1; b.label.classList.add('is-hot'); }
      canvas.style.cursor = b ? 'pointer' : 'grab';
    }
  });
  canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; controls.autoRotate = false; });
  canvas.addEventListener('pointerup', e => {
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved < 6) { const b = pick(e); if (b) onSelect(b.id); }
  });
  // Labels are real links too, so keyboard and screen-reader users get the same jump.
  buoyObjs.forEach(b => {
    b.label.addEventListener('mouseenter', () => { b.target = 1; });
    b.label.addEventListener('mouseleave', () => { if (hovered !== b) b.target = 0; });
    b.label.addEventListener('focus', () => { b.target = 1; });
    b.label.addEventListener('blur', () => { b.target = 0; });
  });

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const narrow = w < 760;
    document.body.classList.toggle('narrow', narrow);
    camera.fov = narrow ? 50 : 38;
    controls.target.set(narrow ? 3.2 : 0.8, 0, 0);
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  // The camera sinks toward the water as you scroll down the page.
  let scrollT = 0;
  addEventListener('scroll', () => { scrollT = Math.min(scrollY / innerHeight, 3); }, { passive: true });

  const v = new THREE.Vector3(), t0 = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) loop(); });
  function loop() {
    if (!running) return;
    const t = (performance.now() - t0) / 1000;
    terrain.position.y = -scrollT * 0.35;
    buoyObjs.forEach(b => {
      b.lift += (b.target - b.lift) * 0.12;
      const bob = reduceMotion ? 0 : Math.sin(t * 1.3 + b.phase) * 0.05;
      b.sphere.position.y = b.baseY + bob + b.lift * 0.45;
      const away = Math.min(Math.max((scrollT - 0.35) / 0.4, 0), 1);
      b.sphere.scale.setScalar((1 + b.lift * 0.3) * (1 - away) + 0.0001);
      b.group.children[0].visible = away < 0.99;
      b.group.position.y = terrain.position.y;
      // Pin the HTML label next to the buoy on screen (wide screens only).
      if (document.body.classList.contains('narrow')) { b.label.style.transform = ''; b.label.style.opacity = ''; return; }
      b.sphere.getWorldPosition(v); v.project(camera);
      const r = canvas.getBoundingClientRect();
      const x = (v.x * 0.5 + 0.5) * r.width, y = (-v.y * 0.5 + 0.5) * r.height;
      const lx = Math.min(x + 18, r.width - b.label.offsetWidth - 12);
      b.label.style.transform = `translate(${lx}px, ${y - 12}px)`;
      b.label.style.opacity = v.z < 1 && y > 40 && y < r.height - 20 ? 1 : 0;
    });
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();
  return { stop: () => (running = false) };
}
