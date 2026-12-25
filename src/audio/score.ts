import { assets } from '../assets/loader';

/** Every file begins this long before its first bar, so that whatever leads into that bar is there too. */
const PRE = 0.25;
/** Seconds in a bar: 100 beats a minute, and 140 for the circus. */
const EASY = 2.4;
const WILD = 240 / 140;

interface Piece {
  bar: number;
  /** Bars until the next piece may begin. The last hit of a drop has time to die away in them. */
  bars: number;
  /** Goes round and round. All others are played once. */
  round?: true;
  /** How loud it is played, 1 = as it is. */
  level: number;
}

/** Cut on the bar lines; E minor, the circus D minor. How they were made: docs/SOUND.md. */
const PIECES = {
  song: { bar: EASY, bars: 41, level: 0.9 },
  'prowl-a': { bar: EASY, bars: 8, round: true, level: 0.8 },
  'prowl-b': { bar: EASY, bars: 8, round: true, level: 0.86 },
  'brass-sneak': { bar: EASY, bars: 8, round: true, level: 0.86 },
  'brass-hunted': { bar: EASY, bars: 8, round: true, level: 0.9 },
  'brass-fight': { bar: EASY, bars: 8, round: true, level: 0.95 },
  'brass-build': { bar: EASY, bars: 4, level: 1 },
  'brass-drop': { bar: EASY, bars: 8, level: 1 },
  'circus-sneak': { bar: WILD, bars: 8, round: true, level: 0.86 },
  'circus-hunted': { bar: WILD, bars: 8, round: true, level: 0.9 },
  'circus-fight': { bar: WILD, bars: 8, round: true, level: 0.95 },
  'circus-drop': { bar: WILD, bars: 8, level: 1 }
} satisfies Record<string, Piece>;

export type Tune = keyof typeof PIECES;
const piece = (id: Tune): Piece => PIECES[id];
const long = (id: Tune): number => PIECES[id].bars * PIECES[id].bar;

/** The bar of the song where everything stops for "Last lift out!". */
const HOOK = 33;
/** Beats of the song, near its end: the band is gone, he asks who has got his sandwich, and the last hit. */
export const ASKS = { hush: 160, begins: 161.5, hit: 164 } as const;

/** Pieces one after another, each with its number of rounds. `null`: so many bars of nothing. */
type List = readonly (readonly [Tune | null, number])[];
/** At home, once the song is over. */
const HOME: List = [['prowl-a', 2], ['prowl-b', 2], ['brass-sneak', 1], ['brass-hunted', 1], ['prowl-b', 1], ['prowl-a', 1]];
/** In the valley, while nobody has seen you. */
const CALM: List = [['prowl-a', 2], ['brass-sneak', 1], ['prowl-b', 2], [null, 6], ['brass-sneak', 2], ['prowl-a', 1], ['prowl-b', 1], [null, 8]];
const STORM: List = [['circus-sneak', 2], [null, 6], ['prowl-b', 1], ['circus-sneak', 1], [null, 8]];

/** What a raid needs at hand, the most urgent first. */
const BRASS: Tune[] = ['brass-hunted', 'prowl-a', 'brass-fight', 'brass-sneak', 'prowl-b', 'brass-build', 'brass-drop'];
const CIRCUS: Tune[] = ['circus-hunted', 'circus-sneak', 'circus-fight', 'circus-drop', 'prowl-b', 'brass-build', 'brass-drop'];

/** Where the player is, as far as the music is concerned. `ride`: down into the valley, `up`: the way home. */
export type Scene = 'off' | 'home' | 'ride' | 'raid' | 'up' | 'lost';

interface Deck {
  id: Tune;
  src: AudioBufferSourceNode;
  out: GainNode;
  /** When its first bar began, or would have. */
  zero: number;
  /** When it goes away, as soon as that is known. */
  gone: number;
}

/** Where the band is. */
export interface Beat {
  id: Tune;
  /** Beats since the beginning of the piece, as they reach the ear now. A little below 0 right before it begins. */
  at: number;
  /** When its first beat is played, on the clock of the sound, and seconds from one beat to the next. */
  zero: number;
  long: number;
}

/** A change is planned at least this many seconds ahead. */
const SOON = 0.09;
/** And a piece that has to follow without a gap, this many. */
const AHEAD = 0.3;

/**
 * The music. The pieces are cut so that any of them can follow any other: changes wait for a bar line, and loops go round
 * without a gap. The raid says how heated it is, the rest happens here. Without its files the game is simply silent.
 */
export class Score {
  /** 0 = nobody near, 0.5 = hunted, 1 = in a fight. */
  public tension = 0;
  /** Storms and the biggest machines get the circus. */
  public wild = false;
  /** Seconds until a lift opens its doors, 0 while it waits, below 0 when there is none. */
  public doors = -1;
  /** 0..1: how dull it sounds to somebody who bleeds, or whose ears ring. */
  public faint = 0;
  public deaf = 0;
  /** 0..1: how loud somebody else plays music right here. The band steps back for them. */
  public guest = 0;
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private dip!: GainNode;
  /** Leaves the stage to somebody else's music. */
  private stage!: GainNode;
  private shared = 0;
  private tone!: BiquadFilterNode;
  private vol = 0.6;
  private away = false;
  private bright = 1;
  private scene: Scene = 'off';
  private bank = new Map<Tune, AudioBuffer>();
  private wanted: readonly Tune[] = [];
  private missing = new Set<Tune>();
  private loading = false;
  private deck: Deck | null = null;
  /** The one before, which may still have to go. */
  private before: Deck | null = null;
  /** What follows, and when: already decided. */
  private next: { id: Tune; at: number } | null = null;
  /** Until then nothing else is decided. */
  private hold = 0;
  /** The list that is being played, which one comes next, and when. */
  private list: List = HOME;
  private turn = 0;
  private until = 0;
  /** How heated it is, 0 to 2, and when it may cool down. */
  private heat = 0;
  private cool = 0;
  /** The drums for the lift have rolled. */
  private rolled = false;
  /** The song has had its turn. */
  private sung = false;
  /** What `wild` was when the pieces were chosen, and whether there was a lift. */
  private was = { wild: false, lift: false };

  public start(ctx: BaseAudioContext, to: AudioNode): void {
    this.ctx = ctx;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.Q.value = 0.3;
    this.tone.frequency.value = 20000;
    this.dip = ctx.createGain();
    this.stage = ctx.createGain();
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.tone.connect(this.dip).connect(this.stage).connect(this.out).connect(to);
    this.settle();
    this.need();
  }

  public volume(v: number): void {
    this.vol = v;
    this.settle();
  }

  /** While the game waits, the band plays on next door. */
  public aside(on: boolean): void {
    this.away = on;
    this.settle();
  }

  private settle(): void {
    if (this.ctx) this.out.gain.setTargetAtTime(this.vol * (this.away ? 0.6 : 1.4), this.ctx.currentTime, 0.12);
  }

  /** The beat, for whoever wants to move with it. Nothing while no music plays. */
  public get beat(): Beat | null {
    const c = this.ctx as AudioContext | null;
    const d = this.deck;
    if (!c || !d || c.state !== 'running' || d.gone < c.currentTime) return null;
    const long = piece(d.id).bar / 4;
    return { id: d.id, at: (c.currentTime - (c.outputLatency || 0) - d.zero) / long, zero: d.zero, long };
  }

  /** Steps back for something louder. */
  public duck(to: number, seconds: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this.dip.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.02);
    g.setTargetAtTime(1, t + seconds, 0.3);
  }

  // ------------------------------------------------------------------ files

  private file(id: Tune): Promise<ArrayBuffer> {
    return assets.sound(`audio/${id}.ogg`);
  }

  /** Brings all files here in the background, so that later only the unpacking takes time. */
  public async fetch(): Promise<void> {
    for (const id of Object.keys(PIECES) as Tune[]) await this.file(id).catch(() => undefined);
  }

  /** What has to be at hand now, the most urgent first. All else leaves the memory, where a minute takes 23 MB. */
  private need(): void {
    const next = this.list[this.turn % this.list.length][0] ?? 'prowl-a';
    const s = this.scene;
    this.was = { wild: this.wild, lift: this.doors >= 0 };
    if (s === 'home') this.wanted = !this.sung ? ['song', next] : this.turn < this.list.length - 1 ? [next] : [next, 'song'];
    else if (s === 'up') this.wanted = ['song', HOME[0][0]!];
    else if (s === 'lost') this.wanted = [HOME[0][0]!];
    else if (s === 'off') this.wanted = [];
    else if (this.doors >= 0) this.wanted = ['brass-build', 'brass-drop', ...(this.wild ? CIRCUS : BRASS).filter((x) => /hunted|fight/.test(x)), 'song'];
    else this.wanted = this.wild ? CIRCUS : BRASS;
    for (const id of [...this.bank.keys()]) if (!this.wanted.includes(id)) this.bank.delete(id);
    void this.load();
  }

  /** Works before the first touch too, so that the song can begin with it. */
  private async load(): Promise<void> {
    if (this.loading || typeof OfflineAudioContext === 'undefined') return;
    this.loading = true;
    for (;;) {
      const id = this.wanted.find((x) => !this.bank.has(x) && !this.missing.has(x));
      if (!id) break;
      try {
        // Unpacking takes the bytes away, so it gets a copy.
        const c = this.ctx ?? new OfflineAudioContext(1, 1, 48000);
        const b = await c.decodeAudioData((await this.file(id)).slice(0));
        if (this.wanted.includes(id)) this.bank.set(id, b);
      } catch {
        this.missing.add(id);
      }
    }
    this.loading = false;
  }

  // ------------------------------------------------------------------ changing over

  /**
   * Starts a piece so that its bar `from` begins at the time `at`, and ends the one before. `over`: seconds in which one fades
   * into the other; without, it is a clean cut right before the beat.
   */
  private change(id: Tune | null, at: number, from = 0, over = 0): void {
    const c = this.ctx!;
    this.fade(over ? at : at - 0.02, over || 0.026);
    if (!id) return;
    const p = piece(id);
    const src = c.createBufferSource();
    src.buffer = this.bank.get(id)!;
    if (p.round) {
      src.loop = true;
      src.loopStart = PRE;
      src.loopEnd = PRE + long(id);
    }
    const out = c.createGain();
    out.gain.setValueAtTime(0, at - 0.03);
    out.gain.linearRampToValueAtTime(p.level, over ? at + over * 0.5 : at - 0.005);
    src.connect(out).connect(this.tone);
    src.start(at - 0.03, PRE + from * p.bar - 0.03);
    this.deck = { id, src, out, zero: at - from * p.bar, gone: Infinity };
  }

  private fade(at: number, seconds: number): void {
    // A change that was planned but has not come yet falls through, so the piece before may still be playing.
    for (const d of [this.before, this.deck]) {
      if (!d || d.gone <= at) continue;
      d.gone = at;
      d.out.gain.cancelScheduledValues(at);
      d.out.gain.setValueAtTime(piece(d.id).level, at);
      d.out.gain.linearRampToValueAtTime(0, at + seconds);
      d.src.stop(at + seconds + 0.05);
    }
    if (this.deck) this.before = this.deck;
    this.deck = null;
  }

  /** Like a record that somebody stops with a finger. */
  private brake(seconds: number): void {
    const t = this.ctx!.currentTime;
    const r = this.deck?.src.playbackRate;
    r?.setValueAtTime(1, t);
    r?.linearRampToValueAtTime(0.04, t + seconds);
    this.fade(t, seconds);
  }

  /** The next time at which a whole number of `bars` of the running piece is over. */
  private line(bars: number): number {
    const soon = this.ctx!.currentTime + SOON;
    const d = this.deck;
    if (!d) return soon;
    const unit = piece(d.id).bar * bars;
    return d.zero + Math.ceil((soon - d.zero) / unit) * unit;
  }

  /** Says where the player is now. */
  public enter(s: Scene): void {
    if (s === this.scene) return;
    const before = this.scene;
    this.scene = s;
    this.heat = this.cool = this.tension = this.faint = this.hold = 0;
    this.rolled = false;
    this.doors = -1;
    this.next = null;
    // Whatever could not be had before gets another chance.
    this.missing.clear();
    const c = this.ctx;
    const t = c?.currentTime ?? 0;
    if (s === 'home') {
      this.list = HOME;
      this.turn = 0;
      this.sung = before === 'up' || before === 'lost';
      // The song that began in the lift goes on to its end. After a defeat there is a moment of silence.
      if (c) this.until = this.deck?.id === 'song' ? this.deck.zero + long('song') : t + (before === 'lost' ? 2.6 : 0);
    } else if (s === 'ride') this.turn = 0;
    this.need();
    if (!c) return;
    if (s === 'off' || s === 'ride') this.fade(t + 0.02, 0.4);
    else if (s === 'lost') this.brake(1.1);
    else if (s === 'up') {
      // On a beat, at once.
      const id = this.bank.has('song') ? 'song' : this.bank.has('brass-drop') ? 'brass-drop' : null;
      if (id) this.change(id, this.line(0.25), id === 'song' ? HOOK : 0);
    }
  }

  /** One of the biggest machines is beaten: the circus goes mad and stops dead. */
  public triumph(): void {
    if (!this.ctx || this.scene !== 'raid' || this.rolled || !this.bank.has('circus-drop')) return;
    const at = this.line(1);
    this.change('circus-drop', at);
    this.hold = at + long('circus-drop') - AHEAD;
    this.heat = 0;
    // Not a rest, not now.
    if (!this.list[this.turn % this.list.length][0]) this.turn++;
  }

  // ------------------------------------------------------------------ every frame

  public update(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const bright = 20000 * Math.pow(0.022, Math.min(1, Math.max(this.deaf, this.faint, this.away ? 0.75 : 0)));
    if (Math.abs(bright - this.bright) > this.bright * 0.02) {
      this.bright = bright;
      this.tone.frequency.setTargetAtTime(bright, t, 0.08);
    }
    if (Math.abs(this.guest - this.shared) > 0.04 || (!this.guest && this.shared)) {
      this.shared = this.guest;
      this.stage.gain.setTargetAtTime(1 - 0.9 * this.guest, t, 0.35);
    }
    if (this.next) {
      if (t < this.next.at - AHEAD) return;
      const { id, at } = this.next;
      this.next = null;
      if (this.bank.has(id)) this.change(id, Math.max(at, t + SOON));
      this.hold = at + long(id) - AHEAD;
      return;
    }
    // A piece that is played only once is over.
    const d = this.deck;
    if (d && !piece(d.id).round && t > d.zero + long(d.id)) this.deck = null;
    if (this.wild !== this.was.wild || this.doors >= 0 !== this.was.lift) this.need();
    if (this.scene === 'raid') {
      this.feel(t);
      if (this.roll(t)) return;
    }
    if (t < this.hold) return;
    if (this.scene === 'home') this.home(t);
    else if (this.scene === 'ride') this.ride();
    else if (this.scene === 'raid') this.raid(t);
  }

  /** It heats up at once and cools down slowly. */
  private feel(t: number): void {
    const want = this.tension > 0.9 ? 2 : this.tension > 0.45 ? 1 : 0;
    if (want >= this.heat) {
      this.heat = want;
      this.cool = t + (want === 2 ? 5 : 7);
    } else if (t > this.cool) {
      this.heat--;
      this.cool = t + 7;
    }
  }

  private home(t: number): void {
    if (this.sung || this.missing.has('song')) return this.walk(t);
    if (!this.bank.has('song')) return;
    this.sung = true;
    this.turn = 0;
    const at = Math.max(this.until, this.line(1));
    this.change('song', at);
    this.until = at + long('song');
    this.need();
  }

  private ride(): void {
    const id = this.wild ? 'circus-hunted' : 'brass-hunted';
    if (this.deck?.id !== id && this.bank.has(id)) this.change(id, this.line(1));
  }

  /** Goes on through the list. After its last piece comes the first again; at home the song is sung once more. */
  private walk(t: number): void {
    if (t < this.until - AHEAD) return;
    if (this.scene === 'home' && this.turn >= this.list.length && !this.missing.has('song')) {
      this.sung = false;
      this.need();
      return;
    }
    const [id, n] = this.list[this.turn % this.list.length];
    if (id && !this.bank.has(id)) {
      if (this.missing.has(id)) this.turn++;
      return;
    }
    const at = Math.max(this.until, this.line(1));
    if (id !== this.deck?.id) this.change(id, at, 0, id ? 0 : EASY);
    this.until = at + (id ? n * long(id) : n * EASY);
    this.turn++;
    if (this.scene === 'home') this.need();
  }

  private raid(t: number): void {
    const now = this.deck?.id;
    const list = this.wild ? STORM : CALM;
    if (this.heat === 0) {
      if (now && /hunted|fight/.test(now)) {
        // The danger is over: at the end of a phrase it fades into something calm, or away if the beat is another one.
        const [id] = list[this.turn % list.length];
        const at = this.line(2);
        if (id && this.bank.has(id) && piece(id).bar === piece(now).bar) {
          this.change(id, at, 0, EASY * 0.5);
          this.until = at + long(id);
          this.turn++;
        } else {
          this.change(null, at, 0, EASY);
          this.until = at + 2 * EASY;
        }
      } else if (list !== this.list) {
        this.turn = 0;
        this.until = Math.min(this.until, this.line(4));
      }
      this.list = list;
      this.walk(t);
      return;
    }
    const id: Tune = `${this.wild ? 'circus' : 'brass'}-${this.heat === 2 ? 'fight' : 'hunted'}`;
    if (now === id || !this.bank.has(id)) return;
    const down = this.heat === 1 && !!now?.endsWith('fight') && piece(now).bar === piece(id).bar;
    const at = this.line(down ? 2 : 1);
    this.change(id, at, 0, down ? EASY * 0.5 : 0);
    this.hold = at + 0.05;
  }

  /** A lift is coming: the drums roll through its last seconds, and everything breaks loose when the doors open. */
  private roll(t: number): boolean {
    if (this.doors <= 0) {
      this.rolled = this.rolled && this.doors === 0;
      return false;
    }
    const left = this.doors - long('brass-build');
    if (this.rolled || left > 0.5 || left < -3 || !this.bank.has('brass-build') || !this.bank.has('brass-drop')) return false;
    this.rolled = true;
    // On the beat that fits best.
    const d = this.deck;
    const beat = d ? piece(d.id).bar / 4 : 1;
    let at = Math.max(t + SOON, t + left);
    if (d) {
      at = d.zero + Math.round((at - d.zero) / beat) * beat;
      if (at < t + SOON) at += beat;
    }
    this.change('brass-build', at);
    this.next = { id: 'brass-drop', at: at + long('brass-build') };
    return true;
  }
}
