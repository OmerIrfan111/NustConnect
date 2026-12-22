import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * The NUSTConnect robot, built entirely in code (no model or image files).
 * Loaded with a dynamic import so three.js is never part of the main bundle.
 *
 * WebGL materials cannot read CSS, so the ceramic, joint and light colours live here. Brand colours come from tokens.css
 * through the `ringColours` option.
 */

/* One entry per section: camera distance / height, look-at height, body yaw, head yaw / pitch / roll. */
const STATES = [
  { cz: 11.6, cy: 1.1, ty: 0.55, ry: -0.42, hy: -0.6, hx: 0.16, hz: 0.22 },
  { cz: 6.9, cy: 1.95, ty: 1.72, ry: -0.2, hy: -0.06, hx: 0.04, hz: 0 },
];
const FACE_SWITCH_AT = 1.55;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Smoothing that looks the same at 60 Hz and 144 Hz. `k` is the fraction covered per 60 Hz frame. */
const damp = (k, dt) => 1 - (1 - k) ** (dt * 60);

function ringTexture(colours) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const gradient = g.createConicGradient(-Math.PI * 0.08, 256, 256);
  colours.forEach((colour, i) => gradient.addColorStop(i / colours.length, colour));
  gradient.addColorStop(1, colours[0]);
  g.fillStyle = gradient;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Remaps UVs to the shape's bounds so a texture covers it exactly once. */
function fitUvs(geometry, w, h) {
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) + w / 2) / w, (position.getY(i) + h / 2) / h);
  }
  return geometry;
}

function frameGeometry([ow, oh, or], [iw, ih, ir], depth, bevel) {
  const s = roundedRect(ow, oh, or);
  s.holes.push(roundedRect(iw, ih, ir));
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 14,
  });
  return fitUvs(g, ow, oh);
}
const plateGeometry = (w, h, r) => fitUvs(new THREE.ShapeGeometry(roundedRect(w, h, r), 16), w, h);

/** The face screen: two blinking eyes, or a number while the "How it works" section is on screen. */
function createFace() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  let content = '';
  let alpha = 1;
  let blink = 1;

  const draw = () => {
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 512);
    g.globalAlpha = alpha;
    g.fillStyle = '#fff';
    g.shadowColor = 'rgba(255,255,255,.8)';
    g.shadowBlur = 18;
    if (content) {
      g.font = '500 330px "Schibsted Grotesk", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(content, 256, 272);
    } else {
      for (const [x, y] of [
        [196, 262],
        [316, 252],
      ]) {
        g.beginPath();
        g.ellipse(x, y, 30, 38 * blink, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    texture.needsUpdate = true;
  };
  draw();

  return {
    texture,
    show(next, instant) {
      if (next === content) return;
      content = next;
      alpha = instant ? 1 : 0;
      draw();
    },
    setBlink(v) {
      if (v === blink || content) return;
      blink = v;
      draw();
    },
    step(dt) {
      if (alpha >= 1) return;
      alpha = Math.min(1, alpha + 0.05 * dt * 60);
      draw();
    },
  };
}

function createRobot(face, ringColours) {
  const ceramic = (color, roughness) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.9,
    });
  const shell = ceramic(0xeeebe6, 0.38);
  const shellLight = ceramic(0xf8f6f2, 0.34);
  const dark = new THREE.MeshStandardMaterial({
    color: 0x1b1b1f,
    roughness: 0.55,
    metalness: 0.3,
    envMapIntensity: 0.9,
  });
  const darker = new THREE.MeshStandardMaterial({ color: 0x0f0f12, roughness: 0.8, envMapIntensity: 0.9 });
  const ringMap = ringTexture(ringColours);
  const ringMaterial = new THREE.MeshPhysicalMaterial({
    map: ringMap,
    emissive: 0xffffff,
    emissiveMap: ringMap,
    emissiveIntensity: 0.22,
    roughness: 0.5,
    clearcoat: 0.35,
    clearcoatRoughness: 0.35,
  });
  const screenMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x050507,
    roughness: 0.12,
    metalness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: 0xffffff,
    emissiveMap: face.texture,
    emissiveIntensity: 1.6,
  });

  const add = (parent, geometry, material, [x, y, z] = [0, 0, 0], rotation) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    if (rotation) m.rotation.set(...rotation);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (parent, [w, h, d], r, material, position) =>
    add(parent, new RoundedBoxGeometry(w, h, d, 5, r), material, position);
  const ball = (parent, r, material, position) => add(parent, new THREE.SphereGeometry(r, 24, 18), material, position);

  const robot = new THREE.Group();

  /* head */
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.78;
  robot.add(headPivot);
  const head = new THREE.Group();
  head.position.y = 0.78;
  headPivot.add(head);
  box(head, [1.5, 1.42, 1.3], 0.2, shell);
  box(head, [1.28, 1.14, 0.9], 0.1, dark, [0.02, 0.1, -0.36]);
  const chip = new THREE.BoxGeometry(1, 0.03, 0.02);
  for (let i = 0; i < 26; i++) {
    const width = 0.04 + Math.random() * 0.12;
    const x = () => -0.55 + Math.random() * 1.1;
    add(head, chip, darker, [x(), 0.2 + Math.random() * 0.48, -0.82]).scale.x = width;
    add(head, chip, darker, [x(), 0.68, -0.2 - Math.random() * 0.55], [-Math.PI / 2, 0, 0]).scale.x = width;
  }
  add(head, frameGeometry([1.5, 1.44, 0.3], [1.08, 1.02, 0.2], 0.1, 0.03), ringMaterial, [0, 0, 0.6]);
  add(head, frameGeometry([1.1, 1.04, 0.2], [0.86, 0.8, 0.14], 0.08, 0.025), shellLight, [0, 0, 0.62]);
  add(head, plateGeometry(0.92, 0.86, 0.15), darker, [0, 0, 0.655]);
  const screen = add(head, plateGeometry(0.9, 0.84, 0.14), screenMaterial, [0, 0, 0.66]);
  screen.castShadow = screen.receiveShadow = false;
  const sideways = [0, 0, Math.PI / 2];
  for (const side of [-1, 1]) {
    add(head, new THREE.CylinderGeometry(0.22, 0.22, 0.14, 40), shell, [side * 0.78, -0.02, -0.12], sideways);
    add(head, new THREE.CylinderGeometry(0.14, 0.14, 0.06, 32), shellLight, [side * 0.87, -0.02, -0.12], sideways);
  }
  add(
    head,
    new THREE.TorusGeometry(0.17, 0.022, 10, 30, Math.PI * 1.1),
    dark,
    [0.8, -0.32, -0.12],
    [0, Math.PI / 2, Math.PI * 0.35],
  );

  /* neck and torso */
  add(robot, new THREE.CylinderGeometry(0.2, 0.24, 0.3, 24), dark, [0, 0.62, 0]);
  box(robot, [1.22, 1.12, 0.92], 0.24, shell);
  box(robot, [1, 0.14, 0.7], 0.06, shellLight, [0, 0.56, 0]);
  [-0.09, 0, 0.09].forEach((x, i) => {
    const colour = ringColours[(i * 2) % ringColours.length];
    const led = new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 1.6 });
    ball(robot, 0.035, led, [x, 0.3, 0.465]).castShadow = false;
  });
  for (const x of [-0.24, 0.24]) {
    box(robot, [0.22, 0.34, 0.06], 0.03, darker, [x, -0.17, 0.44]);
    add(robot, new THREE.TorusGeometry(0.07, 0.022, 8, 20, Math.PI), dark, [x, -0.06, 0.47]);
  }
  box(robot, [0.9, 0.22, 0.7], 0.08, dark, [0, -0.62, 0]);

  /* arms */
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.66, 0.3, 0);
    shoulder.rotation.z = side * 0.16;
    robot.add(shoulder);
    ball(shoulder, 0.2, dark);
    box(shoulder, [0.3, 0.58, 0.32], 0.1, shell, [side * 0.1, -0.36, 0]);
    ball(shoulder, 0.13, dark, [side * 0.12, -0.68, 0]);
    const forearm = new THREE.Group();
    forearm.position.set(side * 0.12, -0.68, 0);
    forearm.rotation.x = -0.35;
    shoulder.add(forearm);
    box(forearm, [0.32, 0.44, 0.34], 0.1, shellLight, [side * 0.04, -0.28, 0.05]);
    box(forearm, [0.1, 0.2, 0.12], 0.04, shellLight, [side * -0.1, -0.48, 0.12]);
    return { shoulder, forearm, side };
  });

  /* legs and pedestal */
  for (const side of [-1, 1]) {
    ball(robot, 0.12, dark, [side * 0.26, -0.76, 0]);
    box(robot, [0.3, 0.34, 0.3], 0.09, shell, [side * 0.26, -0.98, 0]);
    add(robot, new THREE.CylinderGeometry(0.09, 0.09, 0.1, 16), dark, [side * 0.26, -1.18, 0]);
    box(robot, [0.36, 0.2, 0.5], 0.08, shellLight, [side * 0.27, -1.32, 0.06]);
  }
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a2928, roughness: 0.9, envMapIntensity: 0.9 });
  add(robot, new THREE.BoxGeometry(1.7, 1.6, 1.7), stone, [0, -2.22, 0]).castShadow = false;

  return { robot, headPivot, arms };
}

/** Lets the browser paint and handle input between two heavy steps. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xd9d2c8, 0.7));
  const key = new THREE.DirectionalLight(0xfff3e6, 1.7);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3 });
  key.shadow.bias = -0.0005;
  key.shadow.radius = 6;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff0e6, 1.2);
  rim.position.set(4, 2, -4);
  scene.add(rim);
  const fill = new THREE.PointLight(0xffc9a0, 2.2, 6);
  fill.position.set(-3.2, 1.2, 0.6);
  scene.add(fill);
}

/**
 * Starts the scene on `canvas`.
 * @param {() => number} getProgress  0 = intro, 1 = services, 2 = steps, fractions in between while scrolling
 * @param {string[]} ringColours      gradient stops for the face ring and chest lights
 * @param {'left' | 'right'} facing    which way the standing robot looks
 * @param {boolean} reducedMotion     no idle, pointer or camera movement: each section just shows its own pose
 * @param {() => boolean} isCancelled  checked between steps, so leaving the page early stops the work
 * @returns {Promise<null | { setNumber(n: string): void, setEyesClosed(closed: boolean): void, dispose(): void }>}
 */
export async function createRobotScene(
  canvas,
  { getProgress, ringColours, facing = 'left', reducedMotion = false, isCancelled = () => false },
) {
  const turn = facing === 'right' ? -1 : 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // reading shader logs stalls the page
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  await breathe();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  pmrem.dispose();
  addLights(scene);
  await breathe();

  const face = createFace();
  const { robot, headPivot, arms } = createRobot(face, ringColours);
  scene.add(robot);
  await breathe();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  let zoomOut = 1;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    zoomOut = w / h < 1.1 ? 1.25 : 1; // narrow boxes need more distance to fit the arms
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const onPointer = (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  if (!reducedMotion) window.addEventListener('pointermove', onPointer, { passive: true });

  let number = '1';
  let eyesClosed = false;
  let progress = getProgress();
  let elapsed = 0;
  let last = performance.now();
  let nextBlink = 2;
  let raf = 0;

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!reducedMotion) elapsed += dt;
    const t = elapsed;

    const target = getProgress();
    progress = reducedMotion ? Math.round(target) : progress + (target - progress) * damp(0.08, dt);
    pointer.sx += (pointer.x - pointer.sx) * damp(0.06, dt);
    pointer.sy += (pointer.y - pointer.sy) * damp(0.06, dt);

    const mix = easeInOut(clamp(progress, 0, 1));
    const at = (key) => lerp(STATES[0][key], STATES[1][key], mix);

    camera.position.set(pointer.sx * 0.25, at('cy') - pointer.sy * 0.1, at('cz') * zoomOut);
    camera.lookAt(0, at('ty'), 0);
    robot.position.y = Math.sin(t * 1.4) * 0.02;
    robot.rotation.y = at('ry') * turn + pointer.sx * 0.12;
    headPivot.rotation.set(
      at('hx') + pointer.sy * 0.18 + Math.sin(t * 0.9) * 0.02,
      at('hy') * turn + pointer.sx * 0.45,
      at('hz') * turn + Math.sin(t * 0.7) * 0.02,
    );
    for (const { shoulder, forearm, side } of arms) {
      shoulder.rotation.x = Math.sin(t * 1.4 + side) * 0.05;
      forearm.rotation.x = -0.35 + Math.sin(t * 1.4 + side) * 0.06;
    }

    face.show(progress > FACE_SWITCH_AT ? number : '', reducedMotion);
    face.step(dt);
    if (eyesClosed) {
      face.setBlink(0.08);
      nextBlink = t;
    } else if (t > nextBlink) {
      const k = (t - nextBlink) / 0.18;
      face.setBlink(k < 1 ? Math.abs(1 - 2 * k) * 0.9 + 0.1 : 1);
      if (k >= 1) nextBlink = t + 2.5 + Math.random() * 3;
    }
    renderer.render(scene, camera);
  };

  const scene3d = {
    setNumber(n) {
      number = n;
    },
    setEyesClosed(closed) {
      eyesClosed = closed;
      if (!closed) face.setBlink(1);
    },
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('pointermove', onPointer);
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) {
          o.material.map?.dispose();
          o.material.dispose();
        }
        o.shadow?.map?.dispose();
      });
      face.texture.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };

  // Compile the shaders before the first frame, one material at a time: all at once froze slow phones for seconds.
  const samples = new Map();
  scene.traverse((o) => o.material && samples.set(o.material, o));
  for (const mesh of samples.values()) {
    if (isCancelled()) break;
    await renderer.compileAsync(mesh, camera, scene);
  }
  if (isCancelled()) {
    scene3d.dispose();
    return null;
  }
  last = performance.now();
  raf = requestAnimationFrame(frame);
  return scene3d;
}
