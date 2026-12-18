/**
 * The opening scene: a lake where the visitor skips a rock.
 * A phone's tilt, or the mouse standing in for it, sets the aim; a tap throws.
 * Adapted from the DropMotion website's opening scene. setLake() repaints the sky,
 * water and shore in the colours of one of the game's six lakes.
 */
import * as THREE from '../vendor/three.module.js';
import { orientationToQuaternion, requestMotionPermission, clamp, normalize01 } from './tilt.js?v=20261218b';
import { skipPath } from './skip-path.js?v=20261218b';
import { makePhone, phoneScreenTexture, seededRandom } from './models.js?v=20261218b';

const ACCENT = '#ffb347';
const SUN_DIRECTION = new THREE.Vector3(0.42, 0.075, -1).normalize();

/** Colours taken from each lake's in-game look. stars is how bright the stars are, 0 by day. */
export const LAKES = {
  'georgian-bay': { top: '#1d1f5c', middle: '#7a4f9e', horizon: '#f2a06a', sun: '#ffb070', deep: '#3a2a5e', shallow: '#6b4f8c', far: '#c98a9a', fog: '#8f6a95', hemi: '#c4b6ff', ground: '#2a1a30', sunLight: '#ffc48a', rock: '#4a3a62', tree: '#1d3326', stars: 0.35 },
  kluane: { top: '#041018', middle: '#103f3c', horizon: '#38d08f', sun: '#7dffbd', deep: '#06221e', shallow: '#0d3b33', far: '#1d5f4c', fog: '#123029', hemi: '#8fe8c4', ground: '#071512', sunLight: '#9fffd0', rock: '#1f3b3c', tree: '#0c1f1c', stars: 0.9 },
  'lake-annette': { top: '#4f86c9', middle: '#9cc0e3', horizon: '#e4edf2', sun: '#fff1cc', deep: '#2b6f77', shallow: '#4f9ba0', far: '#a9c8cf', fog: '#b9cdd6', hemi: '#e6f0ff', ground: '#3a4a40', sunLight: '#fff2d6', rock: '#7c8790', tree: '#1f4a2e', stars: 0 },
  'lake-louise': { top: '#2f73cc', middle: '#86b6e8', horizon: '#dcedf3', sun: '#fff4d8', deep: '#169a98', shallow: '#3ccbc2', far: '#8fd4d1', fog: '#a9d1da', hemi: '#e9f4ff', ground: '#304a3a', sunLight: '#fff4dc', rock: '#5f6a72', tree: '#1c4a2c', stars: 0 },
  tofino: { top: '#35214d', middle: '#cf5a6c', horizon: '#ffb25a', sun: '#ffd48a', deep: '#45263a', shallow: '#8a4a4c', far: '#ee9460', fog: '#bb6f62', hemi: '#ffc8a8', ground: '#2a1418', sunLight: '#ffc080', rock: '#3c2a34', tree: '#1e1a1e', stars: 0.1 },
  'upper-arrow-lake': { top: '#020815', middle: '#0b2452', horizon: '#3b7bc4', sun: '#a6d4ff', deep: '#04112a', shallow: '#0a2349', far: '#1f4a82', fog: '#0c1b38', hemi: '#8fb4ff', ground: '#050a16', sunLight: '#a6c8ff', rock: '#16233d', tree: '#050b16', stars: 1 },
};
const POINTS_PER_SECOND = 46;
const IDLE_THROW_SECONDS = 5;
const TRAIL_HALF_WIDTH = 0.045;
// The tilt range that maps onto the aim. Front-to-back tilt sets how hard, side tilt sets where.
const TILT_SOFT_DEG = 15;
const TILT_HARD_DEG = 70;
const TILT_SIDE_DEG = 32;

const SKY_VERTEX = `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const SKY_FRAGMENT = `
  uniform vec3 uTop; uniform vec3 uMiddle; uniform vec3 uHorizon; uniform vec3 uSunColour; uniform vec3 uSun;
  varying vec3 vDirection;
  void main() {
    float height = max(vDirection.y, 0.0);
    vec3 colour = mix(uHorizon, uMiddle, smoothstep(0.0, 0.2, height));
    colour = mix(colour, uTop, smoothstep(0.1, 0.62, height));
    float towardSun = max(dot(normalize(vDirection), uSun), 0.0);
    colour += uSunColour * (pow(towardSun, 900.0) * 3.0 + pow(towardSun, 28.0) * 0.5);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }`;
const WATER_VERTEX = `
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }`;
const WATER_FRAGMENT = `
  uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uHorizon; uniform vec3 uSunColour; uniform vec3 uSun;
  varying vec3 vWorld;
  void main() {
    float distance = length(vWorld.xz - cameraPosition.xz);
    float slow = sin(vWorld.x * 0.9 + uTime * 0.7) * sin(vWorld.z * 1.3 - uTime * 0.5) * 0.5 + 0.5;
    float fast = sin(vWorld.x * 3.7 - uTime * 1.4 + vWorld.z * 2.1) * 0.5 + 0.5;
    vec3 colour = mix(uShallow, uDeep, smoothstep(0.0, 26.0, distance));
    colour = mix(colour, uHorizon, pow(smoothstep(0.0, 260.0, distance), 1.4));
    colour += slow * fast * 0.045;
    // The sun's path on the water: a streak that runs from the camera toward the sun.
    float streakCentre = cameraPosition.x + uSun.x / -uSun.z * (cameraPosition.z - vWorld.z);
    float streak = exp(-pow((vWorld.x - streakCentre) / (1.5 + distance * 0.07), 2.0)) * smoothstep(6.0, 50.0, distance);
    colour += uSunColour * streak * (0.15 + 0.85 * slow * fast);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }`;

function makeMountain(random, x, z, height, radius) {
  const cone = new THREE.ConeGeometry(radius, height, 9, 5);
  const position = cone.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y > height / 2 - 0.01) continue; // leave the peak in place
    position.setX(i, position.getX(i) + (random() - 0.5) * radius * 0.16);
    position.setZ(i, position.getZ(i) + (random() - 0.5) * radius * 0.16);
    position.setY(i, y + (random() - 0.5) * height * 0.08);
  }
  const geometry = cone.toNonIndexed();
  const rock = new THREE.Color('#2a3357');
  const snow = new THREE.Color('#dfe6f5');
  const colours = [];
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    // One colour per triangle, chosen by how high the triangle sits.
    const mid = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / height + 0.5;
    const colour = mid > 0.6 + random() * 0.12 ? snow : rock;
    for (let k = 0; k < 3; k++) colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  mesh.position.set(x, height / 2 - 0.5, z);
  return mesh;
}

function makeTrees(random) {
  const count = 260;
  const trees = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.9, 3.4, 5),
    new THREE.MeshStandardMaterial({ color: '#16263a', flatShading: true, roughness: 1 }),
    count,
  );
  const place = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const side = i % 3;
    // Two thirds of the trees line the far shore, the rest run down the left and right shores.
    if (side === 0) place.position.set(-60 - random() * 40, 1.2, -30 - random() * 150);
    else if (side === 1) place.position.set(60 + random() * 40, 1.2, -30 - random() * 150);
    else place.position.set((random() - 0.5) * 260, 1.2, -185 - random() * 20);
    const size = 1.1 + random() * 1.6;
    place.scale.set(size, size * (0.9 + random() * 0.6), size);
    place.updateMatrix();
    trees.setMatrixAt(i, place.matrix);
  }
  return trees;
}

function makeStars(random) {
  const positions = [];
  for (let i = 0; i < 420; i++) {
    const angle = random() * Math.PI * 2;
    const height = 0.22 + random() * 0.78;
    const flat = Math.sqrt(1 - height * height);
    positions.push(Math.cos(angle) * flat * 1000, height * 1000, Math.sin(angle) * flat * 1000);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false }),
  );
}

/**
 * Starts the opening scene.
 * @param {{canvas: HTMLCanvasElement, section: HTMLElement, skips: HTMLElement, distance: HTMLElement,
 *          throwButton: HTMLElement, tiltButton: HTMLElement, hint: HTMLElement, stage?: HTMLElement}} elements
 */
export function startHero(elements) {
  const { canvas, section } = elements;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const random = seededRandom(7);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#7d6583', 60, 620);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2400);
  camera.position.set(0, 2.3, 7.5);
  camera.lookAt(0, 1.2, -14);
  scene.add(camera);

  const hemiLight = new THREE.HemisphereLight('#aab6ff', '#1a1420', 1.1);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight('#ffc48a', 2.4);
  sunLight.position.copy(SUN_DIRECTION).multiplyScalar(50).setY(14);
  scene.add(sunLight);

  const sunColour = new THREE.Color('#ffb070');
  const skyUniforms = {
    uTop: { value: new THREE.Color('#070f26') },
    uMiddle: { value: new THREE.Color('#3b3a7a') },
    uHorizon: { value: new THREE.Color('#f29a6b') },
    uSunColour: { value: sunColour },
    uSun: { value: SUN_DIRECTION },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1100, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: skyUniforms,
    }),
  );
  const waterUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color('#062a40') },
    uShallow: { value: new THREE.Color('#0d5566') },
    uHorizon: { value: new THREE.Color('#b9817c') },
    uSunColour: { value: sunColour },
    uSun: { value: SUN_DIRECTION },
  };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, uniforms: waterUniforms }),
  );
  water.rotation.x = -Math.PI / 2;
  const stars = makeStars(random);
  const trees = makeTrees(random);
  const mountains = [];
  scene.add(sky, water, stars, trees);
  [
    [-190, -300, 58, 74],
    [-105, -330, 84, 92],
    [-20, -360, 104, 112],
    [78, -335, 80, 96],
    [165, -300, 62, 80],
    [250, -290, 46, 70],
    [-270, -290, 44, 70],
  ].forEach(([x, z, height, radius]) => {
    const mountain = makeMountain(random, x, z, height, radius);
    mountains.push(mountain);
    scene.add(mountain);
  });

  /** Repaints the scene in one lake's colours. The rock, the aim and the trail stay as they are. */
  function setLake(name) {
    const lake = LAKES[name];
    if (!lake) return;
    skyUniforms.uTop.value.set(lake.top);
    skyUniforms.uMiddle.value.set(lake.middle);
    skyUniforms.uHorizon.value.set(lake.horizon);
    sunColour.set(lake.sun);
    waterUniforms.uDeep.value.set(lake.deep);
    waterUniforms.uShallow.value.set(lake.shallow);
    waterUniforms.uHorizon.value.set(lake.far);
    scene.fog.color.set(lake.fog);
    hemiLight.color.set(lake.hemi);
    hemiLight.groundColor.set(lake.ground);
    sunLight.color.set(lake.sunLight);
    // Mountain triangles keep their snow and rock pattern; the material colour tints them.
    const tint = new THREE.Color(lake.rock).lerp(new THREE.Color('#ffffff'), 0.35);
    mountains.forEach((mountain) => mountain.material.color.copy(tint).multiplyScalar(1.6));
    trees.material.color.set(lake.tree);
    stars.material.opacity = 0.7 * lake.stars;
    stars.visible = lake.stars > 0;
  }

  // The rock, the line it leaves, the aim line and the rings it makes on the water.
  const rock = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#aab2bd', flatShading: true, roughness: 0.8 }),
  );
  rock.scale.y = 0.36;
  const trail = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
  const aimLine = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ color: '#7fd6ff', size: 5, sizeAttenuation: false, transparent: true, opacity: 0.9 }),
  );
  trail.frustumCulled = false;
  aimLine.frustumCulled = false;
  const ringGeometry = new THREE.RingGeometry(0.9, 1, 48);
  const rings = Array.from({ length: 16 }, () => {
    const ring = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({ color: '#bfeaff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.userData.age = Infinity;
    return ring;
  });
  scene.add(rock, trail, aimLine, ...rings);

  // The phone rides with the camera. Its parent turns the phone's axes into the scene's
  // axes (phone z, out of the screen, becomes up), so the sensor quaternion applies unchanged.
  const phoneAxes = new THREE.Group();
  phoneAxes.rotation.x = -Math.PI / 2;
  const phone = makePhone(phoneScreenTexture(ACCENT));
  phoneAxes.add(phone);
  camera.add(phoneAxes);

  const aim = { power: 0.6, yawDeg: 0, beta: 45, gamma: 0 };
  let flight = null; // { path, startedAt }
  let nextRing = 0;
  let lastInput = -Infinity;
  let usingTilt = false;
  let visible = true;

  /** Shows the aim as a row of dots. A geometry cannot grow, so the old one is thrown away. */
  function setAimDots(points) {
    aimLine.geometry.dispose();
    aimLine.geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(p.x, p.y + 0.02, p.z)));
  }

  /** Builds the rock's trail as a flat ribbon, two corners per path point, so it has real width. */
  function setTrail(points) {
    const positions = [];
    const indexes = [];
    points.forEach((p, i) => {
      const next = points[Math.min(i + 1, points.length - 1)];
      const previous = points[Math.max(i - 1, 0)];
      const length = Math.hypot(next.x - previous.x, next.z - previous.z) || 1;
      const sideX = (-(next.z - previous.z) / length) * TRAIL_HALF_WIDTH;
      const sideZ = ((next.x - previous.x) / length) * TRAIL_HALF_WIDTH;
      positions.push(p.x - sideX, p.y + 0.03, p.z - sideZ, p.x + sideX, p.y + 0.03, p.z + sideZ);
      if (i > 0) indexes.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    trail.geometry.dispose();
    trail.geometry = new THREE.BufferGeometry();
    trail.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    trail.geometry.setIndex(indexes);
  }

  function setAim(betaDeg, gammaDeg) {
    aim.beta = clamp(betaDeg, 0, 90);
    aim.gamma = clamp(gammaDeg, -60, 60);
    aim.power = normalize01(aim.beta, TILT_SOFT_DEG, TILT_HARD_DEG);
    aim.yawDeg = clamp(aim.gamma, -TILT_SIDE_DEG, TILT_SIDE_DEG) * 0.8;
    const preview = skipPath(aim.power, aim.yawDeg);
    const shown = preview.points.slice(0, preview.bounceIndexes[Math.min(1, preview.skips - 1)] + 1);
    setAimDots(shown.filter((_, i) => i % 2 === 0));
  }

  function throwRock() {
    const path = skipPath(aim.power, aim.yawDeg);
    setTrail(path.points);
    trail.geometry.setDrawRange(0, 0);
    trail.material.opacity = 1;
    flight = { path, startedAt: performance.now(), bouncesShown: 0 };
    elements.skips.textContent = '0';
    elements.distance.textContent = '0';
  }

  function splash(point, strength) {
    const ring = rings[nextRing++ % rings.length];
    ring.position.set(point.x, 0.03, point.z);
    ring.userData.age = 0;
    ring.userData.strength = strength;
  }

  function resize() {
    const width = section.clientWidth;
    const height = section.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const wide = camera.aspect > 1.15;
    // On a wide screen the lake moves right, so the throw clears the headline on the left.
    if (wide) camera.setViewOffset(width, height, -width * 0.17, 0, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2.4;
    const halfWidth = halfHeight * camera.aspect;
    // The view offset above moves everything right by 0.34 half-widths, the phone included.
    phoneAxes.position.set(wide ? halfWidth * (0.8 - 0.34) : halfWidth * 0.6, -halfHeight * (wide ? 0.12 : 0.3), -2.4);
    phoneAxes.scale.setScalar(wide ? 0.4 : 0.26);
    // On a phone the page stacks the words, an open stretch of lake and the controls.
    // The 3D phone sits in that open stretch, so it never covers the text or the buttons.
    const stage = elements.stage;
    if (!wide && stage && stage.offsetHeight > 0) {
      const box = section.getBoundingClientRect();
      const area = stage.getBoundingClientRect();
      const middle = (area.top + area.height / 2 - box.top) / height;
      const share = area.height / height;
      phoneAxes.position.set(halfWidth * 0.55, halfHeight * (1 - 2 * middle), -2.4);
      phoneAxes.scale.setScalar(Math.min(0.3, (share * 2 * halfHeight * 0.72) / 1.64));
    }
  }

  let lastFrame = performance.now();
  function frame() {
    if (!visible) return;
    requestAnimationFrame(frame);
    const now = performance.now();
    const delta = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    waterUniforms.uTime.value += delta;

    // The same function the controller page uses turns the tilt into a rotation.
    const q = orientationToQuaternion(0, aim.beta, aim.gamma);
    phone.quaternion.slerp(new THREE.Quaternion(q.x, q.y, q.z, q.w), 1 - Math.exp(-delta * 12));

    if (flight) {
      const { path } = flight;
      const index = Math.min(path.points.length - 1, Math.floor(((now - flight.startedAt) / 1000) * POINTS_PER_SECOND));
      const point = path.points[index];
      rock.position.set(point.x, point.y + 0.06, point.z);
      rock.rotation.y += delta * 14;
      rock.visible = true;
      trail.geometry.setDrawRange(0, index * 6);
      while (flight.bouncesShown < path.skips && path.bounceIndexes[flight.bouncesShown] <= index) {
        splash(path.points[path.bounceIndexes[flight.bouncesShown]], 1 - flight.bouncesShown / (path.skips + 2));
        flight.bouncesShown++;
        elements.skips.textContent = String(flight.bouncesShown);
      }
      elements.distance.textContent = String(Math.round(Math.hypot(point.x, point.z)));
      if (index === path.points.length - 1) {
        rock.visible = false;
        flight = null;
        lastInput = Math.max(lastInput, now - (IDLE_THROW_SECONDS - 2.5) * 1000);
      }
    } else {
      trail.material.opacity = Math.max(0, trail.material.opacity - delta * 0.5);
      const idleFor = (now - lastInput) / 1000;
      if (!reducedMotion && idleFor > IDLE_THROW_SECONDS) {
        // Nobody is steering, so the scene throws for itself with a new aim each time.
        setAim(34 + Math.random() * 34, (Math.random() - 0.5) * 40);
        throwRock();
        lastInput = now;
      }
    }
    for (const ring of rings) {
      ring.userData.age += delta;
      const life = ring.userData.age / 1.8;
      ring.visible = life < 1;
      ring.scale.setScalar(0.25 + life * 2.6 * (0.5 + ring.userData.strength * 0.7));
      ring.material.opacity = Math.max(0, (1 - life) * 0.85);
    }
    renderer.render(scene, camera);
  }

  function onPointerMove(event) {
    if (usingTilt) return;
    const box = section.getBoundingClientRect();
    const across = (event.clientX - box.left) / box.width;
    const down = (event.clientY - box.top) / box.height;
    // The mouse stands in for the phone: higher on the screen is a steeper tilt.
    setAim(TILT_SOFT_DEG + (1 - down) * (TILT_HARD_DEG - TILT_SOFT_DEG) * 1.15, (across - 0.5) * 2 * TILT_SIDE_DEG * 1.3);
    lastInput = performance.now();
  }
  function onThrow() {
    lastInput = performance.now();
    throwRock();
  }
  function onTilt(event) {
    if (event.beta === null || event.gamma === null) return;
    setAim(event.beta, event.gamma);
    lastInput = performance.now();
  }
  async function enableTilt() {
    const permission = await requestMotionPermission();
    if (!permission.granted) {
      elements.hint.textContent = 'Motion was not allowed, so drag to aim instead.';
      console.warn('Rock Skipping site: motion permission was not granted', permission.error ?? '');
      return;
    }
    usingTilt = true;
    addEventListener('deviceorientation', onTilt);
    elements.tiltButton.hidden = true;
    elements.hint.textContent = 'Tilt to aim, then tap Throw.';
  }

  section.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('click', onThrow);
  elements.throwButton.addEventListener('click', onThrow);
  elements.tiltButton.addEventListener('click', enableTilt);
  // The tilt button is only offered where there is a tilt sensor to read: touch devices.
  elements.tiltButton.hidden = !(matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window);
  // A touch screen has no mouse to aim with, so say what a tap does instead.
  if (matchMedia('(pointer: coarse)').matches) elements.hint.textContent = 'Tap the lake or Throw to skip a stone.';
  addEventListener('resize', resize);
  // The opening section grows with its text on a phone, so follow its size, not only the window's.
  if ('ResizeObserver' in window) new ResizeObserver(() => resize()).observe(section);
  new IntersectionObserver(([entry]) => {
    const wasVisible = visible;
    visible = entry.isIntersecting;
    if (visible && !wasVisible) requestAnimationFrame(frame);
  }).observe(section);

  resize();
  setAim(52, -6);
  throwRock();
  requestAnimationFrame(frame);
  return { setLake };
}
