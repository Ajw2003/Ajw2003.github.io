/**
 * The four pieces of the controller's tilt maths that the website needs.
 *
 * Copied word for word from controller/js/sensors.js, because a web page's scripts are public
 * and the rest of that file is not for publishing. test-tilt.js fails if a copy drifts from
 * the original, so fix the original and copy it again rather than editing here.
 */

const DEG2RAD = Math.PI / 180;

/**
 * DeviceOrientationEvent angles (degrees) to a unit quaternion.
 *
 * Composition order is Z(alpha) then X'(beta) then Y''(gamma), which is what the
 * DeviceOrientation spec defines. Getting this order wrong produces a quaternion
 * that is correct for small angles and subtly wrong for large ones — the kind of
 * bug that survives desk testing and only shows up mid-throw.
 */
export function orientationToQuaternion(alpha = 0, beta = 0, gamma = 0) {
  const halfZ = ((alpha ?? 0) * DEG2RAD) / 2;
  const halfX = ((beta ?? 0) * DEG2RAD) / 2;
  const halfY = ((gamma ?? 0) * DEG2RAD) / 2;

  const cZ = Math.cos(halfZ),
    sZ = Math.sin(halfZ);
  const cX = Math.cos(halfX),
    sX = Math.sin(halfX);
  const cY = Math.cos(halfY),
    sY = Math.sin(halfY);

  return {
    w: cX * cY * cZ - sX * sY * sZ,
    x: sX * cY * cZ - cX * sY * sZ,
    y: cX * sY * cZ + sX * cY * sZ,
    z: cX * cY * sZ + sX * sY * cZ,
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Map a value from one range to another, clamped to 0..1. */
export function normalize01(value, min, max) {
  if (max === min) return 0;
  return clamp((value - min) / (max - min), 0, 1);
}

/**
 * Confirmed on device: iOS 13+ requires an explicit permission grant for motion and
 * orientation, requested from inside a user gesture. Android has no such API at
 * all, so calling requestPermission unconditionally throws there — hence the
 * feature detection rather than a try/catch or a UA sniff. See docs/DeviceMatrix.md.
 */
export async function requestMotionPermission() {
  const needsMotion = typeof DeviceMotionEvent?.requestPermission === 'function';
  const needsOrientation = typeof DeviceOrientationEvent?.requestPermission === 'function';

  if (!needsMotion && !needsOrientation) {
    return { granted: true, prompted: false };
  }

  try {
    const results = await Promise.all([
      needsMotion ? DeviceMotionEvent.requestPermission() : 'granted',
      needsOrientation ? DeviceOrientationEvent.requestPermission() : 'granted',
    ]);
    return { granted: results.every((r) => r === 'granted'), prompted: true };
  } catch (err) {
    return { granted: false, prompted: true, error: err?.message ?? String(err) };
  }
}
