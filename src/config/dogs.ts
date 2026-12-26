/** The dogs one can live with. Their bodies: tools/art/dog.py, how they move: `src/entities/dog.ts`. */
export type Breed = 'bernard' | 'bernese' | 'golden' | 'husky' | 'corgi' | 'sausage';

interface Kind {
  title: string;
  /** One line on the page where one picks. */
  about: string;
  /** What it says, how high, and what it does instead when it sees its human again after a while. */
  bark: 'bark' | 'yap';
  pitch: number;
  howls?: boolean;
  /** Metres a second at most. */
  quick: number;
}

export const DOGS: Record<Breed, Kind> = {
  bernard: { title: 'St. Bernard', about: 'Carries a little barrel to every emergency. Has never said what is in it.', bark: 'bark', pitch: 0.76, quick: 5.2 },
  bernese: { title: 'Bernese', about: 'Loses one whole dog in hair every month, and is still all there.', bark: 'bark', pitch: 0.84, quick: 5.4 },
  golden: { title: 'Golden Retriever', about: 'Loves you. Loves everybody. Would show the robots where the keys are.', bark: 'bark', pitch: 1, quick: 6 },
  husky: { title: 'Husky', about: 'Has opinions, and shares them with the moon. The moon has moved away.', bark: 'bark', pitch: 1.05, howls: true, quick: 6.6 },
  corgi: { title: 'Corgi', about: 'Legs sold separately.', bark: 'yap', pitch: 0.9, quick: 4.8 },
  sausage: { title: 'Dachshund', about: 'Arrives in two parts. The front one first.', bark: 'yap', pitch: 1.12, quick: 4.5 }
};
export const BREEDS = Object.keys(DOGS) as Breed[];

/** What it is called as long as nobody has a better idea, and some better ideas. */
export const DOG_NAMES = ['Fondue', 'Schnitzel', 'Biscuit', 'Pretzel', 'Sergeant Fluff', 'Raclette', 'Noodle', 'Waffles', 'Dumpling', 'Dynamite', 'Sir Licks', 'Pickles', 'Yodel', 'Potato', 'Crumbs', 'Mayor'];
export const DOG_NAME_LONG = 14;

/** The dog at home. */
export interface Pet {
  breed: Breed;
  name: string;
}

export const FIRST_DOG: Pet = { breed: 'bernard', name: DOG_NAMES[0] };
