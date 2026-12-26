import type { Needs } from '../systems/needs';
import type { Part } from '../world/base';

/** One step of something that is built up in the base. */
export interface Step {
  tokens: number;
  needs: Needs;
  /** What one gets for it. */
  gives: string;
  /** What is said when it stands. */
  done: string;
}

export interface Work {
  id: Part;
  title: string;
  icon: string;
  about: string;
  /** How far it is from the beginning. */
  from: number;
  steps: Step[];
}

/** What can be built up. What stands there after each step: `furnish` in `tools/art/base.py`. What it does: `systems/works.ts`. */
export const WORKS: Work[] = [
  {
    id: 'stash',
    title: 'THE STASH',
    icon: 'stash',
    about: 'More shelves. Nothing has ever been thrown away here, and it shows.',
    from: 0,
    steps: [
      { tokens: 900, needs: [['cable_clamp', 2], ['lamp_oil', 1]], gives: 'Room for 64 instead of 48', done: 'Two more shelves. They are already full of hope.' },
      { tokens: 3200, needs: [['copper_bar', 1], ['cable_clamp', 3], ['silver_set', 1]], gives: 'Room for 80, and a safe', done: 'A safe! Nobody knows the code, so it is very safe.' },
      { tokens: 7500, needs: [['gold_bar', 1], ['copper_bar', 2], ['gate_plans', 1]], gives: 'Room for 96', done: 'Every wall is a shelf now. Do not lean on anything.' }
    ]
  },
  {
    id: 'bench',
    title: 'THE WORKBENCH',
    icon: 'bench',
    about: 'Better tools make stranger things.',
    from: 1,
    steps: [
      { tokens: 2400, needs: [['servo_pair', 1], ['cable_clamp', 3], ['copper_coil', 2]], gives: 'Recipes of level 2', done: 'A press! It has flattened its first thumb.' },
      { tokens: 6500, needs: [['optic_prism', 1], ['ion_battery', 2], ['warden_eye', 1]], gives: 'Recipes of level 3', done: 'It hums, it glows and it knows your name.' }
    ]
  },
  {
    id: 'med',
    title: 'THE SICK BAY',
    icon: 'heal',
    about: 'Dr. Seva is good with her hands. The rest of the equipment is a bunk.',
    from: 1,
    steps: [
      { tokens: 2200, needs: [['antibiotics', 1], ['champagne', 1], ['field_dressing', 3]], gives: 'Filling up medicine costs half', done: 'The barrel is for cleaning wounds. The doctor says so.' },
      { tokens: 5800, needs: [['isotope_vial', 2], ['arc_alloy_cell', 2]], gives: 'Medicine fills up after every raid, for free', done: 'The machine goes ping. The doctor is so happy.' }
    ]
  },
  {
    id: 'kennel',
    title: 'THE KENNEL',
    icon: 'paw',
    about: 'A good dog digs. A dog with a house of its own digs for you.',
    from: 0,
    steps: [
      { tokens: 600, needs: [['bathrobe', 1], ['seed_tin', 1]], gives: 'After every raid your dog has dug something up', done: 'A house of its own. Rent: one odd shoe a day.' },
      { tokens: 4200, needs: [['festival_cheese', 1], ['odd_shoe', 2], ['hotel_bell', 1]], gives: 'It digs deeper, and finds better things', done: 'A palace. The dog has asked you to knock.' }
    ]
  },
  {
    id: 'kitchen',
    title: "GRANDMA'S KITCHEN",
    icon: 'fork',
    about: 'Whoever eats here before a raid goes down stronger. And slower to leave the table.',
    from: 0,
    steps: [
      { tokens: 700, needs: [['seed_tin', 3], ['lunch_box', 1]], gives: '2 more dishes', done: 'A pot you could bathe in. Please do not.' },
      { tokens: 2800, needs: [['champagne', 1], ['fondue_fork', 1], ['perfume', 1]], gives: '2 more dishes', done: 'The good bottles are out. So is Henk.' },
      { tokens: 6000, needs: [['microwave', 1], ['festival_cheese', 1]], gives: '2 more dishes', done: 'She has her microwave. Stand back.' }
    ]
  },
  {
    id: 'radio',
    title: "ODILE'S RADIO",
    icon: 'bell',
    about: 'The higher the mast, the more she hears. She hears everything already.',
    from: 0,
    steps: [
      { tokens: 1300, needs: [['radio_valve', 2], ['copper_coil', 2]], gives: 'Lifts that you call come a quarter sooner', done: 'She can reach the liftman in his bath now.' },
      { tokens: 3900, needs: [['survey_map', 1], ['radio_valve', 3], ['ion_battery', 1]], gives: 'Shut cases close to you show through walls', done: 'She can hear lids. Do not ask how.' },
      { tokens: 8200, needs: [['orbital_blackbox', 1], ['warden_eye', 1], ['police_badge', 1]], gives: 'Steps close to you show through walls', done: 'The mast is so high that it has its own weather.' }
    ]
  }
];
