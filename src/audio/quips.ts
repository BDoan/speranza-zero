import { options } from '../config/tuning';
import type { Score } from './score';
import type { Take } from './sound';

/** Everything the player's lifter can say. How it was recorded: docs/SOUND.md. */
export const LINES = {
  shopping: "Let's go shopping!",
  weather: 'Here comes the weather!',
  double: 'Double scrap!',
  triple: 'Triple toaster!',
  party: 'Scrap party!',
  mechanic: 'Somebody call a mechanic!',
  leaking: "You're leaking, buddy!",
  bigone: 'Uh oh. Big one!',
  warranty: 'Warranty void!',
  timber: 'Timberrr!',
  shiny: 'Ooh, shiny!',
  keepers: 'Finders keepers!',
  jackpot: 'Jackpot!',
  lastlift: 'Last lift out! Move it, move it!',
  goingup: 'Going up!',
  dam: "And that's how you rob a dam!",
  happened: 'Well. That happened.'
} satisfies Record<string, string>;

export type Line = keyof typeof LINES;

interface Moment {
  /** What fits. He takes what has not been heard for the longest time. */
  lines: Line[];
  /** What has more weight comes first. */
  weight: number;
  /** Seconds until he has something to say about it again. */
  rest: number;
  /** How often he says anything at all, 0 to 1. */
  odds?: number;
}

/** When he opens his mouth. */
export const MOMENTS = {
  start: { lines: ['shopping'], weight: 4, rest: 0 },
  storm: { lines: ['weather'], weight: 4, rest: 0 },
  two: { lines: ['double'], weight: 1, rest: 9 },
  three: { lines: ['triple'], weight: 2, rest: 9 },
  four: { lines: ['party'], weight: 3, rest: 9 },
  many: { lines: ['mechanic'], weight: 4, rest: 9 },
  weak: { lines: ['leaking'], weight: 1, rest: 45, odds: 0.3 },
  giant: { lines: ['bigone'], weight: 4, rest: 25 },
  felled: { lines: ['timber', 'warranty'], weight: 5, rest: 0 },
  rare: { lines: ['shiny', 'keepers'], weight: 1, rest: 20 },
  jackpot: { lines: ['jackpot'], weight: 3, rest: 5 },
  hurry: { lines: ['lastlift'], weight: 6, rest: 0 },
  up: { lines: ['goingup'], weight: 6, rest: 8 },
  home: { lines: ['dam'], weight: 7, rest: 0 },
  dead: { lines: ['happened'], weight: 7, rest: 0 }
} satisfies Record<string, Moment>;

export type About = keyof typeof MOMENTS;

/** Seconds of quiet between two lines of the same weight. */
const BREATH = 2.5;
/** From this weight on he interrupts himself. */
const URGENT = 5;

/** The player's own lifter: has seen it all, still finds it great, and has to say so. Dry and close, never with an echo. */
export class Quips {
  private ctx: BaseAudioContext | null = null;
  private to!: AudioNode;
  private known = new Map<Line, Take>();
  /** When he last said a line, and when he last spoke about a moment. */
  private said = new Map<Line | About, number>();
  private now: { src: AudioBufferSourceNode; out: GainNode; weight: number; end: number } | null = null;
  private next: { about: About; at: number } | null = null;
  /** Gets the words, for the screen. */
  public onSay: ((text: string) => void) | null = null;

  constructor(private score: Score) {}

  public start(ctx: BaseAudioContext, to: AudioNode): void {
    this.ctx = ctx;
    this.to = to;
  }

  /** He has the word at this moment. */
  public get talking(): boolean {
    return !!this.now && !!this.ctx && this.ctx.currentTime < this.now.end;
  }

  public learn(id: Line, take: Take): void {
    this.known.set(id, take);
  }

  /** Something happened that is worth a word, some seconds from now. Until then something heavier can still take its place. */
  public say(about: About, after = 0): void {
    if (!this.ctx || !options.quips) return;
    const m: Moment = MOMENTS[about];
    if (this.next && MOMENTS[this.next.about].weight > m.weight) return;
    if (this.ago(about) < m.rest || Math.random() >= (m.odds ?? 1)) return;
    this.next = { about, at: this.ctx.currentTime + after };
  }

  private ago(x: Line | About): number {
    return this.ctx!.currentTime - (this.said.get(x) ?? -999);
  }

  public update(): void {
    const c = this.ctx;
    if (!c || !this.next || c.currentTime < this.next.at) return;
    const t = c.currentTime;
    const { about } = this.next;
    this.next = null;
    const { lines, weight }: Moment = MOMENTS[about];
    const id = lines.filter((x) => this.known.has(x)).sort((a, b) => this.ago(b) - this.ago(a))[0];
    if (!id) return;
    const old = this.now;
    if (old && t < old.end + BREATH && old.weight >= weight) return;
    if (old && t < old.end && weight < URGENT) {
      // One word after the other.
      this.next = { about, at: old.end + 0.05 };
      return;
    }
    if (old && t < old.end) {
      old.out.gain.setTargetAtTime(0, t, 0.02);
      old.src.stop(t + 0.12);
    }
    const take = this.known.get(id)!;
    const src = c.createBufferSource();
    src.buffer = take.b;
    const out = c.createGain();
    out.gain.value = 0.8;
    src.connect(out).connect(this.to);
    src.start(t, take.at, take.long);
    this.now = { src, out, weight, end: t + take.long };
    this.said.set(id, t).set(about, t);
    this.score.duck(0.45, take.long - 0.1);
    this.onSay?.(LINES[id]);
  }
}
