/**
 * Who is who. Every name in the valley belongs to one person with a body, a face and clothes of their
 * own, so Mara always looks like Mara. The cast is written by hand, to be told apart from afar: one
 * line of words per person. Strangers are mixed from two of these lines.
 */
import { Outfit } from './people';
import { BEARDS, Dress, HATS, PAINTS, Paint, Print, PRINTS, Slot, TOPS, wardrobe } from './wardrobe';
import { WORN, Worn, wornFor, WornId, WornSlot } from './worn';

/** Main colour, second colour, trousers, leather, accent. */
const PALETTES: Record<string, [string, string, string, string, string]> = {
  lifter: ['#4f8a92', '#e8dcc4', '#3d444c', '#5f3f29', '#ee6c2d'],
  rust: ['#a8492f', '#e9d7b4', '#3f4a50', '#5a3a26', '#2fa7a0'],
  glacier: ['#7fb2c6', '#f1ede2', '#35485c', '#6a4a34', '#e2542e'],
  denim: ['#3e5f86', '#c94a33', '#3e5f86', '#4a3526', '#e8c43c'],
  teal: ['#1f7d7a', '#e6c25a', '#3a3a40', '#6b4a30', '#f06a3a'],
  hivis: ['#ee6a1e', '#d3d8d9', '#34363a', '#2a2a2c', '#d2e82e'],
  lagoon: ['#1b9db1', '#f6d350', '#e9dfc8', '#a5633c', '#ee5f6a'],
  sunflower: ['#e8b024', '#2f4a5a', '#2f3f48', '#3a2c22', '#e5482d'],
  bordeaux: ['#6d2233', '#d8b56a', '#2e2a30', '#4a2f22', '#e8dcc0'],
  neon: ['#d8308a', '#26242b', '#2b2a33', '#1d1c20', '#38d6c8'],
  desert: ['#c9a26a', '#7a3b26', '#5a5140', '#6b4428', '#2c8f8a'],
  lime: ['#a8d22e', '#23282c', '#2b3136', '#d9d9d2', '#ee4f92'],
  folkred: ['#b3262d', '#f3ead6', '#2b3550', '#5a3724', '#f0b93a'],
  ember: ['#2c2c30', '#e8601e', '#3b393e', '#2a211c', '#f47a24'],
  moss: ['#43583a', '#8a9b62', '#2f342c', '#4d3a28', '#d9b23f'],
  pilot: ['#7a4e2c', '#ead9b8', '#5b5a4a', '#4f3220', '#d8402f'],
  lumber: ['#b02a2a', '#1f1d1f', '#34507a', '#6a4426', '#e6b23c'],
  violet: ['#5d3f8c', '#e3b93f', '#37304a', '#4a3226', '#4fd0c0'],
  raver: ['#ee429a', '#2fc6da', '#2a2350', '#e4e4e4', '#efe03a'],
  sand: ['#d8c39a', '#9b7a4a', '#8c7a5a', '#6b4a2e', '#3f78a8'],
  mint: ['#8fd0b5', '#f7f1e3', '#5a6b78', '#8a5a3a', '#f27059'],
  petrol: ['#1f5266', '#e08a3a', '#2a3a42', '#3a2a20', '#f0d060'],
  candy: ['#e996ac', '#f4f0ea', '#4a5f9a', '#a83a4a', '#f0c94a'],
  ivory: ['#e8dfcc', '#c9a24a', '#3a3436', '#5c3a28', '#8f2f3f'],
  forest: ['#4f6a3c', '#26331f', '#6b7350', '#3c2f22', '#e8892b'],
  plum: ['#6e2f5a', '#e6a0b0', '#2f2a36', '#3a2622', '#f0c24a'],
  signal: ['#cf302b', '#efebe2', '#26272d', '#1f1e20', '#efebe2'],
  witch: ['#33293f', '#7b4fc0', '#2b2433', '#221a1c', '#94d03c'],
  acid: ['#cbe035', '#3b2a55', '#3b2a55', '#2a2622', '#f45a2a'],
  carrot: ['#e07a26', '#5b2a6a', '#3a3038', '#5a3420', '#2ab0a0'],
  ice: ['#d9e1e4', '#3a8fd0', '#3f4c5a', '#39393e', '#f46a2a'],
  army: ['#76775a', '#43432f', '#6d6c50', '#3f3226', '#c94a2a'],
  navy: ['#1f2f4f', '#f0e9da', '#3c3f48', '#3a2a20', '#c9302c'],
  volt: ['#2458cc', '#f28a24', '#1a1c24', '#e6e6e2', '#f28a24'],
  indigo: ['#2e3a78', '#e9e2d0', '#23263a', '#3a2a24', '#d94a3a'],
  scholar: ['#7a6a48', '#d9cdb0', '#4a3a30', '#6b3f24', '#3f7a5a'],
  coal: ['#3a3c41', '#c99a3a', '#2c2c30', '#2a211d', '#c99a3a'],
  terra: ['#b5583a', '#f0dcb8', '#40546a', '#5c3a26', '#3f8f7a'],
  fjord: ['#3f5a7a', '#c9b08a', '#5a4a3a', '#4a3322', '#d0482f'],
  velvet: ['#7a1f3a', '#e8d0a8', '#1f1d24', '#1f1a1a', '#e8b84a'],
  welder: ['#6a6d70', '#c8362c', '#4a4c50', '#2c2624', '#f0a030'],
  asphalt: ['#8a9096', '#43484f', '#3a3f45', '#24262a', '#f45030'],
  earth: ['#8a5a3a', '#d0b890', '#5a4a3a', '#4a3222', '#4a9aa0'],
  arctic: ['#c8d0cc', '#8a4a2a', '#3a4a50', '#3a2a22', '#f06a28'],
  crimson: ['#26262b', '#b8202f', '#232327', '#1a1718', '#c5283a'],
  party: ['#f2694c', '#2f50c4', '#3a5a8a', '#ece6da', '#f5d84a'],
  gold: ['#1f8a80', '#f2c83a', '#2f4a4a', '#5a3a24', '#f2c83a'],
  grand: ['#a01c2c', '#dba83a', '#25222a', '#1c1719', '#1d1a1f']
};

const HAIR: Record<string, string> = {
  black: '#16110f', darkbrown: '#2c1d15', brown: '#4a3020', chestnut: '#643a20', auburn: '#80381b', ginger: '#b4541d', blond: '#b98f52', straw: '#d8bb82',
  grey: '#85807a', white: '#d6d2ca', teal: '#1fa39a', pink: '#e04a94', green: '#5fae2c', purple: '#6a3aa0', blue: '#2b5fc0', red: '#b81f26', orange: '#e06a1c'
};
const NATURAL: Record<Folk, string[]> = {
  cau: ['darkbrown', 'brown', 'chestnut', 'auburn', 'ginger', 'blond', 'straw'],
  afr: ['black', 'black', 'darkbrown'],
  asi: ['black', 'black', 'darkbrown', 'brown']
};
const EYES: Record<Folk, string[]> = {
  cau: ['#5b7f96', '#6f8a5a', '#5a3c22', '#7a5a34', '#7d8a92'],
  afr: ['#3a2212', '#4a2c18', '#2c1a10'],
  asi: ['#3a2415', '#2e1c12', '#4e3320']
};

type Folk = 'cau' | 'afr' | 'asi';
type Build = 'thin' | 'slim' | 'fit' | 'strong' | 'broad' | 'heavy' | 'soft';
/** Muscle and weight, -1 to 1. */
const BUILDS: Record<Build, [number, number]> = { thin: [-0.35, -0.95], slim: [0, -0.5], fit: [0.45, -0.15], strong: [1.05, 0.15], broad: [0.75, 0.6], heavy: [0.15, 1.05], soft: [-0.4, 0.5] };

/**
 * One line each: sex, age, where from, build, height, then pieces, prints, palette, hair colour and
 * paint in any order. `up`: goggles on the forehead. `tucked`: shirt in the trousers. `shaved`, `bald`,
 * `stubble`. `free`: carries nothing on the back, `plate`: wears armour. `bare`: no light on the arm. `dye:hat:#dba83a`: this colour and no other.
 */
const CAST: Record<string, string> = {
  Mara: 'f 31 cau fit 1.02 coat slim boots shafts brim waves shemagh satchel rust ginger free',
  Ilse: 'f 68 cau slim .94 jumper puffer breeches boots shafts bobble beanie glasses bun bedroll glacier white free',
  Bruno: 'm 48 cau heavy 1.04 dungarees boots cap crop beard pouches denim darkbrown free',
  Tove: 'f 24 cau strong 1.08 tank cargo boots braid gloves paint:band:#c4322a teal straw plate',
  Osk: 'm 39 asi broad 1.0 boiler boots crop respirator headset hivis black plate',
  Ludo: 'm 27 cau thin 1.06 shirt top:splash shorts sneakers bucket mop glasses lagoon blond free',
  Petra: 'f 44 afr broad .98 parka cargo boots beanie curly scarf sunflower black',
  Anselm: 'm 74 cau thin 1.03 robe breeches boots longbeard bald satchel bordeaux white free',
  Rike: 'f 22 asi slim .93 jacket slim boots mohawk patch paint:bars:#38d6c8 neon pink free',
  Joss: 'm 33 afr fit 1.08 jumper poncho over:zigzag breeches boots shafts brim crop goatee desert black free',
  Nico: 'm 19 cau slim .97 tee top:stripes shorts sneakers fringe headset visor lime green',
  Hedda: 'f 58 cau heavy .96 jumper top:zigzag breeches boots shafts kerchief braid paint:bars:#f3ead6 folkred grey pouches free',
  Vik: 'm 35 cau strong 1.12 tank cargo boots bald beard paint:half:#e8601e pouches gloves ember auburn plate',
  Lenz: 'm 52 cau thin 1.1 jumper cloak slim boots brim pony stubble moss grey free',
  Sanna: 'f 29 asi+cau fit 1.0 jacket breeches boots shafts flyer bob goggles up scarf pilot black',
  Corin: 'm 28 afr+cau fit 1.0 shirt top:plaid jeans boots curly moustache lumber darkbrown plate',
  Amaya: 'f 36 cau+asi slim .98 robe slim boots bun headset satchel paint:dots:#e3b93f violet black free',
  Zuri: 'f 26 afr fit 1.04 tee puffer over:chevron slim sneakers afro visor raver black free',
  Noor: 'f 33 cau+asi thin 1.01 shirt cloak breeches boots shafts long shemagh goggles sand darkbrown free',
  Yun: 'f 72 asi thin .87 parka cargo boots bucket pageboy glasses mint white satchel free',
  Greta: 'f 41 cau strong 1.03 boiler boots pony goggles up pouches petrol auburn plate',
  Oona: 'f 20 cau soft .95 jumper top:stripes shorts sneakers bob scarf candy pink',
  Dalia: 'f 30 afr+cau slim 1.03 coat breeches boots shafts long glasses scarf ivory darkbrown free',
  Suri: 'f 23 asi fit .92 tee cargo bottom:camo sneakers slick mask gloves forest black plate',
  Imani: 'f 46 afr strong 1.06 jacket cargo boots shaved headset paint:dots:#f0c24a plum black plate',
  Wanda: 'f 62 cau broad .97 shirt top:plaid puffer jeans boots cap pony folkred grey free',
  Mei: 'f 28 asi thin .96 jacket top:chevron slim sneakers bun mask signal black',
  Carla: 'f 37 cau heavy 1.0 dungarees sneakers curly kerchief gold chestnut pouches free',
  Signe: 'f 55 cau thin 1.09 coat slim boots shafts brim long witch white bedroll free',
  Tamsin: 'f 25 cau fit .99 tank shorts boots shafts mohawk gloves paint:claw:#3b2a55 acid orange',
  Ngozi: 'f 64 afr heavy .95 jumper poncho over:plaid breeches boots kerchief bun glasses carrot grey free',
  Runa: 'f 21 cau slim .94 parka slim sneakers bobble beanie pageboy respirator ice straw',
  Vesna: 'f 50 cau fit 1.02 shirt top:camo cargo bottom:camo boots tucked beanie bob patch army brown plate',
  Otto: 'm 70 cau heavy .96 jumper jeans boots cap crop moustache glasses navy white bedroll free',
  Kofi: 'm 24 afr thin 1.11 tank shorts sneakers crop visor headset volt black free',
  Haru: 'm 30 asi slim 1.0 robe top:thin breeches boots shafts bun goatee indigo black bedroll free',
  Emil: 'm 22 cau thin .98 shirt slim boots mop glasses satchel scarf tucked scholar brown free',
  Idris: 'm 57 afr strong 1.07 coat cargo boots beanie crop beard coal grey plate',
  Tadeo: 'm 42 cau+asi broad .95 shirt poncho over:stripes jeans boots brim crop moustache terra black free',
  Sven: 'm 36 cau strong 1.13 jumper top:zigzag breeches boots shafts long longbeard paint:band:#2b4a70 fjord blond bedroll free',
  Baptiste: 'm 31 afr fit 1.02 jacket slim boots slick goatee glasses scarf velvet black free',
  Goran: 'm 47 cau heavy 1.09 boiler boots balaclava hat:thin goggles pouches gloves welder brown plate',
  Jin: 'm 26 asi fit 1.01 jacket top:digital cargo sneakers cap crop mask asphalt black plate',
  Mato: 'm 61 cau+asi thin 1.0 shirt cloak slim boots kerchief pony stubble earth grey free',
  Ulf: 'm 56 cau broad 1.05 parka cargo boots flyer beard goggles up arctic ginger',
  Casimir: 'm 34 cau slim 1.09 coat slim boots shafts tophat quiff handlebar patch crimson black free dye:hat:#1e1b21 dye:band:#b8202f',
  Dario: 'm 29 cau fit .99 tee top:splash jeans sneakers bucket mop stubble paint:skull:#ece6da party darkbrown',
  Femi: 'm 38 afr heavy 1.06 jacket top:zigzag jeans sneakers afro visor gold black pouches free'
};

/** People of Cresta. */
const TOWN: Record<string, string> = {
  Odile: 'f 57 cau slim .98 shirt top:dots puffer slim boots bob glasses headset scarf calm rust grey free',
  Bram: 'm 66 cau broad 1.05 dungarees boots bald beard goggles up pouches calm denim white free',
  'Dr. Seva': 'f 43 afr+asi slim 1.0 coat slim boots bun glasses satchel calm ivory black free'
};

/** Those who still run the grand hotel. */
const STAFF: Record<string, string> = {
  'The Concierge': 'm 58 cau slim 1.1 tails bowtie slim boots bell quiff handlebar monocle keys gloves grand grey free dye:shoe:#0d0b0c dye:under:#efe9dd dye:hat:#dba83a dye:band:#1d1a1f dye:scarf:#1d1a1f dye:metal:#dba83a dye:patch:#dba83a dye:palm:#efe9dd dye:tip:#efe9dd',
  Bellhop: 'm 21 cau thin .97 tunic slim boots pillbox crop suitcase gloves grand ginger free dye:shoe:#0d0b0c dye:hat:#a01c2c dye:band:#dba83a dye:metal:#dba83a dye:patch:#dba83a dye:over:#8a5a32 dye:accent:#2f8f8a dye:edge:#e8a0b0 dye:under:#efe9dd dye:palm:#efe9dd dye:tip:#efe9dd'
};

/** A circus that missed the last lift and lives round the station of Cresta now: `src/engine/troupe.ts`. */
const TROUPE: Record<string, string> = {
  Lupe: 'f 33 afr+cau fit 1.0 tails bowtie shorts boots shafts tophat curly calm bare violet auburn free dye:accent:#f2c83a dye:trim:#f2c83a dye:hat:#5d3f8c dye:band:#f2c83a dye:under:#efe9dd dye:scarf:#f2c83a dye:bottom:#26242b dye:shoe:#26242b',
  Arvid: 'm 36 cau strong 1.14 tank top:stripes breeches boots handlebar bald gloves calm bare navy darkbrown free dye:top:#f0e9da dye:trim:#b8202f',
  Henk: 'm 54 cau heavy 1.04 tank cargo boots scarf scarf:plaid moustache bald calm bare terra chestnut free dye:top:#efe9dd dye:scarf:#d8342c dye:bottom:#5a4a3a',
  Grandma: 'f 78 cau soft .91 robe top:dots slim sneakers bun goggles up scarf calm bare candy white free dye:scarf:#ee6c2d dye:shoe:#a8d22e',
  Kit: 'm 23 afr slim 1.0 boiler top:splash sneakers mohawk gloves goggles bowtie calm bare sunflower blue free'
};

/** The player's own lifter. */
const YOU = 'm 38 cau fit 1.03 jacket cargo boots goggles up scarf mop beard lifter brown';

/** Numbers that are always the same for the same word. */
export function dice(word: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** What the lifter's body is made of; a person is the difference to it. */
const REFERENCE: Record<string, number> = { caucasian_male_young: 1, male_young: 1, male_strong: 0.55, male_ideal: 0.5 };
const FULL: Record<Folk, string> = { cau: 'caucasian', afr: 'african', asi: 'asian' };

/** Amounts of the whole-body shapes. */
function bodyOf(sex: 'f' | 'm', age: number, from: Folk[], muscle: number, weight: number, fair: number, bust: number): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (n: string, c: number) => (out[n] = (out[n] ?? 0) + c);
  for (const [n, c] of Object.entries(REFERENCE)) add(n, -c);
  const s = sex === 'f' ? 'female' : 'male';
  const old = clamp((age - 25) / 62, 0, 1);
  for (const a of from) {
    add(`${FULL[a]}_${s}_young`, (1 - old) / from.length);
    add(`${FULL[a]}_${s}_old`, old / from.length);
  }
  add(`${s}_young`, 1 - old);
  add(`${s}_old`, old);
  add(`${s}_${muscle > 0 ? 'strong' : 'slight'}`, Math.abs(muscle) * (1 - old * 0.5));
  add(`${s}_${weight > 0 ? 'heavy' : 'thin'}`, Math.abs(weight));
  add(`${s}_ideal`, fair * (1 - old));
  if (sex === 'f') add('female_bust', bust);
  return out;
}

const HEADS = ['head_oval', 'head_round', 'head_square', 'head_long', 'head_heart', 'head_wedge', 'head_diamond', 'head_wide', 'head_fat'];
/** Features that may stand out, and how far they may go down and up. */
const FEATURES: [string, number, number][] = [
  ['nose_long', -0.6, 1], ['nose_wide', -0.6, 1], ['nose_out', -0.5, 1], ['nose_hump', -0.6, 1], ['nose_curve', -0.6, 0.8], ['nose_up', -0.8, 0.9], ['nose_tip', -0.6, 1],
  ['nose_bridge', -0.6, 1], ['mouth_wide', -0.7, 1], ['mouth_up', -0.5, 0.5], ['lip_low', -0.5, 1], ['lip_top', -0.5, 1], ['chin_wide', -0.7, 1], ['chin_out', -0.6, 1],
  ['chin_long', -0.6, 1], ['chin_jut', -0.4, 0.7], ['chin_cleft', 0, 1], ['jaw', -0.7, 1], ['cheek_bone', -0.5, 1], ['cheek_full', -1, 0.8], ['ear_big', -0.6, 1],
  ['ear_out', -0.5, 1], ['eye_big', -0.6, 0.8], ['eye_open', -0.4, 0.6], ['eye_apart', -0.7, 0.7], ['eye_tilt', -0.8, 0.8], ['brow_down', -0.5, 0.8], ['brow_angle', -0.7, 0.8],
  ['brow_out', -0.3, 1], ['forehead_big', -0.5, 0.8], ['forehead_out', -0.5, 0.7], ['temple', -0.6, 0.6], ['neck_wide', -0.4, 0.5]
];

function faceOf(r: () => number, age: number, from: Folk[], strong: number, calm: boolean): Record<string, number> {
  const out: Record<string, number> = {};
  // A mild mix of everything, then a few things one remembers a face by.
  for (const [n, lo, hi] of FEATURES) out[n] = clamp((r() + r() + r() - 1.5) * 0.62, lo * 0.7, hi * 0.7);
  for (let i = 0; i < 4; i++) {
    const [n, lo, hi] = FEATURES[Math.floor(r() * FEATURES.length)];
    out[n] = r() < 0.62 ? hi * (0.7 + 0.3 * r()) : lo * (0.7 + 0.3 * r());
  }
  out[HEADS[Math.floor(r() * HEADS.length)]] = 0.35 + 0.6 * r();
  out[HEADS[Math.floor(r() * HEADS.length)]] = 0.3 * r();
  if (from.includes('asi')) out.eye_fold = 0.35 + 0.3 * r();
  out.eye_bag = clamp((age - 35) / 60, 0, 0.8) + 0.2 * r();
  out.head_age = clamp((age - 45) / 60, 0, 0.6);
  out.neck_wide += strong * 0.4;
  out.neck_deep = strong * 0.4;
  out.frown = calm ? 0 : 0.25 + 0.5 * r();
  out.squint = calm ? 0.1 : 0.15 + 0.3 * r();
  out.mouth_smile = calm ? 0.55 : -0.2 + 0.4 * r();
  return out;
}

/** The skin that comes closest. */
function skinOf(sex: 'f' | 'm', age: number, from: Folk, skins: string[]): string {
  const s = sex === 'f' ? 'female' : 'male';
  const want = age < 38 ? ['young', 'middleage', 'old'] : age < 60 ? ['middleage', 'old', 'young'] : ['old', 'middleage', 'young'];
  return want.map((a) => `${a}_${FULL[from]}_${s}`).find((n) => skins.includes(n)) ?? skins[0];
}

const DYED = new Set(['teal', 'pink', 'green', 'purple', 'blue', 'red', 'orange']);

/** Hair that hangs out below any hat. */
const HANGS = ['long', 'pony', 'braid', 'bob', 'waves'];
/** Under a hat that covers the ears there is no room for hair, and under a cloth before the face none for a beard. */
function tuck(pieces: string[]): string[] {
  const has = (...any: string[]): boolean => any.some((p) => pieces.includes(p));
  const hair = has('balaclava', 'flyer') ? wardrobe().hair : [];
  const beards = has('balaclava', 'mask') ? BEARDS : [];
  return pieces.filter((p) => !(hair.includes(p) && !HANGS.includes(p)) && !beards.includes(p));
}

/** Reads a line of the cast. `mark`: the colour of the light on the arm, for friend and foe. */
export function read(line: string, name: string, armor = 2, mark = ''): Outfit {
  const w = line.split(' ');
  const has = (x: string) => w.includes(x);
  const all = wardrobe();
  const r = dice(name);
  const sex = w[0] as 'f' | 'm';
  const age = Number(w[1]);
  const from = w[2].split('+') as Folk[];
  const [muscle, weight] = BUILDS[w[3] as Build];
  const size = Number(w[4]);
  const calm = has('calm');
  const pieces = w.slice(5).filter((x) => all.pieces.includes(x));
  const palette = PALETTES[w.slice(5).find((x) => x in PALETTES) ?? 'rust'];
  const [main, second, legs, leather, accent] = palette;
  const color = w.slice(5).reverse().find((x) => x in HAIR && !(x in PALETTES)) ?? 'brown';
  const hair = HAIR[color];

  // What goes without saying.
  const top = pieces.find((p) => TOPS.includes(p)) ?? 'tee';
  pieces.push('hands', ...(has('bare') ? [] : ['armband']));
  if (['tee', 'tank', 'dungarees'].includes(top)) pieces.push('forearms');
  if (top === 'tank') pieces.push('shoulders');
  if (has('shorts')) pieces.push('legs');
  if (top === 'coat' || top === 'robe') pieces.push('chest');
  const hat = pieces.find((p) => HATS.includes(p));
  const mane = pieces.find((p) => all.hair.includes(p));

  // The palette is dealt out a little differently to everybody.
  const deal = r();
  const cloth: Partial<Record<Slot, string>> = {
    top: main, trim: second, under: deal < 0.5 ? second : '#d8cfbe', bottom: legs, patch: deal < 0.4 ? leather : shade(legs, 0.7),
    shoe: has('sneakers') ? (deal < 0.5 ? second : accent) : leather, sole: has('sneakers') ? '#e9e4d8' : '#241f1c',
    hat: deal < 0.55 ? accent : second, band: deal < 0.55 ? second : main, scarf: accent, edge: second, over: pieces.includes('cloak') ? main : accent,
    strap: leather, metal: '#86837c', accent, lens: deal < 0.3 ? '#1a1c20' : deal < 0.65 ? accent : '#7a4a20',
    hair, beard: hair, brow: DYED.has(color) ? '#33241a' : hair, scalp: hair, jaw: DYED.has(color) ? '#33241a' : hair,
    eye: EYES[from[0]][Math.floor(r() * EYES[from[0]].length)]
  };
  if (pieces.includes('cloak') || pieces.includes('poncho')) cloth.top = has('cloak') ? second : shade(main, 0.75);
  if (cloth.over === cloth.top) cloth.over = second;
  if (pieces.includes('poncho')) cloth.over = main;
  if (has('gloves') || (!calm && deal > 0.45 && !['tank', 'tee'].includes(top))) {
    cloth.palm = shade(leather, 0.8);
    if (deal < 0.75) cloth.tip = cloth.palm;
  }
  const tints = from.length > 1 && from[0] !== 'afr' ? ['#e6cdb8', '#d2ae94', '#c49c80'] : from[0] === 'cau' ? ['#ffffff', '#f3e4da', '#fbeae2'] : from[0] === 'asi' ? ['#ffffff', '#efdcca', '#e2c8b0'] : ['#ffffff', '#e2d2c6', '#f4e6dc'];
  cloth.skin = tints[Math.floor(r() * tints.length)];

  const prints: Partial<Record<Slot, Print>> = {};
  let paint: Dress['paint'];
  for (const x of w) {
    const [slot, what, dye] = x.split(':');
    if (!what) continue;
    if (slot === 'paint' && PAINTS.includes(what as Paint)) paint = { kind: what as Paint, color: dye };
    else if (slot === 'dye') cloth[what as Slot] = dye;
    else if (PRINTS.includes(what as Print)) prints[slot as Slot] = what as Print;
  }

  const bearded = pieces.some((p) => BEARDS.includes(p));
  const shaven = has('bald') ? 0.06 : has('shaved') ? 0.62 : 1;
  const dress: Dress = {
    body: bodyOf(sex, age, from, muscle + (r() - 0.5) * 0.2, weight + (r() - 0.5) * 0.2, 0.3 + 0.5 * r(), 0.1 + 0.6 * r()),
    face: faceOf(r, age, from, Math.max(0, muscle), calm),
    size,
    pieces: tuck(pieces),
    skin: skinOf(sex, age, from[0], all.skins),
    dyes: cloth,
    prints,
    scalp: mane === 'mohawk' ? 0.4 : mane || shaven < 1 ? shaven : 0.75,
    jaw: sex === 'f' ? 0 : bearded ? 0.7 : has('stubble') ? 0.55 : 0.12 + 0.3 * r(),
    paint,
    tucked: has('tucked'),
    raised: has('up'),
    dirt: calm ? 0.25 : 0.5 + 0.5 * r()
  };
  return { dress, worn: gearOf(r, armor, pieces, has('plate'), has('free'), !!hat), jacket: main, pack: deal < 0.5 ? accent : second, head: cloth.hat!, mark: mark || accent };
}

/** Vest, backpack and helmet, as far as they fit over these clothes. */
function gearOf(r: () => number, armor: number, pieces: string[], plate: boolean, free: boolean, hat: boolean): Worn {
  const out: Worn = {};
  const any = (slot: WornSlot): WornId => {
    const all = (Object.keys(WORN) as WornId[]).filter((id) => WORN[id].slot === slot && id !== 'cage');
    return all[Math.floor(r() * all.length)];
  };
  const wide = ['poncho', 'cloak', 'robe', 'puffer', 'parka'].some((p) => pieces.includes(p));
  if (plate && !wide && !pieces.includes('coat')) out.vest = r() < 0.4 ? any('vest') : wornFor(armor).vest;
  if (!free && !wide) out.pack = any('pack');
  if (plate && !hat && armor >= 4 && r() < 0.35) out.helmet = any('helmet');
  return out;
}

function shade(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16);
  const c = [v >> 16, (v >> 8) & 255, v & 255].map((x) => Math.round(clamp(x * k, 0, 255)));
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** Somebody nobody knows: the clothes of one of the cast in the colours of another, on a body of their own. */
export function stranger(seed: string): string {
  const r = dice(seed);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const lines = Object.values(CAST);
  const one = pick(lines).split(' ');
  const sex = one[0];
  const other = pick(lines).split(' ');
  const from = pick(['cau', 'cau', 'afr', 'asi', 'cau+asi', 'afr+cau'] as const);
  const age = Math.round(19 + 55 * r() * r());
  const size = ((sex === 'f' ? 0.96 : 1.02) + (r() - 0.5) * 0.16).toFixed(2);
  const all = wardrobe();
  const coat = Object.keys(PALETTES);
  const shade_ = other.find((x) => coat.includes(x))!;
  const mane = pick(lines.filter((l) => l[0] === sex)).split(' ').find((x) => all.hair.includes(x));
  const dye = r() < 0.15 ? pick([...DYED]) : age > 58 ? pick(['grey', 'white']) : pick(NATURAL[from.split('+')[0] as Folk]);
  const keep = one.slice(5).filter((x) => !coat.includes(x) && !(x in HAIR) && !all.hair.includes(x) && !x.startsWith('paint'));
  return [sex, age, from, pick(['thin', 'slim', 'fit', 'fit', 'strong', 'broad', 'heavy', 'soft'] as const), size, ...keep, mane ?? '', shade_, dye].filter((x) => x !== '').join(' ');
}

/** What the one with this name looks like. `mark`: light on the arm. */
export function lookOf(name: string, armor = 2, mark = ''): Outfit {
  return read(TOWN[name] ?? STAFF[name] ?? TROUPE[name] ?? CAST[name] ?? stranger(name), name, armor, mark);
}

/** What belongs to a body and not to its clothes. */
const FLESH: Slot[] = ['hair', 'beard', 'brow', 'scalp', 'jaw', 'eye', 'skin'];

/** The clothes of somebody else on this body. Face, hair and beard stay, as far as the clothes leave them to be seen. */
function borrow(me: Dress, theirs: Dress): Dress {
  const grown = (p: string): boolean => BEARDS.includes(p) || wardrobe().hair.includes(p);
  const pieces = [...theirs.pieces.filter((p) => !grown(p)), ...me.pieces.filter(grown)];
  const dyes = { ...theirs.dyes };
  for (const s of FLESH) dyes[s] = me.dyes[s];
  return { ...theirs, body: me.body, face: me.face, size: me.size, skin: me.skin, scalp: me.scalp, jaw: me.jaw, pieces: tuck(pieces), dyes };
}

/** The player's own lifter, in the gear of this armor class. `as`: in the clothes of the one with this name. */
export function yourLook(armorClass: number, as?: string): Outfit {
  const me: Outfit = { ...read(YOU, 'You', armorClass, '#58d0ee'), worn: wornFor(armorClass), pack: '#d98a4a', head: '#e8dcc4' };
  if (!as) return me;
  const { dress, jacket, pack, head } = lookOf(as);
  return { ...me, as, dress: borrow(me.dress, dress), jacket, pack, head };
}

export const CAST_NAMES = Object.keys(CAST);
