import './ui/style.css';
import './ui/raid.css';
import './ui/sheets.css';
import './ui/home.css';
import './ui/doors.css';
import './ui/pc.css';
import { Game } from './engine/game';
import { words } from './systems/faults';
import { Title } from './ui/title';

const title = new Title();

async function begin(): Promise<void> {
  if (!document.createElement('canvas').getContext('webgl2')) return title.broken('This browser cannot draw the valley (WebGL 2 is missing).');
  const game = new Game(document.getElementById('game')!);
  // Phones take the picture memory away when it gets tight. The save is safe, so starting again is enough.
  game.stage.renderer.domElement.addEventListener('webglcontextlost', () => title.broken('The phone needed the memory for something else.'));
  const ask = new URLSearchParams(location.search);
  if (import.meta.env.DEV) {
    Object.assign(window, { game, title });
    game.manual = ask.has('still');
  }
  await game.load((k) => title.progress(k));
  game.start();
  // Test pages that step the clock go straight to the menus, unless they ask for the title.
  if (game.manual && !ask.has('title')) {
    title.leave();
    game.open(true);
  } else title.ready(() => game.open());
}

begin().catch((e: unknown) => {
  console.error(e);
  title.broken('Loading stopped half way. Is the connection all right?', words(e).slice(0, 260));
});
