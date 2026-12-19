// Small interactive 3D models, one per project. Drag to rotate; the button plays
// what the project does, and the status line says what just happened.
import * as THREE from '../vendor/three-bundle.min.js';
import { OrbitControls, RoomEnvironment } from '../vendor/three-bundle.min.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAVY = 0x0f2a3a, FOAM = 0xe8eef0;
// Highlight colour follows the page theme (--mark), so nothing here is red.
const RED = new THREE.Color((getComputedStyle(document.documentElement).getPropertyValue('--mark') || '#2EE6A0').trim()).getHex();

const mats = {
  glass: () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.12, thickness: 0.4, ior: 1.4, clearcoat: 1, transparent: true }),
  navy: () => new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.5, metalness: 0.1 }),
  foam: () => new THREE.MeshStandardMaterial({ color: FOAM, roughness: 0.6 }),
  red: () => new THREE.MeshStandardMaterial({ color: RED, emissive: RED, emissiveIntensity: 0.35, roughness: 0.4 }),
};
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// Run a timed animation; returns a promise that resolves when it finishes.
function tween(ms, fn) {
  return new Promise(res => {
    if (reduceMotion) { fn(1); return res(); }
    const t0 = performance.now();
    const step = now => { const t = Math.min((now - t0) / ms, 1); fn(ease(t)); t < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  });
}
const wait = ms => new Promise(r => setTimeout(r, reduceMotion ? 0 : ms));

function outline(mesh, color = RED) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color }));
  mesh.add(e); return e;
}

// ---- one builder per project; each returns { group, play(say), reset(say) } ----
const builders = {
  roomstudio() {
    const g = new THREE.Group();
    g.add(box(4, 0.12, 3, mats.foam()).translateY(-0.06));
    const wallA = box(4, 2, 0.08, mats.glass()); wallA.position.set(0, 1, -1.5); g.add(wallA);
    const wallB = box(0.08, 2, 3, mats.glass()); wallB.position.set(-2, 1, 0); g.add(wallB);
    const sofa = new THREE.Group();
    sofa.add(box(1.8, 0.4, 0.8, mats.navy()).translateY(0.2), box(1.8, 0.5, 0.2, mats.navy()).translateY(0.55).translateZ(-0.3));
    sofa.add(box(0.2, 0.55, 0.8, mats.navy()).translateX(-0.9).translateY(0.28), box(0.2, 0.55, 0.8, mats.navy()).translateX(0.9).translateY(0.28));
    sofa.position.set(-0.4, 0, -0.6); g.add(sofa);
    const mask = box(2.1, 0.95, 1.05, new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0 }));
    mask.position.set(-0.4, 0.47, -0.6); const maskEdge = outline(mask); maskEdge.visible = false; g.add(mask);
    const chair = new THREE.Group();
    chair.add(box(0.9, 0.35, 0.8, mats.red()).translateY(0.18), box(0.9, 0.6, 0.15, mats.red()).translateY(0.55).translateZ(-0.33));
    chair.position.set(-0.4, 0, -0.6); chair.scale.setScalar(0.001); g.add(chair);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 16), mats.glass()); lamp.position.set(1.3, 1.5, -1.1); g.add(lamp);
    let replaced = false;
    return {
      group: g, label: () => (replaced ? 'Undo the replacement' : 'Replace the sofa'),
      async play(say) {
        if (replaced) return this.reset(say);
        say('Marking the sofa. In RoomStudio you paint this mask or accept a DINOv3 suggestion.');
        maskEdge.visible = true;
        await tween(500, t => (mask.material.opacity = 0.18 * t));
        await wait(600);
        say('Inpainting the masked area with SDXL on your own machine...');
        await tween(700, t => sofa.scale.setScalar(1 - t * 0.999));
        await tween(700, t => chair.scale.setScalar(0.001 + t));
        await tween(300, t => (mask.material.opacity = 0.18 * (1 - t)));
        maskEdge.visible = false; replaced = true;
        say('Done. You review the before and after, then save it as a new design version.');
      },
      async reset(say) {
        await tween(400, t => chair.scale.setScalar(1 - t * 0.999));
        await tween(400, t => sofa.scale.setScalar(0.001 + t));
        replaced = false; say('Back to the original photo.');
      },
    };
  },

  manualai() {
    const g = new THREE.Group();
    const pages = [];
    for (let i = 0; i < 6; i++) {
      const p = box(1.4, 1.9, 0.03, mats.glass());
      p.position.set(-1.2 + i * 0.12, 1.1, -i * 0.32); p.rotation.y = 0.65;
      const lines = new THREE.Group();
      for (let k = 0; k < 6; k++) { const l = box(1 - (k % 3) * 0.2, 0.05, 0.01, mats.navy()); l.position.set(0, 0.65 - k * 0.25, 0.03); lines.add(l); }
      p.add(lines); g.add(p); pages.push(p);
    }
    const answer = box(1.6, 1.0, 0.04, mats.foam()); answer.position.set(1.6, 0.9, 0.9); answer.rotation.y = 0.45; answer.scale.setScalar(0.001); g.add(answer);
    const cites = [0, 1].map(i => { const c = box(0.22, 0.22, 0.05, mats.red()); c.position.set(-0.45 + i * 0.32, -0.28, 0.04); answer.add(c); return c; });
    const hits = [pages[1], pages[4]];
    let asked = false;
    return {
      group: g, label: () => (asked ? 'Ask again' : 'Ask a question'),
      async play(say) {
        if (asked) await this.reset(() => {});
        say('Searching the manuals: every page is split into chunks and compared with your question.');
        await tween(600, t => hits.forEach((p, i) => { p.position.x = -1.2 + (i ? 4 : 1) * 0.12 + t * 0.8; p.position.z = -(i ? 4 : 1) * 0.32 + t * 0.9; p.position.y = 1.1 + t * (i ? -0.2 : 0.25); }));
        hits.forEach(p => (p.userData.edge = outline(p)));
        await wait(400);
        say('Two passages scored highest. The local LLM answers using only those.');
        await tween(600, t => answer.scale.setScalar(0.001 + t));
        say('The answer lists its sources, with rank, score and page, so you can check it.');
        asked = true;
      },
      async reset(say) {
        hits.forEach(p => { if (p.userData.edge) { p.remove(p.userData.edge); p.userData.edge = null; } });
        await tween(400, t => { answer.scale.setScalar(1 - t * 0.999); hits.forEach((p, i) => { p.position.x = -1.2 + (i ? 4 : 1) * 0.12 + (1 - t) * 0.8; p.position.z = -(i ? 4 : 1) * 0.32 + (1 - t) * 0.9; p.position.y = 1.1 + (1 - t) * (i ? -0.2 : 0.25); }); });
        asked = false; say('Ready for a new question.');
      },
    };
  },

  rationalizer() {
    const g = new THREE.Group();
    g.add(box(4, 0.08, 1.4, mats.foam()).translateY(-0.04));
    // Heights mirror the study: no condition differed reliably from the full design.
    const finals = [1.9, 1.86, 1.88, 1.84, 1.87];
    const bars = finals.map((h, i) => {
      const b = box(0.5, 1, 0.5, i === 0 ? mats.red() : mats.glass());
      b.position.set(-1.4 + i * 0.7, 0.005, 0); b.scale.y = 0.01; g.add(b); return b;
    });
    const line = box(3.8, 0.02, 0.02, mats.red()); line.position.set(0, 0.01, 0.3); line.visible = false; g.add(line);
    let ran = false;
    return {
      group: g, label: () => (ran ? 'Run it again' : 'Run the comparison'),
      async play(say) {
        if (ran) await this.reset(() => {});
        say('Five versions of the assistant: the full design (the coloured bar) and four with one part removed.');
        await tween(1200, t => bars.forEach((b, i) => { b.scale.y = Math.max(0.01, finals[i] * t); b.position.y = b.scale.y / 2; }));
        line.visible = true; line.position.y = finals[0];
        say('15 adults, 75 trials: people gave a rationale in 73. No version differed reliably from the full design.');
        ran = true;
      },
      async reset(say) {
        line.visible = false;
        await tween(400, t => bars.forEach((b, i) => { b.scale.y = Math.max(0.01, finals[i] * (1 - t)); b.position.y = b.scale.y / 2; }));
        ran = false; say('Ready to run again.');
      },
    };
  },

  'second-brain'() {
    const g = new THREE.Group();
    const ledger = box(0.9, 0.9, 0.9, mats.navy()); ledger.position.y = 1; g.add(ledger);
    const roles = [0, 1, 2].map(i => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 40, 24), mats.glass());
      const a = (i / 3) * Math.PI * 2; m.position.set(Math.cos(a) * 1.7, 1, Math.sin(a) * 1.7); g.add(m); return m;
    });
    const token = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), mats.red()); token.visible = false; g.add(token);
    const marks = roles.map(r => { const c = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mats.red()); c.visible = false; r.add(c); return c; });
    const travel = (from, to) => tween(650, t => token.position.lerpVectors(from, to, t));
    return {
      group: g, label: () => 'Submit a task',
      async play(say) {
        marks.forEach(m => (m.visible = false));
        token.visible = true; token.position.copy(ledger.position);
        const names = ['A worker agent builds it and registers the result with a hash.', 'A different agent reviews it. It cannot review its own work.', 'An independent verifier checks it before the task can close.'];
        let from = ledger.position.clone();
        for (let i = 0; i < 3; i++) {
          say(names[i]);
          await travel(from, roles[i].position); marks[i].visible = true; from = roles[i].position.clone();
          await wait(450);
        }
        await travel(from, ledger.position); token.visible = false;
        say('Task closed. Every step is recorded in the shared ledger.');
      },
      async reset() {},
    };
  },

  'furniture-deal-watcher'() {
    const g = new THREE.Group();
    g.add(box(4.4, 0.06, 1.8, mats.foam()).translateY(-0.03));
    const makeSofa = m => { const s = new THREE.Group(); s.add(box(1.6, 0.4, 0.7, m).translateY(0.2), box(1.6, 0.45, 0.18, m).translateY(0.55).translateZ(-0.26)); return s; };
    const watched = makeSofa(mats.navy()); watched.position.set(-1, 0, 0); g.add(watched);
    const found = makeSofa(mats.glass()); found.position.set(4, 0, 0); g.add(found);
    const ruler = box(1.6, 0.03, 0.03, mats.red()); ruler.position.set(-1, 0.02, 0.6); g.add(ruler);
    const ruler2 = box(1.6, 0.03, 0.03, mats.red()); ruler2.position.set(1.1, 0.02, 0.6); ruler2.visible = false; g.add(ruler2);
    const tagA = box(0.5, 0.3, 0.03, mats.foam()); tagA.position.set(-1, 1.3, 0); g.add(tagA);
    const tagB = box(0.5, 0.3, 0.03, mats.red()); tagB.position.set(1.1, 1.0, 0); tagB.visible = false; g.add(tagB);
    let foundIt = false;
    return {
      group: g, label: () => (foundIt ? 'Search again' : 'Find a lookalike'),
      async play(say) {
        if (foundIt) await this.reset(() => {});
        say('Searching other stores and comparing product photos with a local image model...');
        await tween(900, t => (found.position.x = 4 - t * 2.9));
        ruler2.visible = true;
        say('Same width, within the size tolerance, so it fits the same space.');
        await wait(500);
        tagB.visible = true;
        await tween(400, t => (tagB.position.y = 1.4 - t * 0.4));
        say('Lower price found. It is re-checked live before it reaches the report.');
        foundIt = true;
      },
      async reset(say) {
        ruler2.visible = false; tagB.visible = false;
        await tween(400, t => (found.position.x = 1.1 + t * 2.9));
        foundIt = false; say('Watching for new prices.');
      },
    };
  },
};

export function initModels(stages) {
  let shared;
  try { shared = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return false; }
  shared.dispose();
  const io = new IntersectionObserver(entries => entries.forEach(e => e.target._stage && (e.target._stage.visible = e.isIntersecting)), { rootMargin: '100px' });

  stages.forEach(el => {
    const id = el.dataset.model, build = builders[id];
    if (!build) return;
    const canvas = el.querySelector('canvas'), btn = el.querySelector('button'), status = el.querySelector('[role=status]');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x0f2a3a, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 6, 4); scene.add(sun);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50); camera.position.set(4.2, 3.4, 5.6);
    const controls = new OrbitControls(camera, canvas);
    Object.assign(controls, { enableZoom: false, enablePan: false, enableDamping: true, autoRotate: !reduceMotion, autoRotateSpeed: 0.8, minPolarAngle: 0.4, maxPolarAngle: 1.45 });
    controls.target.set(0, 0.8, 0);
    const model = build(); scene.add(model.group);
    const say = msg => (status.textContent = msg);
    btn.textContent = model.label();
    let busy = false;
    btn.addEventListener('click', async () => {
      if (busy) return; busy = true; btn.disabled = true; controls.autoRotate = false;
      await model.play(say);
      btn.textContent = model.label(); btn.disabled = false; busy = false;
    });
    canvas.addEventListener('pointerdown', () => (controls.autoRotate = false));
    const stage = { visible: false };
    el._stage = stage; io.observe(el);
    // Play each model once by itself the first time it is mostly on screen.
    if (!reduceMotion) {
      const auto = new IntersectionObserver(([e]) => { if (e.isIntersecting) { auto.disconnect(); setTimeout(() => btn.click(), 400); } }, { threshold: 0.6 });
      auto.observe(el);
    }
    const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    new ResizeObserver(resize).observe(canvas); resize();
    el.classList.add('is-live');
    const loop = () => { if (stage.visible && !document.hidden) { controls.update(); renderer.render(scene, camera); } requestAnimationFrame(loop); };
    loop();
  });
  return true;
}
