/**
 * The scrapbook, ALBUM in the menus, of everything that was ever carried home. It is Grandma's: she wrote a line on every
 * page and pays for the full ones.
 *
 * A new thing of the valley (LOOT_TEMPLATES in `src/types/game.ts`) needs its id on a page here and a hint in WHERE.
 * Until it has them it stands on the last page, ODDS AND ENDS. Its pictures are made by `tools/art/finds.py`.
 */
export interface Leaf {
  id: string;
  name: string;
  /** On the plate at the side. */
  short: string;
  icon: string;
  /** Written by hand. */
  note: string;
  /** What stands there instead as soon as this one thing is on the page. */
  thanks?: { for: string; note: string };
  /** Things by their id. What the game does not have yet is left out. */
  things: string[];
  /** What a full page pays, and what everybody calls the lifter from then on. */
  tokens: number;
  title: string;
}

export const PAGES: Leaf[] = [
  {
    id: 'hotel',
    name: 'THE GRAND HOTEL',
    short: 'HOTEL',
    icon: 'callbell',
    note: 'Lovely hotel, dear. I still have their towels. All of them.',
    things: ['room_key', 'guest_soap', 'hotel_bell', 'champagne', 'bathrobe', 'guest_book', 'silver_set', 'ledger'],
    tokens: 5000,
    title: 'TOWEL THIEF'
  },
  {
    id: 'dam',
    name: 'THE DAM',
    short: 'DAM',
    icon: 'dam',
    note: 'I said sorry about the lake, dear. Twice.',
    things: ['lunch_box', 'safety_memo', 'foreman_whistle', 'crew_photo', 'copper_bar', 'gate_plans', 'gold_bar', 'last_bulb'],
    tokens: 6000,
    title: 'DAM GOOD LIFTER'
  },
  {
    id: 'machines',
    name: 'THE MACHINES',
    short: 'MACHINES',
    icon: 'machine',
    note: 'Everything has a heart, dear. Bring me theirs.',
    things: ['arc_alloy_cell', 'servo_pair', 'ion_battery', 'warden_eye', 'firefly_fuel_cell', 'orbital_blackbox', 'leaper_gyro_core', 'bastion_reactor'],
    tokens: 9000,
    title: 'HEARTBREAKER'
  },
  {
    id: 'valley',
    name: 'THE OLD VALLEY',
    short: 'VALLEY',
    icon: 'mountains',
    note: "One person's rubbish is my whole kitchen, dear.",
    things: ['seed_tin', 'lamp_oil', 'copper_coil', 'radio_valve', 'cable_clamp', 'survey_map', 'gold_chronograph', 'line_drawings'],
    tokens: 5000,
    title: 'TRASH ROYALTY'
  },
  {
    id: 'street',
    name: 'MAIN STREET',
    short: 'STREET',
    icon: 'storefront',
    note: 'Everything must go, dear. So go and get it.',
    things: ['popcorn', 'odd_shoe', 'mannequin_hand', 'police_badge', 'perfume', 'film_reel', 'tin_robot'],
    tokens: 6000,
    title: 'WINDOW SHOPPER'
  },
  {
    id: 'festival',
    name: 'THE LAST FESTIVAL',
    short: 'FESTIVAL',
    icon: 'confetti',
    note: 'I won the cheese rolling once, dear. The cheese still asks about me.',
    things: ['fondue_fork', 'cow_bell', 'cuckoo_clock', 'station_watch', 'festival_cheese', 'train_ticket', 'rolling_trophy'],
    tokens: 9000,
    title: 'BIG CHEESE'
  },
  {
    id: 'list',
    name: 'THE SHOPPING LIST',
    short: 'SHOPPING',
    icon: 'basket',
    note: 'Bram and the doctor need these. And I need a microwave, dear.',
    thanks: { for: 'microwave', note: 'You brought it! Tonight there is popcorn, dear. And no kitchen.' },
    things: ['field_dressing', 'antibiotics', 'isotope_vial', 'polymer_plates', 'suppressor_baffle', 'optic_prism', 'microwave'],
    tokens: 3500,
    title: 'ERRAND HERO'
  }
];

/** For things that nobody has put on a page. */
export const LOOSE: Leaf = { id: 'loose', name: 'ODDS AND ENDS', short: 'THE REST', icon: 'case', note: 'I have no idea what this is, dear. Give it here.', things: [], tokens: 2000, title: 'HOARDER' };

/** What she says that stands on no page: on the stamp of one that was paid, and as she pays. */
export const SAYS = { approves: 'GRANDMA APPROVES', prize: 'Buy something nice, dear. Something with a fuse.' };
/** Who has filled every page. */
export const BEST_TITLE = "GRANDMA'S FAVORITE";

/** Where a thing lies, for whoever does not have it yet. Has to go with the tables in `src/world/loot.ts`. */
export const WHERE: Record<string, string> = {
  room_key: 'In the suitcases of the hotel',
  guest_soap: "In the hotel's wardrobes",
  hotel_bell: 'In the suitcases of the hotel. Listen.',
  champagne: "In the hotel's fridges",
  bathrobe: "In the hotel's wardrobes",
  guest_book: 'In the suitcases of the hotel',
  silver_set: 'In wardrobes and safes',
  ledger: 'The Concierge never lets go of it',

  lunch_box: 'In lockers in the dam. Follow the smell.',
  safety_memo: 'In lockers in the dam. Mind the step.',
  foreman_whistle: 'In lockers in the dam',
  crew_photo: 'In lockers in the dam',
  copper_bar: 'In the strong room of the dam',
  gate_plans: 'In cases and safes',
  gold_bar: 'In safes. Where else?',
  last_bulb: 'Still in its socket, deep in the dam',

  arc_alloy_cell: 'In cases, and in some Shrikes',
  servo_pair: 'In cases, and in some Wreckers',
  ion_battery: 'In lockers, and in some Shrikes',
  warden_eye: 'In a Shrike or a Wrecker. It saw you first.',
  firefly_fuel_cell: 'Inside a Cinder. Do not shake.',
  orbital_blackbox: 'In fallen pods and in safes',
  leaper_gyro_core: 'Inside a Mauler that still needs it',
  bastion_reactor: 'Inside a Bulwark. Good luck.',

  seed_tin: 'In cases and fridges',
  lamp_oil: 'In cases all over the valley',
  copper_coil: 'In cases all over the valley',
  radio_valve: 'In cases and lockers',
  cable_clamp: 'In cases and lockers',
  survey_map: 'In cases and safes',
  gold_chronograph: 'In wardrobes and safes',
  line_drawings: 'In safes. Nobody leaves that about.',

  popcorn: 'In the foyer of the Lux',
  odd_shoe: 'In the shoe shop. The other one is not.',
  mannequin_hand: "With somebody's shopping. It waves.",
  police_badge: 'At the police. They still look for it.',
  perfume: "In a tourist's case. Follow your nose.",
  film_reel: 'In the town. Do not tell me the end.',
  tin_robot: 'In the toy shop. It knows.',

  fondue_fork: 'In the pot on the square. The big one.',
  cow_bell: 'On the stage, in the drum case',
  cuckoo_clock: 'With the other clocks. Listen.',
  station_watch: 'At the station, among what was lost',
  festival_cheese: 'In boxes that say FRAGILE. It is not.',
  train_ticket: 'On the night train. Mind the doors.',
  rolling_trophy: 'By the mill. Let it roll first.',

  field_dressing: 'In cases and fridges',
  antibiotics: 'In fridges, next to the milk',
  isotope_vial: 'In fridges. Not for drinking.',
  polymer_plates: 'In wardrobes and lockers',
  suppressor_baffle: 'In cases and lockers',
  optic_prism: 'In cases and lockers',
  microwave: 'At the department store. There is a line.'
};
