/** Shared 3D parts for the two scenes: a phone, a text label and a seeded random number source. */
import * as THREE from '../vendor/three.module.js';

/** Repeatable random numbers, so the mountains and trees are the same on every visit. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draws on a canvas and returns it as a texture. */
export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * A phone built in the phone's own axes (x across the screen, y up the screen, z out of
 * the screen), so a quaternion from controller/js/sensors.js can be applied to it as is.
 */
export function makePhone(screenTexture) {
  const phone = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.64, 0.09),
    new THREE.MeshStandardMaterial({ color: '#0d1219', roughness: 0.35, metalness: 0.7 }),
  );
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 1.54),
    new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false }),
  );
  screen.position.z = 0.046;
  phone.add(body, screen);
  return phone;
}

/** The picture on the phone's screen: the controller page, simplified. */
export function phoneScreenTexture(accent, title = 'Rock Skipping') {
  return canvasTexture(288, 616, (ctx, w, h) => {
    ctx.fillStyle = '#0b1626';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7fd6ff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, 70);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2 + 10, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1203';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText('THROW', w / 2, h / 2 + 22);
    ctx.fillStyle = '#a9bdd4';
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillText('Player 1 · connected', w / 2, h - 60);
  });
}

/** A flat text label that always faces the camera. */
export function makeLabel(text, colour = '#eaf2fb') {
  const texture = canvasTexture(512, 96, (ctx, w, h) => {
    ctx.font = '600 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(text, w / 2, h / 2);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(3.2, 0.6, 1);
  return sprite;
}
