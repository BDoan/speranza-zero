import { options } from '../config/tuning';
import type { Score } from './score';
import type { Take } from './sound';

interface Say {
  /** The words, for whoever cannot hear them. */
  text: string;
  /** What has more weight comes first. */
  weight: number;
  /** Seconds until he may say this again. */
  rest: number;
}

/** How they were recorded: docs/SOUND.md. */
export const LINES = {
  shopping: { text: "Let's go shopping!", weight: 4, rest: 0 },
  weather: { text: 'Here comes the weather!', weight: 4, rest: 0 },
  double: { text: 'Double scrap!', weight: 1, rest: 9 },
  triple: { text: 'Triple toaster!', weight: 2, rest: 9 },
  party: { text: 'Scrap party!', weight: 3, rest: 9 },
  mechanic: { text: 'Somebody call a mechanic!', weight: 4, rest: 9 },
  warranty: { text: 'Warranty void!', weight: 5, rest: 0 },
  timber: { text: 'Timberrr!', weight: 5, rest: 0 },
  bigone: { text: 'Uh oh. Big one!', weight: 4, rest: 25 },
  shiny: { text: 'Ooh, shiny!', weight: 1, rest: 20 },
  keepers: { text: 'Finders keepers!', weight: 1, rest: 20 },
  jackpot: { text: 'Jackpot!', weight: 3, rest: 5 },
  leaking: { text: "You're leaking, buddy!", weight: 2, rest: 45 },
  lastlift: { text: 'Last lift out! Move it, move it!', weight: 6, rest: 0 },
  goingup: { text: 'Going up!', weight: 6, rest: 8 },
  dam: { text: "And that's how you rob a dam!", weight: 7, rest: 0 },
  happened: { text: 'Well. That happened.', weight: 7, rest: 0 }
} satisfies Record<string, Say>;

export type Line = keyof typeof LINES;

/** Seconds of quiet between two lines of the same weight. */
const BREATH = 2.5;
/** From this weight on he interrupts himself. */
const URGENT = 5;

/** A loud man with a microphone who has seen it all and still finds it great. */
export class Announcer {
  private ctx: BaseAudioContext | null = null;
  private to!: AudioNode;
  private known = new Map<Line, Take>();
  private said = new Map<Line, number>();
  private now: { src: AudioBufferSourceNode; out: GainNode; weight: number; end: number } | null = null;
  private next: { of: Line[]; at: number } | null = null;

  constructor(private score: Score) {}

  public start(ctx: BaseAudioContext, to: AudioNode): void {
    this.ctx = ctx;
    this.to = to;
  }

  public learn(id: Line, take: Take): void {
    this.known.set(id, take);
  }

  /** Has him say one of these, some seconds from now. Until then something heavier can still take its place. */
  public say(of: Line | Line[], after = 0): void {
    if (!this.ctx || !options.announcer) return;
    const all = Array.isArray(of) ? of : [of];
    if (this.next && LINES[this.next.of[0]].weight > LINES[all[0]].weight) return;
    this.next = { of: all, at: this.ctx.currentTime + after };
  }

  public update(): void {
    const c = this.ctx;
    if (!c || !this.next || c.currentTime < this.next.at) return;
    const t = c.currentTime;
    const all = this.next.of.filter((x) => this.known.has(x) && t >= (this.said.get(x) ?? -99) + LINES[x].rest);
    this.next = null;
    // The one that has not been heard for the longest time.
    const id = all.sort((a, b) => (this.said.get(a) ?? -99) - (this.said.get(b) ?? -99))[0];
    if (!id) return;
    const { weight } = LINES[id];
    const old = this.now;
    if (old && t < old.end + BREATH && old.weight >= weight) return;
    if (old && t < old.end && weight < URGENT) {
      // One word after the other.
      this.next = { of: all, at: old.end + 0.05 };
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
    this.said.set(id, t);
    this.score.duck(0.45, take.long - 0.1);
  }
}
