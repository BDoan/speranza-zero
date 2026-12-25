import { options } from '../config/tuning';
import type { Score } from './score';

/** Everything the player's lifter can say. Who speaks and how it was recorded: docs/SOUND.md. When he says it: banter.ts. */
export const LINES = {
  // On the way in.
  shopping: "Let's go shopping!",
  morning: 'Morning, robots! Did you miss me?',
  nobody: "Nobody touch anything! That's my job!",
  inout: 'In, grab everything, out. What could go wrong?',
  dreams: 'Empty bag, big dreams!',
  onemore: "One more trip. What's the worst that could happen?",
  weather: 'Here comes the weather!',
  eyebrows: 'Cold! Cold! My eyebrows are crunchy!',
  toes: "I can't feel my toes. Are they still here?",
  // Somebody has noticed him.
  awake: "Oh, now you're awake!",
  browsing: "I'm just browsing!",
  insides: 'Relax! I only want your insides!',
  robbing: "Don't mind me! Just robbing you!",
  except: 'Nothing to see here! Except me!',
  sneaking: 'Hey! I was sneaking!',
  knock: 'Knock knock!',
  bigone: 'Uh oh. Big one!',
  lotofrobot: "That's a lot of robot!",
  gunongun: 'Oh, good. It has a gun on its gun.',
  // Machines that go down.
  double: 'Double scrap!',
  triple: 'Triple toaster!',
  party: 'Scrap party!',
  mechanic: 'Somebody call a mechanic!',
  charge: 'I should charge admission!',
  leaking: "You're leaking, buddy!",
  inwarranty: 'Right in the warranty!',
  spider: 'Bad spider! Bad!',
  grounded: "You're grounded!",
  strike: 'Strike!',
  assembly: 'Some assembly required!',
  dropped: 'Oops! You dropped your everything!',
  stayscrap: 'And stay scrap!',
  recycled: 'Recycled!',
  next: 'Next!',
  boop: 'Boop!',
  nap: 'Nap time!',
  reset: 'Factory reset!',
  off: "I turned it off. You're welcome!",
  toasternow: "Who's the toaster now?",
  deposit: "That's coming out of your deposit!",
  warranty: 'Warranty void!',
  timber: 'Timberrr!',
  trips: "That's gonna take two trips!",
  kitty: 'Bad kitty!',
  // Guns and gear with a will of their own.
  dinner: 'Dinner is served!',
  slices: 'Who ordered slices?',
  bill: 'Here comes the electric bill!',
  unplugged: 'Unplugged!',
  catch: 'Catch!',
  delivery: 'Special delivery!',
  subtle: 'Subtle.',
  wearit: 'You break it, you wear it!',
  tea: "Tea's ready!",
  birdie: 'Thanks, birdie!',
  beep: 'Beep. Boop. Fellow robot.',
  hair: 'My hair! My beautiful hair!',
  pop: 'Pop goes the robot!',
  tada: 'Ta-daaa! Thank you, thank you!',
  honk: 'Honk, honk! Coming through!',
  future: 'I see scrap in your future!',
  cheers: 'Cheers!',
  // Other people.
  backpack: 'Dibs on the backpack!',
  hat: 'Nothing personal! I just like your hat!',
  hobby: "Should've picked a different hobby!",
  allergic: "Don't shoot! I'm allergic!",
  easy: "Easy! I'm not here to fight!",
  close: 'Stay close. We go together.',
  friends: "Let's be friends. You carry the heavy stuff.",
  // Trouble.
  thought: 'Hold that thought!',
  refill: 'Refill, please!',
  commercial: 'Commercial break!',
  designed: 'Who designed this thing?',
  click: 'Click? Click is bad!',
  throwit: 'Empty! Can I throw it?',
  kidney: 'Ow! My favorite kidney!',
  paidoff: 'Hey! I just paid that off!',
  blood: "It's fine! I've got more blood at home!",
  medic: "Medic! Oh, right. That's me.",
  red: "I'm leaking! Is red bad?",
  floor: 'Found the floor!',
  stairs: 'Stairs are for cowards! Ow.',
  sky: 'Missed me, sky!',
  missed: 'Ha! Missed!',
  slow: 'Too slow!',
  used: 'Good as used.',
  expired: 'Mmm. Expired.',
  // What he finds.
  shiny: 'Ooh, shiny!',
  keepers: 'Finders keepers!',
  jackpot: 'Jackpot!',
  coming: "You're coming home with me!",
  junk: 'Junk. Beautiful junk.',
  notsandwich: "Is it a sandwich? It's not a sandwich.",
  grandma: "Grandma's gonna love this.",
  outfit: 'This goes with nothing I own. Perfect.',
  bagno: 'My bag says no. My heart says more.',
  rent: "That's rent! No. That's half of rent.",
  // Nobody is listening.
  lostsandwich: 'Has anybody seen my sandwich?',
  lost: "I'm not lost. I'm exploring. Loudly.",
  horoscope: 'My horoscope said no robots today.',
  hide: 'If I were a toaster, where would I hide?',
  curtains: 'Nice place. Needs curtains. And fewer murder robots.',
  echo: 'Echo! Hm. Nothing. Rude.',
  snacks: 'Note to self: bring snacks.',
  stove: 'Did I leave the stove on? Do I have a stove?',
  twosandwiches: 'I should have packed two sandwiches.',
  // A hotel without guests.
  fancy: 'Fancy! Should I wipe my boots? Nah.',
  service: 'Room service!',
  breakfast: 'Is breakfast included?',
  manager: "I'd like to speak to the manager!",
  soap: 'Ooh. Free soap.',
  smell: 'Do I smell a sandwich?',
  table: 'Table for one!',
  dance: 'May I have this dance?',
  having: "I'll have what the robot's having.",
  library: "Shh! It's a library!",
  allin: "I'm all in! Wait. What are the rules?",
  smoking: 'Smoking is bad for robots.',
  job: "Hello! I'm here about the job. I quit.",
  camping: "Somebody's been camping in here. Amateurs.",
  lefton: 'Who left the toaster on?',
  pets: 'Nobody told me they allow pets.',
  myroom: 'Finally! A room my size!',
  view: 'Great view. Terrible neighbors.',
  safe: 'Shh. The safe is telling me its secrets.',
  heavy: 'Heavy. Shiny. Mine.',
  bubbles: 'Bubbles! For my wounds.',
  robe: "Ooh, a bathrobe! Now it's a party.",
  guestbook: 'Dear guest book: loved it. Shot everything.',
  ding: 'Ding ding! Anybody home?',
  // On the way out.
  taxi: 'Taxi!',
  ride: "My ride's here!",
  wait: 'Wait, wait, wait, wait, wait!',
  lastlift: 'Last lift out! Move it, move it!',
  goingup: 'Going up!',
  stars: 'Two stars! Too many robots!',
  toasters: 'Bye, toasters! Thanks for everything!',
  dam: "And that's how you rob a dam!",
  thanks: "I'd like to thank my backpack.",
  tomorrow: 'Same time tomorrow?',
  back: 'My back hurts. Worth it.',
  nothing: 'I brought nothing! But I brought it home!',
  happened: 'Well. That happened.',
  loved: 'Tell my sandwich I loved it.',
  regret: 'I regret nothing! Okay, one thing.',
  // At home.
  imhome: "Grandma! I'm home!",
  taller: 'Level up! I feel taller!',
  newtoy: 'Ooh! New toy!',
  look: "How do I look? Don't answer.",
  fashion: 'Fashion is pain. Mostly theirs.',
  tape: 'Duct tape. It fixes everything.',
  bomb: "Careful with that. It's mostly a bomb.",
  treat: 'Treat yourself.',
  junkout: 'Junk out. Money in.',
  discount: 'Is there a discount for heroes?'
} satisfies Record<string, string>;

export type Line = keyof typeof LINES;

interface Moment {
  /** What fits, the best first: he goes through all of them before he repeats himself. */
  lines: Line[];
  /** What has more weight comes first. With 0 he only talks to himself: anything may interrupt that. */
  weight: number;
  /** Seconds until he has something to say about it again. */
  rest: number;
  /** How often he says anything at all, 0 to 1. */
  odds?: number;
  /** Can wait until he has finished talking to himself. */
  calm?: boolean;
}

/** What he has an opinion on. */
export const MOMENTS = {
  // The trip.
  start: { lines: ['shopping', 'morning', 'nobody', 'inout', 'dreams'], weight: 4, rest: 0 },
  storm: { lines: ['weather', 'nobody', 'morning'], weight: 4, rest: 0 },
  cold: { lines: ['eyebrows', 'inout', 'dreams'], weight: 4, rest: 0 },
  numb: { lines: ['toes'], weight: 2, rest: 150 },
  called: { lines: ['taxi'], weight: 3, rest: 60, odds: 0.7 },
  ride: { lines: ['ride'], weight: 3, rest: 45, odds: 0.7 },
  wait: { lines: ['wait'], weight: 4, rest: 40 },
  hurry: { lines: ['lastlift'], weight: 6, rest: 0 },
  up: { lines: ['goingup', 'stars', 'toasters'], weight: 4, rest: 8 },
  home: { lines: ['dam', 'thanks', 'tomorrow'], weight: 7, rest: 0 },
  rich: { lines: ['back', 'dam', 'thanks'], weight: 7, rest: 0 },
  poor: { lines: ['nothing'], weight: 7, rest: 0 },
  dead: { lines: ['happened', 'loved', 'regret', 'manager'], weight: 7, rest: 0 },
  // Somebody comes for him.
  seen: { lines: ['awake', 'browsing', 'insides', 'robbing', 'except'], weight: 2, rest: 30, odds: 0.8 },
  sneaking: { lines: ['sneaking', 'except'], weight: 2, rest: 40 },
  ambush: { lines: ['allergic', 'except'], weight: 2, rest: 40, odds: 0.8 },
  opening: { lines: ['knock'], weight: 2, rest: 90, odds: 0.6 },
  giant: { lines: ['bigone', 'lotofrobot'], weight: 4, rest: 25 },
  bulwark: { lines: ['gunongun', 'lotofrobot', 'bigone'], weight: 4, rest: 25 },
  // What he beats.
  two: { lines: ['double'], weight: 2, rest: 20 },
  three: { lines: ['triple'], weight: 3, rest: 15 },
  four: { lines: ['party'], weight: 3, rest: 15 },
  many: { lines: ['mechanic', 'charge'], weight: 4, rest: 12 },
  weak: { lines: ['leaking', 'inwarranty'], weight: 1, rest: 45, odds: 0.3 },
  scrap: { lines: ['assembly', 'reset', 'dropped', 'next', 'toasternow', 'boop', 'recycled', 'off', 'nap', 'stayscrap', 'deposit'], weight: 1, rest: 10 },
  spider: { lines: ['spider'], weight: 1, rest: 80 },
  flier: { lines: ['grounded'], weight: 1, rest: 80 },
  ball: { lines: ['strike'], weight: 1, rest: 60 },
  felled: { lines: ['timber', 'warranty', 'trips'], weight: 5, rest: 0 },
  mauled: { lines: ['kitty', 'timber', 'trips', 'warranty'], weight: 5, rest: 0 },
  raider: { lines: ['backpack', 'hat', 'hobby'], weight: 2, rest: 12, odds: 0.8 },
  // His guns and his gear.
  dinner: { lines: ['dinner'], weight: 1, rest: 90 },
  slices: { lines: ['slices'], weight: 1, rest: 90 },
  sparks: { lines: ['bill', 'unplugged'], weight: 1, rest: 60 },
  lob: { lines: ['delivery', 'catch'], weight: 1, rest: 50, odds: 0.35 },
  subtle: { lines: ['subtle'], weight: 2, rest: 90, odds: 0.5 },
  backfire: { lines: ['wearit'], weight: 4, rest: 30 },
  kettle: { lines: ['tea'], weight: 1, rest: 60, odds: 0.5 },
  canary: { lines: ['birdie'], weight: 5, rest: 0 },
  masked: { lines: ['beep'], weight: 1, rest: 120, odds: 0.7 },
  hair: { lines: ['hair'], weight: 1, rest: 80, odds: 0.3 },
  pop: { lines: ['pop'], weight: 2, rest: 40 },
  tada: { lines: ['tada'], weight: 3, rest: 40 },
  honk: { lines: ['honk'], weight: 2, rest: 60 },
  crystal: { lines: ['future'], weight: 1, rest: 80, odds: 0.5 },
  cork: { lines: ['cheers'], weight: 2, rest: 50 },
  // Trouble.
  reload: { lines: ['thought', 'refill', 'commercial', 'designed'], weight: 1, rest: 35, odds: 0.4 },
  dry: { lines: ['click', 'throwit'], weight: 3, rest: 30 },
  pain: { lines: ['kidney'], weight: 3, rest: 90, odds: 0.8 },
  broke: { lines: ['paidoff'], weight: 2, rest: 75, odds: 0.6 },
  low: { lines: ['blood', 'medic'], weight: 3, rest: 60 },
  bleeding: { lines: ['red'], weight: 2, rest: 100, odds: 0.7 },
  fell: { lines: ['floor', 'stairs'], weight: 4, rest: 10 },
  bolt: { lines: ['sky'], weight: 2, rest: 80, odds: 0.8 },
  missed: { lines: ['missed', 'slow'], weight: 1, rest: 60, odds: 0.12 },
  healed: { lines: ['used', 'expired'], weight: 1, rest: 45, odds: 0.6 },
  // What he finds, and where.
  rare: { lines: ['shiny', 'keepers'], weight: 2, rest: 20, calm: true },
  jackpot: { lines: ['jackpot'], weight: 3, rest: 5 },
  gun: { lines: ['coming'], weight: 2, rest: 60, calm: true },
  wear: { lines: ['outfit'], weight: 2, rest: 90, calm: true },
  junk: { lines: ['junk', 'notsandwich', 'grandma'], weight: 1, rest: 40, odds: 0.4, calm: true },
  find: { lines: [], weight: 3, rest: 0 },
  full: { lines: ['bagno'], weight: 2, rest: 60, calm: true },
  rent: { lines: ['rent'], weight: 2, rest: 600, calm: true },
  room: { lines: [], weight: 1, rest: 0, calm: true },
  safe: { lines: ['safe'], weight: 3, rest: 60 },
  library: { lines: ['library'], weight: 4, rest: 120 },
  idle: { lines: ['lostsandwich', 'horoscope', 'lost', 'hide', 'snacks', 'stove', 'twosandwiches', 'curtains', 'echo'], weight: 0, rest: 0 },
  // Other people.
  ask: { lines: ['easy', 'allergic'], weight: 5, rest: 0 },
  together: { lines: ['close', 'friends'], weight: 5, rest: 0 },
  // At home.
  leave: { lines: ['onemore', 'stove', 'twosandwiches', 'snacks'], weight: 4, rest: 0, odds: 0.6 },
  back: { lines: ['imhome', 'back', 'tomorrow', 'thanks'], weight: 4, rest: 0, odds: 0.8 },
  level: { lines: ['taller'], weight: 5, rest: 0 },
  bought: { lines: ['newtoy', 'treat', 'bomb', 'tape'], weight: 2, rest: 20, odds: 0.7 },
  fit: { lines: ['look', 'fashion', 'outfit'], weight: 1, rest: 45, odds: 0.4 },
  sold: { lines: ['junkout'], weight: 1, rest: 120, odds: 0.4 },
  paid: { lines: ['junkout', 'rent', 'treat'], weight: 2, rest: 30, odds: 0.8 },
  denied: { lines: ['discount'], weight: 1, rest: 60, odds: 0.6 }
} satisfies Record<string, Moment>;

export type About = keyof typeof MOMENTS;

/** Seconds of quiet that he keeps before he says something that has no more weight than the last thing, by weight. */
const BREATH = [20, 9, 5, 2.5, 1.5, 0, 0, 0];
/** From this weight on he interrupts himself. */
const URGENT = 5;
/** So long he waits for the end of his own sentence. Later the moment is over. */
const PATIENCE = 1.4;
/** Nothing is said twice within so many seconds, if there is something else to say. */
const STALE = 120;
/** What takes longer than this is a joke, and nobody laughs at the same joke twice in a row: first he has to say so many other things. That is about one raid. */
const JOKE = 1.8;
const OTHERS = 40;
const KEY = 'sz_told_v1';

interface Spoken {
  long: number;
  open: () => Promise<AudioBuffer>;
}

/** The player's own lifter: has seen it all, still finds it great, and has to say so. Dry and close, never with an echo. */
export class Quips {
  private ctx: BaseAudioContext | null = null;
  private to!: AudioNode;
  private known = new Map<Line, Spoken>();
  /** When he last said a line, and when he last spoke about a moment. */
  private said = new Map<Line | About, number>();
  /** What he has told already, the oldest first. Goes on from one visit to the next, so that nobody hears the same jokes every day. */
  private told = remembered();
  private now: { src: AudioBufferSourceNode; out: GainNode; weight: number; end: number } | null = null;
  private next: { id: Line; about: About; weight: number; at: number; b: AudioBuffer | null } | null = null;
  /** Until then somebody else is talking. */
  private heed = 0;
  /** Done as soon as the next line is unpacked. */
  public opening: Promise<void> = Promise.resolve();
  /** Gets the words, for the screen, and how many seconds it takes to say them. */
  public onSay: ((text: string, long: number) => void) | null = null;

  constructor(private score: Score) {}

  public start(ctx: BaseAudioContext, to: AudioNode): void {
    this.ctx = ctx;
    this.to = to;
  }

  /** A recording and how long it is. It is only unpacked when he says it: all of them together would fill a phone's memory. */
  public learn(id: Line, long: number, open: () => Promise<AudioBuffer>): void {
    this.known.set(id, { long, open });
  }

  /** True while he speaks, and just before. */
  public get talking(): boolean {
    const t = this.ctx?.currentTime ?? 0;
    return (!!this.now && t < this.now.end) || (!!this.next && this.next.at - t < 0.4);
  }

  /** Somebody else says something that he should let them finish. */
  public hush(seconds: number): void {
    if (this.ctx) this.heed = Math.max(this.heed, this.ctx.currentTime + seconds);
  }

  /**
   * Something happened that is worth a word, some seconds from now. Until then something heavier can still take its place.
   * `lines` when only some of them fit. Gives back how many seconds it takes until he has said it, or 0 when he says nothing.
   */
  public say(about: About, after = 0, lines: Line[] = MOMENTS[about].lines): number {
    const c = this.ctx;
    if (!c || !options.quips) return 0;
    const { weight, rest, odds = 1, calm }: Moment = MOMENTS[about];
    let at = c.currentTime + after;
    if ((this.next && this.next.weight > weight) || this.ago(about) < rest || Math.random() >= odds) return 0;
    if (weight < 4 && at < this.heed) return 0;
    const old = this.now;
    if (old && weight < URGENT) {
      if (weight <= old.weight && at < old.end + BREATH[weight]) return 0;
      // One word after the other, unless he was only talking to himself.
      if (at < old.end && (old.weight || calm)) {
        if (old.end - at > PATIENCE) return 0;
        at = old.end + 0.05;
      }
    }
    const id = this.choose(lines, weight < URGENT);
    if (!id) return 0;
    const { long, open } = this.known.get(id)!;
    const next = (this.next = { id, about, weight, at, b: null as AudioBuffer | null });
    this.opening = open().then(
      (b) => void (next.b = b),
      () => void (this.next = this.next === next ? null : this.next)
    );
    return at - c.currentTime + long;
  }

  /** First what he has never told, the best first. After that one of those that he told longest ago. `picky`: rather nothing than the same joke again. */
  private choose(lines: Line[], picky: boolean): Line | undefined {
    const age = new Map(lines.map((x) => [x, this.told.indexOf(x)]));
    const free = lines.filter((x) => {
      const long = this.known.get(x)?.long;
      if (!long) return false;
      return picky && long > JOKE ? age.get(x)! < Math.max(0, this.told.length - OTHERS) : lines.length < 2 || this.ago(x) > STALE;
    });
    const fresh = free.find((x) => age.get(x)! < 0);
    if (fresh) return fresh;
    free.sort((a, b) => age.get(a)! - age.get(b)!);
    return free[Math.floor(Math.random() * Math.ceil(free.length / 2))];
  }

  private ago(x: Line | About): number {
    return this.ctx!.currentTime - (this.said.get(x) ?? -999);
  }

  public update(): void {
    const c = this.ctx;
    const n = this.next;
    if (!c || !n || c.currentTime < n.at) return;
    const t = c.currentTime;
    if (!n.b) {
      if (t > n.at + PATIENCE) this.next = null;
      return;
    }
    this.next = null;
    const old = this.now;
    if (old && t < old.end) {
      old.out.gain.setTargetAtTime(0, t, 0.02);
      old.src.stop(t + 0.12);
    }
    const src = c.createBufferSource();
    src.buffer = n.b;
    const out = c.createGain();
    out.gain.value = 0.8;
    src.connect(out).connect(this.to);
    src.start(t);
    const long = n.b.duration;
    this.now = { src, out, weight: n.weight, end: t + long };
    this.said.set(n.id, t).set(n.about, t);
    this.told = [...this.told.filter((x) => x !== n.id), n.id];
    remember(this.told);
    this.score.duck(0.45, long - 0.1);
    this.onSay?.(LINES[n.id], long);
  }
}

function remembered(): Line[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(x) ? x.filter((i): i is Line => typeof i === 'string' && i in LINES) : [];
  } catch {
    return [];
  }
}

function remember(told: Line[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(told));
  } catch {
    // Then he starts from the front next time.
  }
}
