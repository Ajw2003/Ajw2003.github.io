/**
 * The path of a skipped rock for the website's opening scene.
 *
 * Pure maths, no browser or three.js, so test-skip-path.js can check it in Node.
 * It is a picture of a skip, not Rock Skipping's solver: each bounce is lower and
 * shorter than the one before by a fixed ratio, so every throw ends.
 */

export const MAX_SKIPS = 14;

const HAND_HEIGHT = 1.3;
const DECAY = 0.76;
const SHORTEST_SKIP = 0.7;
const SAMPLES_PER_UNIT = 4;

/**
 * @param {number} power 0 (a gentle toss) to 1 (a hard throw); clamped.
 * @param {number} yawDeg direction left or right of straight ahead, in degrees.
 * @returns {{points: {x:number,y:number,z:number}[], bounceIndexes: number[], skips: number, distance: number}}
 *   `points` runs from the hand to where the rock sinks; straight ahead is -z.
 *   `bounceIndexes` are the indexes in `points` where the rock touches the water.
 */
export function skipPath(power, yawDeg) {
  const strength = Math.min(1, Math.max(0, Number.isFinite(power) ? power : 0));
  const yaw = ((Number.isFinite(yawDeg) ? yawDeg : 0) * Math.PI) / 180;
  const dirX = Math.sin(yaw);
  const dirZ = -Math.cos(yaw);

  const points = [];
  const bounceIndexes = [];
  const add = (forward, height) => {
    points.push({ x: dirX * forward, y: height, z: dirZ * forward });
  };

  // The throw: a falling arc from the hand to the first touch.
  const firstReach = 2.5 + strength * 3.5;
  const throwSamples = Math.round(firstReach * SAMPLES_PER_UNIT);
  for (let i = 0; i <= throwSamples; i++) {
    const t = i / throwSamples;
    add(t * firstReach, HAND_HEIGHT * (1 - t * t));
  }
  let travelled = firstReach;
  bounceIndexes.push(points.length - 1);

  let length = 3 + strength * 9;
  let height = 0.5 + strength * 1.5;
  while (length >= SHORTEST_SKIP && bounceIndexes.length < MAX_SKIPS) {
    const samples = Math.max(6, Math.round(length * SAMPLES_PER_UNIT));
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      add(travelled + t * length, Math.sin(t * Math.PI) * height);
    }
    travelled += length;
    bounceIndexes.push(points.length - 1);
    length *= DECAY;
    height *= DECAY * 0.85;
  }

  return { points, bounceIndexes, skips: bounceIndexes.length, distance: travelled };
}
