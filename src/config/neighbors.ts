import { LIFTERS } from './names';
import type { Leaf } from './scrapbook';

/**
 * The page of the album with everybody who goes down into the valley: a face for whoever the player has met, and the whole
 * truth about whoever was caught at what they do when nobody is looking. The pictures are taken by `tools/art/neighbors.mjs`.
 */
export const NEIGHBORS: Leaf = {
  id: 'neighbors',
  name: 'THE NEIGHBORS',
  short: 'NEIGHBORS',
  icon: 'people',
  note: 'I know what they do when nobody is looking, dear. Go and see.',
  things: LIFTERS,
  tokens: 20000,
  title: 'NOSY NEIGHBOR'
};

/** What Grandma knows about those the player has never met. There is room for three short lines. */
export const HINTS: Record<string, string> = {
  Mara: 'Fast. Owes me money.',
  Ilse: 'Smells of tea. And fuse.',
  Bruno: 'Follow the dripping.',
  Tove: 'Lifts things. People too.',
  Osk: 'Look for the cones.',
  Ludo: 'Ask him about the beach.',
  Petra: 'Sit down. Face forward.',
  Anselm: 'He knew you were coming.',
  Rike: 'Loud. Bring ear plugs.',
  Joss: 'Listen for hooves.',
  Nico: 'Always on the air.',
  Hedda: 'Something is burning.',
  Vik: 'Calm. So very calm.',
  Lenz: 'Something yellow on a hat.',
  Sanna: 'Look up. Then duck.',
  Corin: 'Argues with the forest.',
  Amaya: 'Follow the candles.',
  Zuri: 'You hear her first.',
  Noor: "She's lost. Look there.",
  Yun: 'Small. Do not laugh.',
  Greta: 'Cries over scrap.',
  Oona: 'Hugs first. Then robs.',
  Dalia: 'Wear something nice.',
  Suri: 'That bush just moved.',
  Imani: 'Stand up straight!',
  Wanda: 'Bring rent.',
  Mei: 'Did you order something?',
  Carla: 'She has heard of you.',
  Signe: 'Keep your receipts.',
  Tamsin: 'Listen for a crash.',
  Ngozi: 'All rise, dear.',
  Runa: 'Smells of sunscreen.',
  Vesna: 'She saw you first.',
  Otto: 'Bring a chair. And time.',
  Kofi: 'Never stands still.',
  Haru: 'Did you knock, dear?',
  Emil: 'Paper balls. Follow them.',
  Idris: 'You hear him narrate.',
  Tadeo: 'Hide the sandwiches.',
  Sven: 'Big, brave, on a chair.',
  Baptiste: 'Check your watch. Gone?',
  Goran: 'Mmmf, dear. Mmmf.',
  Jin: 'He stands very still.',
  Mato: 'Listen for snoring.',
  Ulf: 'He sells. It melts.',
  Casimir: 'Follow the evil laugh.',
  Dario: 'Bring a present.',
  Femi: 'He thinks you know him.'
};
