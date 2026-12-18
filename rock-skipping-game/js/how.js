/**
 * The how-it-works scene: a phone, the player's PC and the game on a TV.
 * Scrolling moves the camera from one to the next; the cloud server fades out first.
 */
import * as THREE from '../vendor/three.module.js';
import { orientationToQuaternion, clamp } from './tilt.js?v=20261218b';
import { makePhone, phoneScreenTexture, makeLabel } from './models.js?v=20261218b';

const PHONE_X = -5.5;
const PC_X = 0;
const TV_X = 5.5;
const PLAYER_COLOUR = '#ffb347';
const LINK_COLOUR = '#7fd6ff';
const HALF_FOV_TAN = Math.tan(THREE.MathUtils.degToRad(20));

// One camera stop per caption card: [what to look at, how much width must fit, closest distance].
const STOPS = [
  { target: new THREE.Vector3(0, 3.2, 0), halfWidth: 9, minDistance: 21, height: 4.2 },
  { target: new THREE.Vector3(PHONE_X, 1.9, 0), halfWidth: 2.4, minDistance: 9, height: 2.3 },
  { target: new THREE.Vector3(PC_X, 1.9, 0), halfWidth: 2.8, minDistance: 10, height: 2.5 },
  { target: new THREE.Vector3(TV_X, 2.3, 0), halfWidth: 3.3, minDistance: 11.5, height: 2.6 },
];

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function makeCloud() {
  const cloud = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: '#c9d6ea', flatShading: true, transparent: true, roughness: 1 });
  [
    [0, 0, 0, 1],
    [-0.95, -0.15, 0, 0.72],
    [0.95, -0.2, 0, 0.68],
    [0.4, 0.45, 0.1, 0.7],
    [-0.4, 0.35, -0.1, 0.6],
  ].forEach(([x, y, z, r]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), material);
    puff.position.set(x, y, z);
    cloud.add(puff);
  });
  cloud.userData.material = material;
  return cloud;
}

function makeDashedLink(from, to, colour) {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([from, to]),
    new THREE.LineDashedMaterial({ color: colour, dashSize: 0.2, gapSize: 0.16, transparent: true }),
  );
  line.computeLineDistances();
  return line;
}

/**
 * Starts the how-it-works scene.
 * @param {{canvas: HTMLCanvasElement, section: HTMLElement, cards: HTMLElement[]}} elements
 */
export function startHow(elements) {
  const { canvas, section, cards } = elements;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#07111f', 18, 60);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight('#a8c8ff', '#0a1420', 1.5));
  const key = new THREE.DirectionalLight('#ffe2b8', 2);
  key.position.set(-4, 8, 6);
  scene.add(key);

  const floor = new THREE.GridHelper(60, 60, '#1c3552', '#12263d');
  scene.add(floor);

  // The phone, tilting the way a player's hand does.
  const phoneAxes = new THREE.Group();
  phoneAxes.rotation.x = -Math.PI / 2;
  phoneAxes.position.set(PHONE_X, 1.5, 0);
  const phone = makePhone(phoneScreenTexture(PLAYER_COLOUR, 'DropMotion'));
  phoneAxes.add(phone);

  // The PC, with rings for the Wi-Fi network it makes.
  const pc = new THREE.Group();
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.9, 1.7),
    new THREE.MeshStandardMaterial({ color: '#2a3d59', roughness: 0.6, metalness: 0.2 }),
  );
  tower.position.y = 0.95;
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.04), new THREE.MeshBasicMaterial({ color: LINK_COLOUR }));
  strip.position.set(0.3, 1, 0.86);
  pc.add(tower, strip);
  pc.position.x = PC_X;
  const wifiRings = [0, 1, 2].map((i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.018, 6, 64),
      new THREE.MeshBasicMaterial({ color: LINK_COLOUR, transparent: true }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(PC_X, 2.05, 0);
    ring.userData.offset = i / 3;
    return ring;
  });

  // The TV. The block on it copies the phone's rotation: that is the whole product.
  const tv = new THREE.Group();
  const tvFrame = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 2.7, 0.14),
    new THREE.MeshStandardMaterial({ color: '#0d1219', roughness: 0.4 }),
  );
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5), new THREE.MeshBasicMaterial({ color: '#0e3a52' }));
  screen.position.z = 0.08;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: '#0d1219' }));
  stand.position.y = -1.55;
  tv.add(tvFrame, screen, stand);
  tv.position.set(TV_X, 1.9, 0);
  const blockAxes = new THREE.Group();
  blockAxes.rotation.x = -Math.PI / 2;
  blockAxes.position.set(TV_X, 1.9, 0.75);
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 1.2, 0.2),
    new THREE.MeshStandardMaterial({ color: PLAYER_COLOUR, flatShading: true, roughness: 0.5 }),
  );
  blockAxes.add(block);

  // The link the readings travel along, and the dots that travel it.
  const phoneToPc = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(PHONE_X + 0.6, 1.6, 0),
    new THREE.Vector3(-2.7, 3, 0),
    new THREE.Vector3(PC_X - 0.5, 1.6, 0),
  );
  const pcToTv = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(PC_X + 0.5, 1.2, 0),
    new THREE.Vector3(2.1, 0.5, 0.6),
    new THREE.Vector3(TV_X - 2.2, 1.2, 0.2),
  );
  const links = [phoneToPc, pcToTv].map(
    (curve) =>
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)),
        new THREE.LineBasicMaterial({ color: LINK_COLOUR, transparent: true, opacity: 0.35 }),
      ),
  );
  const dotGeometry = new THREE.SphereGeometry(0.07, 10, 8);
  const dots = Array.from({ length: 10 }, (_, i) => {
    const dot = new THREE.Mesh(dotGeometry, new THREE.MeshBasicMaterial({ color: PLAYER_COLOUR }));
    dot.userData.curve = i % 2 ? pcToTv : phoneToPc;
    dot.userData.offset = i / 10;
    return dot;
  });

  // The cloud server other systems need, with the detour the readings would take through it.
  const cloud = makeCloud();
  cloud.position.set(0, 5.6, -1);
  const cloudLabel = makeLabel('A hosted server', '#c9d6ea');
  cloudLabel.position.set(0, 7.1, -1);
  const detours = [
    makeDashedLink(new THREE.Vector3(PHONE_X, 2.5, 0), new THREE.Vector3(-1, 5.2, -1), '#c9d6ea'),
    makeDashedLink(new THREE.Vector3(1, 5.2, -1), new THREE.Vector3(TV_X, 3.4, 0), '#c9d6ea'),
  ];

  const labels = [
    ["A guest's phone", PHONE_X, 3],
    ['The PC', PC_X, 3.2],
    ['The game on the TV', TV_X, 3.75],
  ].map(([text, x, y]) => {
    const label = makeLabel(text);
    label.position.set(x, y, 0);
    return label;
  });

  scene.add(phoneAxes, pc, ...wifiRings, tv, blockAxes, ...links, ...dots, cloud, cloudLabel, ...detours, ...labels);

  let visible = false;
  const lookAt = new THREE.Vector3();
  const stopPosition = (stop) => {
    const distance = Math.max(stop.minDistance, stop.halfWidth / (HALF_FOV_TAN * camera.aspect));
    return new THREE.Vector3(stop.target.x, stop.height + distance * 0.06, distance);
  };

  function resize() {
    const box = canvas.parentElement;
    renderer.setSize(box.clientWidth, box.clientHeight, false);
    camera.aspect = box.clientWidth / box.clientHeight;
    camera.updateProjectionMatrix();
  }

  function frame(timeMs) {
    if (!visible) return;
    requestAnimationFrame(frame);
    const time = timeMs / 1000;
    const box = section.getBoundingClientRect();
    const progress = clamp(-box.top / Math.max(1, box.height - innerHeight), 0, 1);

    // progress 0..1 runs through the stops; each card owns an equal share of the scroll.
    const along = clamp(progress * STOPS.length - 0.5, 0, STOPS.length - 1);
    const from = Math.min(STOPS.length - 2, Math.floor(along));
    const blend = smooth(along - from);
    camera.position.lerpVectors(stopPosition(STOPS[from]), stopPosition(STOPS[from + 1]), blend);
    lookAt.lerpVectors(STOPS[from].target, STOPS[from + 1].target, blend);
    camera.lookAt(lookAt);
    // The camera stands further back on a narrow screen, so the fog starts behind the objects, wherever it is.
    scene.fog.near = camera.position.z + 4;
    scene.fog.far = camera.position.z + 45;
    const active = Math.min(STOPS.length - 1, Math.floor(progress * STOPS.length));
    cards.forEach((card, i) => card.classList.toggle('is-active', i === active));

    // The hosted server leaves the picture during the first card.
    const cloudOpacity = 1 - smooth(clamp((progress - 0.06) / 0.2, 0, 1));
    cloud.userData.material.opacity = cloudOpacity;
    cloud.position.y = 5.6 + (1 - cloudOpacity) * 2.5;
    cloud.visible = cloudLabel.visible = cloudOpacity > 0.01;
    cloudLabel.material.opacity = cloudOpacity;
    cloudLabel.position.y = cloud.position.y + 1.5;
    detours.forEach((line) => {
      line.material.opacity = cloudOpacity * 0.8;
      line.visible = cloudOpacity > 0.01;
    });

    // The phone tilts; the block on the TV gets the same rotation from the same maths.
    const q = orientationToQuaternion(0, 62 + Math.sin(time * 1.3) * 26, Math.sin(time * 0.9) * 34);
    phone.quaternion.set(q.x, q.y, q.z, q.w);
    block.quaternion.copy(phone.quaternion);

    for (const ring of wifiRings) {
      const life = (time * 0.4 + ring.userData.offset) % 1;
      ring.scale.setScalar(0.4 + life * 2.6);
      ring.material.opacity = (1 - life) * 0.6;
    }
    for (const dot of dots) {
      dot.position.copy(dot.userData.curve.getPoint((time * 0.5 + dot.userData.offset) % 1));
    }
    renderer.render(scene, camera);
  }

  addEventListener('resize', resize);
  new IntersectionObserver(([entry]) => {
    const wasVisible = visible;
    visible = entry.isIntersecting;
    if (visible && !wasVisible) requestAnimationFrame(frame);
  }).observe(section);
  resize();
}
