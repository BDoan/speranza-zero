import type { Perks } from '../combat/perks';
import type { Needs } from '../systems/needs';

/** Something Grandma cooks. It lasts for one raid. */
export interface Meal {
  id: string;
  name: string;
  /** What it does, and what she says about it. */
  line: string;
  quip: string;
  /** How far her kitchen has to be built. */
  level: number;
  tokens: number;
  needs: Needs;
  perks: Partial<Perks>;
}

/** The first thing of `needs` is what it looks like on the menu. */
export const MEALS: Meal[] = [
  { id: 'meal:soup', name: 'BARLEY SOUP', line: 'Frost and storm cannot touch you.', quip: 'It has been on the stove since the war, dear. It is nearly done.', level: 0, tokens: 40, needs: [['seed_tin', 1]], perks: { dry: true } },
  { id: 'meal:popcorn', name: 'USED POPCORN', line: 'You run faster.', quip: 'Do not ask which film, dear.', level: 0, tokens: 60, needs: [['popcorn', 1]], perks: { sprint: 1.07 } },
  { id: 'meal:beans', name: 'FAMOUS BEANS', line: 'Rolls become leaps. Loud ones.', quip: 'Sit by the window, dear. No, outside of it.', level: 1, tokens: 90, needs: [['seed_tin', 1], ['lamp_oil', 1]], perks: { leap: 8.5, fall: 0.5 } },
  { id: 'meal:sandwich', name: 'THE OLD SANDWICH', line: 'Medicine works faster and does more.', quip: 'After this one, dear, nothing can make you sick.', level: 1, tokens: 120, needs: [['lunch_box', 1], ['field_dressing', 1]], perks: { cure: 1.3, treat: 0.75 } },
  { id: 'meal:champagne', name: 'BUBBLY BREAKFAST', line: 'Falls do not hurt, blasts hurt less.', quip: 'Drunk people never break anything, dear. Except vases.', level: 2, tokens: 160, needs: [['champagne', 1]], perks: { fall: 0, blast: 0.7 } },
  { id: 'meal:fondue', name: 'FULL FONDUE', line: 'Every hit loses an eighth.', quip: 'You will be so full that the bullets have to wait outside.', level: 2, tokens: 220, needs: [['festival_cheese', 1], ['seed_tin', 1]], perks: { hit: 0.875 } },
  { id: 'meal:tv', name: 'MICROWAVE DINNER', line: 'Your shield fills up sooner and faster.', quip: 'Hot outside, frozen in the middle. Like your grandfather.', level: 3, tokens: 200, needs: [['lunch_box', 1], ['arc_alloy_cell', 1]], perks: { recharge: 3.4, charge: 21 } },
  { id: 'meal:cake', name: 'UPSIDE-DOWN CAKE', line: 'Half as many spare rounds again, quicker reloads.', quip: 'I dropped it, dear. That is the recipe.', level: 3, tokens: 180, needs: [['guest_soap', 1], ['seed_tin', 2]], perks: { spare: 1.5, reload: 0.85 } }
];
