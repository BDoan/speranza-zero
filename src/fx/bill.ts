import type { Charge } from '../types/game';

/** Kinds of furniture by the names the houses give them, what the bill calls them, what they cost, and what one reads when the first one goes to pieces. */
type Item = [kinds: string, what: string, price: number, note?: string];

const PRICES: Item[] = [
  ['dining_chair', 'Dining chair', 120, 'Standing room only'],
  ['bar_stool', 'Bar stool, sticky', 80, 'Last one standing'],
  ['armchair easy_chair lounge_chair', 'Armchair', 390, 'Not such an easy chair'],
  ['school_chair', 'Chair, uncomfortable', 20, 'School is out'],
  ['garden_chair', 'Garden chair', 45],
  ['sofa_long sofa_short', 'Sofa', 870, 'Found: two coins, one sock'],
  ['pouf', 'Footstool', 90, 'Feet down'],
  ['bench', 'Bench', 210, 'Benched'],
  ['bed bed_bare bed_broken', 'Bed, king size', 1250, 'Check-out time'],
  ['bunk', 'Bunk bed', 280, 'No more fighting over the top one'],
  ['nightstand', 'Nightstand', 140, 'One-night stand'],
  ['table_cafe table_low table_round table_side table_stand', 'Small table', 110, 'Table for none'],
  ['garden_table', 'Garden table', 90],
  ['steel_table', 'Kitchen table', 420],
  ['mess_table', 'Canteen table', 150, 'What a mess'],
  ['desk', 'Desk', 480, 'Out of office'],
  ['map_table', 'Map table', 620, 'Off the map'],
  ['workbench', 'Workbench', 330, 'Some assembly required'],
  ['sideboard', 'Sideboard', 540],
  ['shelf_oak shelf_wide shelf_tall', 'Shelf', 180, 'End of its shelf life'],
  ['bookcase0 bookcase1 bookcase2', 'Bookcase, first editions', 2900, 'Long overdue'],
  ['books', 'Books, unread', 60, 'Speed reading'],
  ['papers0 papers1', 'Paperwork (thank you)', 0, 'Paperwork: done'],
  ['bottles', 'The entire bar', 7700, 'Last call'],
  ['piano', 'Grand piano', 18000, 'Now in B flat'],
  ['billiards', 'Pool table', 6400, 'All balls, all pockets'],
  ['chandelier chandelier_small', 'Chandelier', 24000, 'Gravity still works'],
  ['chandelier_down', 'Chandelier (it was down already)', 12000],
  ['painting0 painting1 painting2 painting_askew', 'Painting, original', 3200, 'Now it is modern art'],
  ['frame_tall', 'Poster', 40, 'Wish you were here'],
  ['frame_oval', 'Photograph of better days', 60, 'Out of the picture'],
  ['vase_white vase_tall', 'Vase, probably Ming', 9000, 'Probably a copy'],
  ['toilet', 'Toilet', 380, 'Royal flush'],
  ['washbasin', 'Washbasin and mirror', 260, 'Seven years of bad luck'],
  ['door', 'Door', 290, 'Knock, knock'],
  ['door_fallen', 'Door, second hand', 40],
  ['plant_broad plant_tall succulent', 'Potted plant', 75, 'Autumn came early'],
  ['planter_long planter_low', 'Flower bed', 130, 'Gardening leave'],
  ['coats', 'Coats, other people’s', 410, 'Coat check'],
  ['hat', 'Hard hat', 18, 'Hats off'],
  ['suitcase suitcase_flat suitcase_mid suitcase_small', 'Suitcase, not yours', 260, 'Nothing to declare'],
  ['trolley', 'Room service trolley', 340, 'Room service is closed'],
  ['plates', 'Plates, dirty', 12, 'Dishes: done'],
  ['radio', 'Radio', 120, 'Radio silence'],
  ['candles', 'Candles', 15],
  ['parasol', 'Parasol', 160, 'Throwing shade'],
  ['telescope', 'Telescope', 950, 'Did not see that coming'],
  ['crate', 'Crate', 30, 'Fragile. Confirmed.'],
  ['ammo', 'Ammo box', 90],
  ['jerrycan', 'Can of fuel', 40],
  ['barrel', 'Red barrel (it said so on it)', 90],
  ['barrel_blue', 'Bubble bath, 200 litres', 310, 'Bath time'],
  ['extinguisher', 'Fire extinguisher', 85, 'We have lift-off'],
  ['goods0 goods1 goods2', 'Parcels, undelivered', 150, 'Return to sender'],
  ['drum drum_flat', 'Cable drum', 240, 'Unwound'],
  ['scrap scrap_big scrap_small', 'Scrap (it was scrap before)', 1, 'Scrapped, again'],
  // Outdoors.
  ['crate_big', 'Crate, large', 55, 'Signed for'],
  ['brazier', 'Barbecue', 35],
  ['solar', 'Solar panel, lightly used', 1300, 'Sunset'],
  ['lamp_post', 'Street lamp', 900, 'Lights out'],
  ['car', 'Small car, one careful owner', 2400, 'No parking'],
  ['truck', 'Lorry and everybody’s parcels', 19000, 'Delivery attempted'],
  ['bus', 'Bus, line 42', 64000, 'All change, please']
];
const ITEMS = new Map(PRICES.flatMap((item) => item[0].split(' ').map((kind) => [kind, item] as const)));

/** Seconds between two notes. A kind that breaks in between is told with the next one of it. */
const REST = 2.4;

/** What the management charges for everything that went to pieces around the player. It could not find anybody else, and nobody ever pays. */
export class Bill {
  private lines = new Map<string, Charge>();
  private told = new Set<Item>();
  private next = 0;

  /** Something is broken for good. Gives back what there is to say about the first of its kind. */
  public add(house: string, kind: string, now: number): string | null {
    const item = ITEMS.get(kind);
    if (!item) return null;
    const [, what, price, note] = item;
    const line = this.lines.get(`${house} ${what}`);
    if (line) line.n++;
    else this.lines.set(`${house} ${what}`, { house, what, n: 1, price });
    if (!note || now < this.next || this.told.has(item)) return null;
    this.told.add(item);
    this.next = now + REST;
    return note;
  }

  /** The dearest first. */
  public list(): Charge[] {
    return [...this.lines.values()].sort((a, b) => b.n * b.price - a.n * a.price);
  }

  public clear(): void {
    this.lines.clear();
    this.told.clear();
    this.next = 0;
  }
}
