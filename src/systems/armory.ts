import { fitted, PartKind, suits } from '../combat/ballistics';
import { GUN_NAMES } from '../config/names';
import { OWN_GUNS, OwnGun } from '../config/ownguns';
import { WORN, WornId } from '../entities/worn';
import { GadgetId, HelmetId, LootItem, LootRarity, MedPouch, LifterLoadout, LifterProfile, MeleeId, PackId, VestId, WeaponPlatformId } from '../types/game';

export type GearKind = 'gun' | 'optic' | 'muzzle' | 'barrel' | 'mag' | 'ammo' | 'helmet' | 'armor' | 'pack' | 'shield' | 'gadget' | 'melee';

/** One piece that can be bought, found, worn and lost. Its key is "kind:id", as in "optic:holo". */
export interface Gear {
  key: string;
  kind: GearKind;
  id: string;
  name: string;
  /** 0 = always there for free. */
  price: number;
  /** What it does. */
  line: string;
  /** What the shop has to say about it. */
  quip: string;
  /** Somebody's own gun: there is only this one, and it is never for sale. The price is what insuring it goes by. */
  own?: OwnGun;
}

const g = (kind: GearKind, id: string, name: string, price: number, line: string, quip: string): Gear => ({ key: `${kind}:${id}`, kind, id, name, price, line, quip });

/** What a piece does in a raid: guns in `combat/ballistics.ts`, everything worn in `combat/perks.ts`, what is thrown in `combat/gadgets.ts`, what one hits with in `combat/melee.ts`. */
export const GEAR: Gear[] = [
  g('gun', 'carbine74', GUN_NAMES.carbine74, 0, 'Steady at every distance.', 'Nobody ever wrote a song about it. It has written one about you.'),
  g('gun', 'clerk9', GUN_NAMES.clerk9, 350, 'Small and light. You run faster with it.', 'Stamps two copies of everything. You get the second one.'),
  g('gun', 'biscuit45', GUN_NAMES.biscuit45, 700, 'Slow, heavy bullets for short distances.', 'Pressed from a tin. There are still crumbs in it.'),
  g('gun', 'gatecrash12', GUN_NAMES.gatecrash12, 1200, 'Small shells, one right after the other.', 'It was not invited. It brought a box of its own.'),
  g('gun', 'farmhand30', GUN_NAMES.farmhand30, 1300, 'One careful shot at a time, and it goes far.', 'Has scared crows for forty years. Crows and one mayor.'),
  g('gun', 'postman5', GUN_NAMES.postman5, 1700, 'Shoots straight and hardly kicks. Its bullets are small.', 'It always delivers. Nobody has ever signed for it.'),
  g('gun', 'porter60', GUN_NAMES.porter60, 2400, 'Ninety rounds without a pause. Slow to carry, slow to load.', 'Carries everything except its own weight.'),
  g('gun', 'vesper9', GUN_NAMES.vesper9, 3200, 'Fast fire and quick hands, best up close.', 'Goes through rounds like Bram goes through excuses.'),
  g('gun', 'kestrel12', GUN_NAMES.kestrel12, 4200, 'One shell ends most talks across a room.', 'Knock, knock. Nobody ever asks who is there.'),
  g('gun', 'ferro308', GUN_NAMES.ferro308, 7500, 'Slow, loud and deadly far away.', 'For people you would rather not meet.'),
  g('gun', 'twiceshy', GUN_NAMES.twiceshy, 1900, 'Both barrels at once, and they fly. A roll or a kill loads it.', 'It is not recoil. It is public transport.'),
  g('gun', 'bellringer', GUN_NAMES.bellringer, 4800, 'Weak spots ring. The third ring in a row floors them.', 'Dinner is served. You are it.'),
  g('gun', 'sawtooth', GUN_NAMES.sawtooth, 6200, 'Blades go through everybody and bounce off walls.', 'No returns. The blades do as they please.'),
  g('gun', 'cloudburst', GUN_NAMES.cloudburst, 6900, 'Lobs canisters over walls. Aim to see where they land.', 'Tonight: scattered showers. Then scattered everybody.'),
  g('gun', 'livewire', GUN_NAMES.livewire, 8200, 'Lightning that jumps from one enemy to the next.', 'Voids every warranty within thirty meters.'),
  g('gun', 'millrace', GUN_NAMES.millrace, 8900, 'A hundred and twenty rounds, once the barrels turn.', 'The first hundred are warning shots.'),
  g('gun', 'hush', GUN_NAMES.hush, 3400, 'Silent bolts with little umbrellas. Pick them up again.', 'Everybody gets a little umbrella. Some get carried away.'),
  g('gun', 'riveter', GUN_NAMES.riveter, 5400, 'Rivets stay in. When the alarm goes off, so do they, all at once.', 'Every rivet is a complaint. They are all processed together.'),
  g('gun', 'stoker', GUN_NAMES.stoker, 6600, 'Whoever burns runs in circles. Let go while the marshmallow is golden.', 'Kiss the cook. From a distance.'),
  g('gun', 'breakwater', GUN_NAMES.breakwater, 12500, 'Hold until the lamp is bright. The light goes through walls and everybody.', 'It warned ships for ninety years. It is done warning.'),
  g('optic', 'iron', 'Iron sights', 0, 'Light, nothing in the way.', 'Two bits of metal and a lot of hope.'),
  g('optic', 'holo', 'Red dot', 1200, 'Clear aim, a little closer.', 'Put the dot on the problem.'),
  g('optic', 'scope4x', 'Long scope', 3600, 'Sees across the valley. Slow to raise.', 'See who hates you from much farther away.'),
  g('optic', 'weathercock', 'Weathercock', 3000, 'Turns to whoever is closest, walls or not.', 'Shows which way the wind blows. And who broke it.'),
  g('optic', 'seats', 'Good Seats', 4200, 'Look at somebody once and you see them through walls for a while.', 'Opera glasses. Somebody always dies in the last act.'),
  g('optic', 'orb', 'Crystal Ball', 6800, 'Shots bend towards whoever you mean.', 'It knew you would buy it.'),
  g('muzzle', 'flash', 'Flash hider', 0, 'Hides the flash, no more.', 'For shy people.'),
  g('muzzle', 'comp', 'Muzzle brake', 1400, 'Kicks a quarter less, louder.', 'Sorry? What? Speak up!'),
  g('muzzle', 'suppressor', 'Suppressor', 3900, 'Few will hear you. Slower to raise.', 'Shh.'),
  g('muzzle', 'loud', 'Loudmouth', 3600, 'Every shot shoves back whoever stands close. Everybody hears it.', 'Has strong opinions. Will share them.'),
  g('muzzle', 'breath', 'Bad Breath', 5200, 'Breathes fire over everybody within six steps.', 'We tried mints.'),
  g('muzzle', 'cosy', 'Tea Cosy', 4600, 'The quietest thing there is. Takes a little force.', 'Grandma knitted it. She did not ask what for.'),
  g('barrel', 'standard', 'Standard barrel', 0, 'A fair middle.', 'It is a tube. We did our best.'),
  g('barrel', 'compact', 'Short barrel', 900, 'Quick to raise, wider shots.', 'It has heard every joke you are about to make.'),
  g('barrel', 'precision', 'Long barrel', 2800, 'Hits harder and tighter, heavy.', 'Yes, it makes up for something. Distance.'),
  g('barrel', 'trombone', 'Trombone', 5800, 'Every hit in a row plays higher and hits harder. A miss starts over.', 'Lessons were too expensive. Bullets were not.'),
  g('barrel', 'corkscrew', 'Corkscrew', 6400, 'Goes through everybody in line, and through thin walls.', 'Opens bottles, doors and lifters.'),
  g('barrel', 'candles', 'Candelabra', 4900, 'Three shots side by side for the price of one.', 'Nothing says romance like three holes.'),
  g('mag', 'mag20', 'Short magazine', 0, 'Quick to change.', 'For people who are sure.'),
  g('mag', 'mag30', 'Long magazine', 900, 'Half as many shots again.', 'For people who are pretty sure.'),
  g('mag', 'drum45', 'Drum', 2800, 'Shoots on and on. Slow to change.', 'For people who have never been sure of anything.'),
  g('mag', 'pig', 'Piggy Bank', 3000, 'Every kill pays. Holds a little less.', 'Violence pays. We checked.'),
  g('mag', 'lunch', 'Lunchbox', 3800, 'Reloading is also a bite to eat. A full one heals you a little.', 'Sandwich included.'),
  g('mag', 'bowl', 'Goldfish Bowl', 4400, 'One shot in four is free. The fish keeps forgetting to count.', 'What was his name again? He would like to know, too.'),
  g('mag', 'jack', 'Jack-in-the-box', 5400, 'Listen for the tune: the last round goes off with a bang.', 'You know how the song ends. They do not.'),
  g('ammo', 'fmj', 'Ball rounds', 0, 'Good against everything, best against nothing.', 'The dry toast of bullets.'),
  g('ammo', 'hp_flesh', 'Soft rounds', 600, 'Tear flesh, bounce off plates.', 'Named by somebody who was never hit by one.'),
  g('ammo', 'ap_m', 'Hard rounds', 1600, 'Go through plates and machine shells.', 'Armor is only a suggestion.'),
  g('ammo', 'rubber', 'Rubber rounds', 900, 'Bounce off walls, up to four times, and hit harder after each.', 'Aim at anything. Something will come of it.'),
  g('ammo', 'honey', 'Honey rounds', 1300, 'Whoever is hit gets slower and slower. Then the bees come.', 'Made by bees, for bees. You are only the delivery.'),
  g('ammo', 'popcorn', 'Popcorn rounds', 1500, 'Go in quietly. A moment later everything pops at once.', 'Please do not talk during the shooting.'),
  g('ammo', 'emp_ion', 'Spark rounds', 1900, 'Burn shields away and shock machines.', 'Now with more bzzt.'),
  g('ammo', 'hot', 'Hot rounds', 2100, 'Set people on fire, and whoever stands beside them.', 'Best served to somebody else.'),
  g('helmet', 'none', 'Bare head', 0, 'Nothing between you and the weather.', 'Hair this good deserves to be seen. Briefly.'),
  g('helmet', 'hard', 'Thick Skull', 300, 'Blasts hurt a tenth less. The Foreman nods at it.', 'No hat, no entry. No head, no problem.'),
  g('helmet', 'crag', 'Cragsman', 1200, 'Falls hurt half as much, blasts a quarter less.', 'Gravity hates this one weird hat.'),
  g('helmet', 'slag', 'Slagface', 2600, 'Fire cannot touch you. Blasts hurt a third less.', 'Keeps out fire, sparks and small talk.'),
  g('helmet', 'ears', 'Long Ears', 3400, 'Shows you every step close by, right through the walls.', 'You will also hear what they say about the hat.'),
  g('helmet', 'deep', 'Deep End', 5600, 'Every hit loses an eighth, the weather all of it. Heavy.', 'Is it raining? How would you know?'),
  g('helmet', 'borrowed', 'Borrowed Face', 6800, 'Machines take you for one of theirs, until you shoot.', 'The first owner would like it back.'),
  g('helmet', 'canary', 'Canary', 9000, 'The bird takes the blow that would have killed you. Once a raid.', 'His name is Gerald. He had other plans for today.'),
  g('armor', '2', 'Sleeping Bag', 0, 'Takes a tenth of every hit. Warm.', 'Also good for crying in.'),
  g('armor', '3', 'No Entry', 2000, 'A road sign over steel. Takes a fifth of every hit.', 'Bullets cannot read. That is what the steel is for.'),
  g('armor', '4', 'Bathroom Wall', 4800, 'Tiles, grout and a duck. Takes a quarter of every hit.', 'Occupied.'),
  g('armor', '5', 'Potbelly', 10500, 'A cast iron stove, still warm. Takes a third of every hit.', 'Hugs at your own risk.'),
  g('armor', 'doctor', 'Good Doctor', 3600, 'Medicine takes half the time and does more.', 'The degree is on its way.'),
  g('armor', 'band', 'Brass Band', 4200, 'Twice the spare rounds, and quicker reloads.', 'Eighty shells, no idea how to play.'),
  g('armor', 'coils', 'Hair Raiser', 5400, 'Your shield is back in no time. Lightning for whoever comes close.', 'No hugs. We lost two uncles that way.'),
  g('armor', 'blast', 'Backfire', 7200, 'When your shield breaks, it goes off. Outwards.', 'You break it, you wear it.'),
  g('pack', 'ruck', 'Rucksack', 0, 'Room for twenty-four. Smells of onions.', 'The onions were here first.'),
  g('pack', 'trip', 'Day Trip', 900, 'Room for fifteen. You run faster and rolls come easy.', 'Sandwich not included.'),
  g('pack', 'party', 'Party Line', 3800, 'Shows you cases close by. Lifts come in half the time.', 'Please hold. Your lift is important to us.'),
  g('pack', 'sink', 'Kitchen Sink', 4400, 'Room for thirty-five, and you feel every one of them.', 'They said take everything but. You did not listen.'),
  g('pack', 'rainy', 'Rainy Day', 5200, 'A strongbox: the pocket you never lose holds twice as much.', 'The code is 1 2 3 4. Tell nobody.'),
  g('pack', 'kettle', 'Kettle', 6400, 'Room for twenty. Rolls become leaps on steam, and no fall hurts.', 'First comes the whistle. Then comes the screaming.'),
  g('shield', '1', 'Shield pack I', 0, 'Holds 60.', 'Stops one bad idea.'),
  g('shield', '2', 'Shield pack II', 2600, 'Holds 90.', 'Stops a whole bad afternoon.'),
  g('shield', '3', 'Shield pack III', 7500, 'Holds 125.', 'Stops everything but you.'),
  g('gadget', 'banana', 'Top Banana', 0, 'Whoever steps on it goes flying, you included. Three a raid.', 'Loses every fight with gravity. So will they.'),
  g('gadget', 'duck', 'Duck and Cover', 1800, 'Quacks, bursts, and five ducklings run after whoever is left. Three a raid.', 'Tell them to duck. They will look for it.'),
  g('gadget', 'globe', 'Snow Day', 3200, 'Whoever it snows on is a snowman until something hits them. Two a raid.', 'School is cancelled. So are they.'),
  g('gadget', 'disco', 'Last Dance', 4600, 'Whoever sees it has to dance for five seconds. Two a raid.', 'They said they would rather die than dance. Why not both?'),
  g('melee', 'pan', 'Family Pan', 0, 'Leaves them seeing stars. Never needs a round.', 'Four generations of eggs. And one of foreheads.'),
  g('melee', 'bread', 'Daily Bread', 900, 'Long and quick. Every kill is a bite to eat.', 'Baked on Tuesday. Nobody remembers which one.'),
  g('melee', 'trout', 'Slap of the Day', 1700, 'Whoever is slapped goes down as if on a peel.', 'Fresh. Not the fish. The way it talks to people.'),
  g('melee', 'plunger', 'Pump Action', 2900, 'Every hit pumps a few spare rounds out of them.', 'It has seen things. Then it pulled them back up.'),
  g('melee', 'bell', 'Herd Mentality', 3700, 'Every hit rings, and all who stand close hold their ears.', 'The cow is glad to be rid of it.'),
  g('melee', 'gnome', 'Lawn Order', 5300, 'Slow, and whoever it meets leaves the ground.', 'He was told to keep people off the lawn.')
];

const worthOf = (gun: WeaponPlatformId): number => 4000 + Math.round(GEAR.find((x) => x.key === `gun:${gun}`)!.price * 0.006) * 100;
/** The guns of the others. Each of them carries theirs until somebody takes it off them. */
export const OWN_GEAR: Gear[] = Object.values(OWN_GUNS).map((o) => ({ ...g('gun', o.id, o.name.toUpperCase(), worthOf(o.gun), o.line, o.quip), own: o }));

const byKey = new Map([...GEAR, ...OWN_GEAR].map((x) => [x.key, x]));
export const gear = (key: string): Gear | undefined => byKey.get(key);
/** Everything of a kind that the shop has. */
export const gearOf = (kind: GearKind): Gear[] => GEAR.filter((x) => x.kind === kind);

export const MED_PRICE: Record<keyof MedPouch, number> = { shieldCell: 320, bandage: 110, splint: 140, tourniquet: 180, medkit: 650 };
export const MED_FULL: MedPouch = { shieldCell: 4, bandage: 4, tourniquet: 2, splint: 2, medkit: 2 };
export const MED_NAME: Record<keyof MedPouch, string> = { shieldCell: 'Shield cells', bandage: 'Bandages', tourniquet: 'Tourniquets', splint: 'Splints', medkit: 'Medkits' };
/** What a set of insurance costs against the worth of the gear. */
const INSURE = 0.3;

const FREE_MEDS: MedPouch = { shieldCell: 2, bandage: 2, tourniquet: 1, splint: 1, medkit: 1 };

/** The kit nobody can lose. */
export const freeKit = (): LifterLoadout => ({
  weapon: { platform: 'carbine74', optic: 'iron', muzzle: 'flash', barrel: 'standard', mag: 'mag20', ammo: 'fmj' },
  armorClass: 2,
  shieldTier: 1,
  meds: { ...FREE_MEDS },
  insured: false
});

/** The key that sits in each place of a kit. */
export function worn(l: LifterLoadout): Record<GearKind, string> {
  const w = l.weapon;
  return {
    gun: `gun:${fitted(w).own ?? w.platform}`,
    optic: `optic:${w.optic}`,
    muzzle: `muzzle:${w.muzzle}`,
    barrel: `barrel:${w.barrel}`,
    mag: `mag:${w.mag}`,
    ammo: `ammo:${w.ammo}`,
    helmet: `helmet:${l.helmet ?? 'none'}`,
    armor: `armor:${l.vest ?? l.armorClass}`,
    pack: `pack:${l.pack ?? 'ruck'}`,
    shield: `shield:${l.shieldTier}`,
    gadget: `gadget:${l.gadget ?? 'banana'}`,
    melee: `melee:${l.melee ?? 'pan'}`
  };
}

/** Puts a piece in its place, without asking who owns it. */
export function put(l: LifterLoadout, key: string): void {
  const [kind, id] = key.split(':') as [GearKind, string];
  if (kind === 'armor') {
    // A vest with a trick counts as the plainest one wherever only the armor class is asked for.
    l.armorClass = (Number(id) || 2) as LifterLoadout['armorClass'];
    l.vest = Number(id) ? undefined : (id as VestId);
  } else if (kind === 'helmet') l.helmet = id as HelmetId;
  else if (kind === 'pack') l.pack = id as PackId;
  else if (kind === 'gadget') l.gadget = id as GadgetId;
  else if (kind === 'melee') l.melee = id as MeleeId;
  else if (kind === 'shield') l.shieldTier = Number(id) as LifterLoadout['shieldTier'];
  else if (kind === 'gun') {
    const its = OWN_GUNS[id];
    l.weapon.platform = its?.gun ?? (id as WeaponPlatformId);
    if (its) l.weapon.own = id;
    else delete l.weapon.own;
  }
  else (l.weapon as unknown as Record<string, string>)[kind] = id;
}

const FREE_KEY: Record<GearKind, string> = worn(freeKit());

const PLAIN_VEST: Record<string, string> = { padded: '2', plates: '3', ceramic: '4', plated: '5' };
/** The piece that somebody wears, by what it looks like (`entities/worn.ts`). */
export function keyOf(id: WornId): string {
  const { slot } = WORN[id];
  return slot === 'vest' ? `armor:${PLAIN_VEST[id] ?? id}` : `${slot}:${id === 'cage' ? 'canary' : id}`;
}

const store = (p: LifterProfile): Record<string, number> => (p.hideout.armory ??= {});

/** How many of a piece are at home, worn or not. Free ones never run out. */
export const owned = (p: LifterProfile, key: string): number => (gear(key)?.price === 0 ? Infinity : (store(p)[key] ?? 0));

export function add(p: LifterProfile, key: string, n = 1): void {
  if (!gear(key)?.price) return;
  const s = store(p);
  s[key] = Math.max(0, Math.min(gear(key)!.own ? 1 : Infinity, (s[key] ?? 0) + n));
  if (!s[key]) delete s[key];
}

/** Whose guns are at home here now. */
export const trophies = (p: LifterProfile): string[] => OWN_GEAR.filter((x) => owned(p, x.key)).map((x) => x.id);

/** Buys a piece and puts it on. */
export function buy(p: LifterProfile, key: string): boolean {
  const it = gear(key);
  if (!it || it.own || p.credits < it.price) return false;
  p.credits -= it.price;
  add(p, key);
  put(p.loadout, key);
  return true;
}

export function equip(p: LifterProfile, key: string): boolean {
  if (!owned(p, key)) return false;
  put(p.loadout, key);
  return true;
}

const PARTS: GearKind[] = ['optic', 'muzzle', 'barrel', 'mag', 'ammo'] satisfies PartKind[];
/** True for a part that is chosen but does not go on the gun in hand. It stays at home. */
const idle = (l: LifterLoadout, kind: GearKind, id: string): boolean => PARTS.includes(kind) && !suits(l.weapon.platform, kind as PartKind, id);

/** Pieces of a kit that cost something. */
export const pieces = (l: LifterLoadout): Gear[] =>
  (Object.entries(worn(l)) as [GearKind, string][])
    .filter(([kind, key]) => !idle(l, kind, key.slice(kind.length + 1)))
    .map(([, key]) => gear(key)!)
    .filter((x) => x && x.price > 0);

export const medsWorth = (m: MedPouch): number => (Object.keys(MED_PRICE) as (keyof MedPouch)[]).reduce((a, k) => a + m[k] * MED_PRICE[k], 0);
export const kitWorth = (l: LifterLoadout): number => pieces(l).reduce((a, x) => a + x.price, 0) + medsWorth(l.meds);
export const insurePrice = (l: LifterLoadout): number => Math.round((pieces(l).reduce((a, x) => a + x.price, 0) * INSURE) / 10) * 10;

/** What it costs to fill the medicine pouch up. */
export function fillPrice(m: MedPouch): number {
  return (Object.keys(MED_FULL) as (keyof MedPouch)[]).reduce((a, k) => a + Math.max(0, MED_FULL[k] - m[k]) * MED_PRICE[k], 0);
}

/** Fills it up. False when nothing was missing. */
export function fillMissing(p: LifterProfile): boolean {
  if (!fillPrice(p.loadout.meds)) return false;
  for (const k of Object.keys(MED_FULL) as (keyof MedPouch)[]) p.loadout.meds[k] = Math.max(MED_FULL[k], p.loadout.meds[k]);
  return true;
}

/**
 * After dying in one's own gear: every piece worn is gone, unless it was insured. What is gone is
 * replaced by the next one at home, or by the free piece. Returns the lost pieces.
 */
export function loseKit(p: LifterProfile): Gear[] {
  const gone = p.loadout.insured ? [] : pieces(p.loadout);
  const plain = gone.find((x) => x.own)?.own?.gun;
  // Somebody's own gun is with them again. The next best thing is one of its kind.
  p.hideout.lastKit = JSON.stringify(plain ? { ...p.loadout, weapon: { ...p.loadout.weapon, own: undefined } } : p.loadout);
  for (const x of gone) {
    add(p, x.key, -1);
    if (owned(p, x.key)) continue;
    put(p.loadout, x.own && owned(p, `gun:${plain}`) ? `gun:${plain}` : FREE_KEY[x.kind]);
  }
  p.loadout.meds = { shieldCell: 0, bandage: 0, tourniquet: 0, splint: 0, medkit: 0 };
  p.loadout.insured = false;
  return gone;
}

function last(p: LifterProfile): LifterLoadout | null {
  try {
    return p.hideout.lastKit ? (JSON.parse(p.hideout.lastKit) as LifterLoadout) : null;
  } catch {
    return null;
  }
}

/** What it costs to stand in the last lost kit again; 0 when there is nothing to buy. */
export function rebuyPrice(p: LifterProfile): number {
  const l = last(p);
  if (!l) return 0;
  const missing = pieces(l).filter((x) => !owned(p, x.key));
  const meds = (Object.keys(MED_PRICE) as (keyof MedPouch)[]).reduce((a, k) => a + Math.max(0, l.meds[k] - p.loadout.meds[k]) * MED_PRICE[k], 0);
  return missing.reduce((a, x) => a + x.price, 0) + meds;
}

export function rebuy(p: LifterProfile): boolean {
  const l = last(p);
  const cost = rebuyPrice(p);
  if (!l || p.credits < cost) return false;
  p.credits -= cost;
  for (const x of pieces(l)) if (!owned(p, x.key)) add(p, x.key);
  const meds = { ...p.loadout.meds };
  for (const k of Object.keys(meds) as (keyof MedPouch)[]) meds[k] = Math.max(meds[k], l.meds[k]);
  p.loadout = { ...l, weapon: { ...l.weapon }, meds, insured: false };
  delete p.hideout.lastKit;
  return true;
}

/** Saves from before the armory: what was worn is owned. The better vests used to come with a helmet. */
export function giveWorn(p: LifterProfile): void {
  if (!p.hideout.armory) {
    p.hideout.armory = {};
    for (const x of pieces(p.loadout)) add(p, x.key);
  }
  if (p.loadout.helmet) return;
  p.loadout.helmet = 'none';
  if (!store(p)['armor:4'] && !store(p)['armor:5']) return;
  add(p, 'helmet:crag');
  if (p.loadout.armorClass >= 4) p.loadout.helmet = 'crag';
}

/** Every piece worn has to be at home; a save that was changed elsewhere may say otherwise. */
export function checkWorn(p: LifterProfile): void {
  for (const [kind, key] of Object.entries(worn(p.loadout))) if (!gear(key) || !owned(p, key)) put(p.loadout, FREE_KEY[kind as GearKind]);
}

// ------------------------------------------------------------------ gear that lies in the valley

const SIZE: Record<GearKind, [number, number]> = { gun: [3, 1], optic: [1, 1], muzzle: [1, 1], barrel: [2, 1], mag: [1, 1], ammo: [1, 1], helmet: [2, 2], armor: [2, 2], pack: [2, 2], shield: [1, 2], gadget: [1, 1], melee: [1, 2] };
let serial = 0;

/** A piece of gear as a thing in a bag. Carried home it goes to the armory. */
export function gearItem(key: string): LootItem {
  const x = gear(key)!;
  const rarity: LootRarity = x.own ? 'mythic' : x.price < 1000 ? 'common' : x.price < 2700 ? 'rare' : x.price < 6000 ? 'epic' : 'mythic';
  const [w, h] = SIZE[x.kind];
  return { id: `gear_${Date.now().toString(36)}_${serial++}`, templateId: `gear:${x.key}`, name: x.name, category: 'weapon_part', rarity, w, h, value: Math.round((x.price * 0.5) / 10) * 10, description: `${x.own ? 'There is only one. ' : ''}${x.line} Yours if you get home.` };
}

export const isGear = (i: Pick<LootItem, 'templateId'>): boolean => i.templateId.startsWith('gear:');
export const gearKey = (i: Pick<LootItem, 'templateId'>): string => i.templateId.slice(5);
export const isGun = (i: Pick<LootItem, 'templateId'>): boolean => i.templateId.startsWith('gear:gun:');

const FINDS: [string, number][] = [
  ['optic:holo', 5],
  ['optic:scope4x', 2],
  ['optic:weathercock', 0.8],
  ['optic:seats', 0.6],
  ['optic:orb', 0.3],
  ['muzzle:comp', 4],
  ['muzzle:suppressor', 2],
  ['muzzle:loud', 0.7],
  ['muzzle:breath', 0.5],
  ['muzzle:cosy', 0.6],
  ['barrel:compact', 4],
  ['barrel:precision', 2],
  ['barrel:trombone', 0.4],
  ['barrel:corkscrew', 0.4],
  ['barrel:candles', 0.5],
  ['mag:mag30', 5],
  ['mag:drum45', 2],
  ['mag:pig', 0.8],
  ['mag:lunch', 0.7],
  ['mag:bowl', 0.6],
  ['mag:jack', 0.5],
  ['ammo:hp_flesh', 4],
  ['ammo:ap_m', 3],
  ['ammo:emp_ion', 3],
  ['ammo:rubber', 2.5],
  ['ammo:honey', 2],
  ['ammo:popcorn', 2],
  ['ammo:hot', 1.6],
  ['armor:3', 3],
  ['armor:4', 1],
  ['armor:doctor', 0.8],
  ['armor:band', 0.7],
  ['armor:coils', 0.5],
  ['armor:blast', 0.4],
  ['helmet:crag', 2.5],
  ['helmet:slag', 1.2],
  ['helmet:ears', 0.9],
  ['helmet:deep', 0.5],
  ['helmet:borrowed', 0.4],
  ['helmet:canary', 0.3],
  ['pack:trip', 1.5],
  ['pack:party', 0.8],
  ['pack:sink', 0.8],
  ['pack:rainy', 0.6],
  ['pack:kettle', 0.5],
  ['shield:2', 2],
  ['gadget:duck', 1.5],
  ['gadget:globe', 0.9],
  ['gadget:disco', 0.6],
  ['melee:bread', 2.5],
  ['melee:trout', 1.6],
  ['melee:plunger', 1],
  ['melee:bell', 0.8],
  ['melee:gnome', 0.5],
  ['gun:clerk9', 6],
  ['gun:biscuit45', 5],
  ['gun:gatecrash12', 4],
  ['gun:farmhand30', 4],
  ['gun:postman5', 3.5],
  ['gun:porter60', 2.5],
  ['gun:vesper9', 2],
  ['gun:kestrel12', 1],
  ['gun:twiceshy', 2],
  ['gun:bellringer', 1],
  ['gun:sawtooth', 0.6],
  ['gun:cloudburst', 0.6],
  ['gun:livewire', 0.4],
  ['gun:millrace', 0.4],
  ['gun:hush', 1],
  ['gun:riveter', 0.7],
  ['gun:stoker', 0.6],
  ['gun:breakwater', 0.25]
];

export function findGear(): LootItem {
  let r = Math.random() * FINDS.reduce((a, x) => a + x[1], 0);
  for (const [k, n] of FINDS) {
    r -= n;
    if (r <= 0) return gearItem(k);
  }
  return gearItem('mag:mag30');
}
