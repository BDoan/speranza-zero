import { WeaponPlatformId } from '../types/game';

/** A gun there is only one of. Nobody sells it: one takes it off whoever carries it, and whoever loses it gives it back. */
export interface OwnGun {
  /** Whose it is, in small letters: this is what is saved. */
  id: string;
  /** What they are called. */
  who: string;
  gun: WeaponPlatformId;
  name: string;
  /** What it can do, in a line for its card. The rest is in `src/combat/own`, under the same id. */
  line: string;
  /** What there is to say about it. */
  quip: string;
}

/** Who carries what. What it looks like is written in `src/entities/wraps.ts`, under the same id. */
const LIST: [who: string, gun: WeaponPlatformId, name: string, quip: string, line?: string][] = [
  ['Mara', 'carbine74', 'Unpaid Tab', 'Every mark on it is a friend who lent Mara money. Once.', 'Every hit on the same enemy adds interest, up to five times.'],
  ['Ilse', 'ferro308', 'Count to Three', 'Most people leave at two.', 'Every third hit counts double and throws them back.'],
  ['Bruno', 'riveter', 'Call-Out Fee', 'The gun is free. Pointing it at you costs extra.', '30 scrap for whoever you hit first, 50 for whoever you finish.'],
  ['Tove', 'millrace', 'Leg Day', 'There is no arm day. Arms are for carrying legs.', 'Three hits on the legs, and down they go.'],
  ['Osk', 'vesper9', 'Wet Floor', 'Slippery when wet. Also when dry. It is mostly the gun.'],
  ['Ludo', 'kestrel12', 'Holiday Snaps', 'Wish you were here. A little to the left.'],
  ['Petra', 'carbine74', 'Last Stop', 'Stand clear of the doors. And of the windows. And of Petra.'],
  ['Anselm', 'ferro308', 'Déjà Vu', 'You have read this before.', 'Every hit comes back a little later, nearly half as strong.'],
  ['Rike', 'livewire', 'Power Chord', 'It knows three chords. The third one is murder.'],
  ['Joss', 'kestrel12', 'Plus One', 'Comes with a second strap, in case somebody wants to hold it too.', 'Every hit pulls them closer. For a hug.'],
  ['Nico', 'vesper9', 'Going Viral', 'Side effects are fame, fever and a rash.', 'Every kill brings followers. Ten of them, and it hits half again as hard.'],
  ['Hedda', 'stoker', 'Slow Cooker', 'Six hours on low heat. Do not ask what is in it. Do not ask who.', 'Whoever it touches cooks on for a while. Then the bell rings.'],
  ['Vik', 'carbine74', 'Family Ties', 'HAND WASH ONLY! COLD WATER! VIK MEANS IT!'],
  ['Lenz', 'hush', 'Do Not Disturb', 'The sign is for the sake of the birds. You may be disturbed all day.', 'Hits harder while nobody has noticed, and their friends sleep on.'],
  ['Sanna', 'carbine74', 'Rough Landing', 'The plasters are original parts.', 'Every fifth hit sends them flying. Coming down hurts.'],
  ['Corin', 'sawtooth', 'Timber!', 'He shouts it afterwards. It is more honest that way.', 'Whoever falls takes everybody close by down with them.'],
  ['Amaya', 'ferro308', 'Inner Peace', 'Breathe in. Breathe out. One of you two will stop.', 'Stand still: your shield comes back, and it hits half again as hard.'],
  ['Zuri', 'carbine74', 'Bass Drop', 'If you can hear it, you are at the party. If you can feel it, you are the floor.'],
  ['Noor', 'breakwater', 'Wrong Turn', 'There is a compass in the grip. It points at whoever asked last.'],
  ['Yun', 'vesper9', 'House Rules', 'Rule one: Yun wins. There is no rule two.'],
  ['Greta', 'livewire', 'Second Chance', 'Every machine deserves one. People have had theirs.'],
  ['Oona', 'carbine74', 'Participation Trophy', 'Everybody gets one! Right in the middle!', 'Every miss goes back into the magazine. Well done, everybody!'],
  ['Dalia', 'vesper9', 'Makeover', 'It is not pink. It is the end of the discussion.'],
  ['Suri', 'ferro308', 'Nobody Here', 'This is not a gun. This is a bush with plans.'],
  ['Imani', 'carbine74', 'The Whole Squad', 'Twenty-six gnomes. Every one of them outranks you.'],
  ['Wanda', 'twiceshy', 'Rent Is Due', 'One barrel for the rent. The other one for the deposit.', 'Collects scrap with every hit. Whoever stands still pays double.'],
  ['Mei', 'kestrel12', 'Express Delivery', 'It gets there before the doorbell does.'],
  ['Carla', 'bellringer', 'Word of Mouth', 'You did not hear it from this gun. Everybody else did.'],
  ['Signe', 'riveter', 'Final Notice', 'This is your third letter. There were no other two.', 'What it takes off their shield goes onto yours.'],
  ['Tamsin', 'twiceshy', 'Hold My Soup', 'Famous last words, now with a trigger.', 'The less life you have left, the harder it hits.'],
  ['Ngozi', 'kestrel12', 'Contempt of Court', 'The jury is still out. So is the safety.'],
  ['Runa', 'carbine74', 'Heat Wave', 'Best enjoyed in shorts, at twenty below.'],
  ['Vesna', 'ferro308', 'Exhibit A', 'The string leads to the tin foil. The tin foil leads to you.'],
  ['Otto', 'millrace', 'Long Story', 'Every round reminds him of something. There are a lot of rounds.', 'The longer it talks, the harder it hits. Do not interrupt.'],
  ['Kofi', 'vesper9', 'Personal Best', 'It has run nine thousand miles. You are still reading.', 'Loads itself while you sprint. Every kill gets you your breath back.'],
  ['Haru', 'carbine74', 'Dripping Tap', 'Plip. Plip. Plip. That is not the tap.', 'Another round drips into the magazine about every second.'],
  ['Emil', 'kestrel12', 'From One to Ten', 'Four out of ten. See me after the raid.', 'Every shot gets a grade. Hope for a ten.'],
  ['Idris', 'ferro308', 'Cliffhanger', 'And when they finally pulled the trigger, there was a', 'The last round in the magazine hits like four.'],
  ['Tadeo', 'kestrel12', 'Zero Stars', 'The bread was old, the soup was cold, and the main course was lead.', 'Every kill is a meal and heals you. None of them is good.'],
  ['Sven', 'stoker', 'Bug Spray', 'Kills everything with more than two legs. Sven also checks the chairs.', 'Nearly twice as strong on anything with more than two legs.'],
  ['Baptiste', 'vesper9', 'Buy One, Get One', 'The second one is free. The first one was stolen.', 'Every second round is free.'],
  ['Goran', 'sawtooth', 'Mmmf', 'Mmmf mmf! (He says it is very good.)'],
  ['Jin', 'vesper9', 'Lag', 'It has hit you. You will find out in a second.', 'Hits arrive a second late: all at once, and harder.'],
  ['Mato', 'hush', 'Five More Minutes', 'The safety is a snooze button.'],
  ['Ulf', 'ferro308', 'Small Business', 'It is cold out here. That happens to everything.'],
  ['Casimir', 'ferro308', 'Monologue', 'It could have shot you long ago. It wanted to explain first.', 'The longer you wait before a shot, the harder it hits.'],
  ['Dario', 'cloudburst', 'Surprise Party', 'Everybody jump out and shout! Some of you in pieces!'],
  ['Femi', 'breakwater', 'Big Head', 'His own face, on both sides. Both of them are his good side.'],
  ['The Concierge', 'bellringer', 'Late Checkout', 'We hope you enjoyed your stay. It ends here.', 'Whoever is nearly gone checks out at once.'],
  ['Bellhop', 'vesper9', 'Excess Baggage', 'He packed it himself. He would rather not say what is in it.', 'The fuller your backpack, the harder it hits.']
];

const idOf = (who: string): string => who.replace(/^the /i, '').toLowerCase();
export const OWN_GUNS: Record<string, OwnGun> = Object.fromEntries(
  LIST.map(([who, gun, name, quip, line = 'Hits harder than any you can buy.']) => [idOf(who), { id: idOf(who), who, gun, name, line, quip }])
);

/** The gun of the one who is called this: "Mara", "The Concierge". */
export const ownGun = (who: string): OwnGun | undefined => OWN_GUNS[idOf(who)];

/** How much harder such a gun hits than the same one out of the shop. */
export const OWN_FORCE = 1.15;

const REUNIONS = ['There were tears.', 'There was cake.', 'It gets to sleep in the bed tonight.', 'You were never mentioned.', 'It has been told not to talk to strangers.', 'They have a lot to catch up on.', 'It did not say goodbye.'];

/** The player went down with it. */
export const giveBack = ({ id, who, name }: OwnGun): string => `${who} has ${name.toUpperCase()} back. ${REUNIONS[(id.charCodeAt(0) + id.length) % REUNIONS.length]}`;
