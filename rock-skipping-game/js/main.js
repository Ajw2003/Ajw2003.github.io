/** Starts the two 3D scenes and fills the lake and stone lists. The words and pictures work without the scenes. */
import { startHero } from './hero.js?v=20261218b';
import { startHow } from './how.js?v=20261218b';

const byId = (id) => document.getElementById(id);

const LAKES = [
  { id: 'georgian-bay', name: 'Georgian Bay', note: 'Granite shore and pines under a streaked sunset sky.' },
  { id: 'kluane', name: 'Kluane', note: 'The northern lights over still water, between the mountains.' },
  { id: 'lake-annette', name: 'Lake Annette', note: 'Pale turquoise water with spruce along the shore and the mountains behind.' },
  { id: 'lake-louise', name: 'Lake Louise', note: 'Turquoise water, a red boathouse and a glacier behind.' },
  { id: 'tofino', name: 'Tofino', note: 'The open Pacific at sunset, thrown from a rippled tidal flat.' },
  { id: 'upper-arrow-lake', name: 'Upper Arrow Lake', note: 'A night lake under the Milky Way.' },
];

const STONES = [
  ['Skimmer', 'Thin and fast. Rewards a clean angle, forgives nothing.'],
  ['Slab', 'Broad and steady. Hard to throw badly.'],
  ['Pebble', 'The one everyone learns on.'],
  ['Nugget', 'Chunky. Big hops, short story.'],
  ['Shard', 'Barely there. Skitters on long after it should have sunk.'],
  ['Boulder', 'Heavy going. Needs a real throw to stay up at all.'],
];

byId('lake-list').innerHTML = LAKES.map(
  (lake) => `<li>
    <figure>
      <img src="media/lake-${lake.id}.jpg" width="1280" height="720" loading="lazy" alt="${lake.name} in the game: ${lake.note}" />
      <figcaption><b>${lake.name}</b> ${lake.note}</figcaption>
    </figure>
  </li>`,
).join('');

byId('stone-list').innerHTML = STONES.map(([name, note]) => `<li><b>${name}</b><span>${note}</span></li>`).join('');

function start(name, run) {
  try {
    return run();
  } catch (error) {
    // Usually no WebGL. The section keeps its still background, so say why and carry on.
    document.documentElement.classList.add(`no-${name}-scene`);
    console.warn(`Rock Skipping site: the ${name} scene could not start`, error);
    return null;
  }
}

const hero = start('hero', () =>
  startHero({
    canvas: byId('hero-canvas'),
    section: byId('top'),
    skips: byId('skip-count'),
    distance: byId('skip-distance'),
    throwButton: byId('throw-button'),
    tiltButton: byId('tilt-button'),
    hint: byId('hero-hint'),
    stage: document.querySelector('.hero-stage'),
  }),
);
start('how', () =>
  startHow({
    canvas: byId('how-canvas'),
    section: byId('tech'),
    cards: [...document.querySelectorAll('.how-card')],
  }),
);

// The lake chips repaint the opening scene in that lake's colours.
const chips = [...document.querySelectorAll('.lake-picker .chip')];
const section = byId('top');
function pickLake(id) {
  chips.forEach((chip) => {
    const on = chip.dataset.lake === id;
    chip.classList.toggle('is-on', on);
    chip.setAttribute('aria-pressed', String(on));
  });
  section.dataset.lake = id;
  hero?.setLake(id);
}
chips.forEach((chip) => chip.addEventListener('click', () => pickLake(chip.dataset.lake)));
pickLake('georgian-bay');
