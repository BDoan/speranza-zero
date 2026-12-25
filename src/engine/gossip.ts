import type { Sound } from '../audio/sound';
import { ASKS, Beat } from '../audio/score';
import type { Speech } from '../audio/voices';
import { script, TOWNSFOLK, TROUPE_VOICES } from '../config/lines';
import { options } from '../config/tuning';
import { heard, next } from '../systems/turns';
import type { Where } from './troupe';

/** As loud as the player's own lifter. */
const LOUD = 1.9;
/** So many seconds they wait for their recordings, and for the lifter to finish. After that the moment is over. */
const PATIENCE = { voice: 1.5, turn: 6 };

/** Beats after the last hit of the song until Henk has an answer, and seconds of a beat. */
const REPLY = 0.8;
const BEAT = 0.6;
/** The troupe talks to itself while the player gets ready: seconds until the first of them, and from one to the next. */
const FIRST = 10;
const REST = 30;
/** Seconds the lifter has to look at Henk until he feels it, and until he says something about it again. */
const FELT = 0.3;
const GUILT = 12;
/** Who has a word in which order. */
const PARADE = ['Lupe', 'Henk', 'Kit', 'Grandma', 'Arvid'];

/** The shout of all of them, how loud, and how many rounds of it there are after the song, each one softer. */
const CROWD = 'crowd';
const SHOUT = 1.1;
const ROUNDS = 4;
/** Beats of the song from which on there is nobody but the brass, so that there is room for all of them. */
const ROOM = 152;
/** Seconds from the beginning of a shout to its heart, which falls on the beat: tools/audio/voices.py. */
const HEART = { hip: 0.1, hooray: 0.34 };

const pause = (seconds: number): Promise<void> => new Promise((ok) => setTimeout(ok, seconds * 1000));

/** What goes on at home. */
export interface Scene {
  where: Where;
  /** The player is on the page where the lifter stands on the road. */
  ready: boolean;
  /** The lifter looks at Henk. */
  watched: boolean;
  beat: Beat | null;
  /** Is somebody in the picture, with room for their words? */
  sees(who: string): boolean;
}

/** The people round the station talk to the player: the voice, the nod, and that everybody lets the other one finish. */
export class Gossip {
  /** The player is on the way down or in the valley. */
  public away = false;
  private turn = 0;
  /** The turn of somebody who is about to begin. */
  private soon = -1;
  private now: { who: string; speech: Speech | null } | null = null;
  /** Seconds that whoever is talking still needs. */
  private left = 0;
  private scene: Scene | null = null;
  /** Seconds until somebody says something by themselves, and how much of that everybody has said since the game began. */
  private wait = FIRST;
  private said = 0;
  private felt = 0;
  private guilt = 0;
  /** Seconds until Henk has to answer the song. */
  private reply = 0;
  /** Big throws since the song was over, and shouts so far. */
  private after = 0;
  private shouts = 0;

  /** `nod`: somebody says a line for so many seconds, or stops (0). */
  constructor(
    private sound: Sound,
    private nod: (who: string, seconds: number, text: string) => void
  ) {}

  /** Gets their voices while there is time: the town first. */
  public prepare(): void {
    const { cast } = this.sound;
    const all = [...Object.values(TOWNSFOLK), CROWD, ...Object.keys(TROUPE_VOICES)];
    void all.reduce((before, name) => before.then(() => cast.fetch(name)), Promise.resolve()).then(() => cast.open(CROWD));
  }

  public get talking(): boolean {
    return this.left > 0;
  }

  /** Somebody talks, or takes a breath. */
  public get busy(): boolean {
    return this.talking || this.soon === this.turn;
  }

  /** Comes back when they begin, with the seconds it takes to say it; with 0 when they were cut short before that. */
  public async say(who: string, line: string, patience = PATIENCE.turn): Promise<number> {
    this.hush();
    if (this.away) return 0;
    const turn = (this.soon = this.turn);
    const { cast, quips } = this.sound;
    await Promise.race([cast.fetch(who), pause(PATIENCE.voice)]);
    const secs = cast.long(who, line);
    const text = script(who)[line];
    const long = secs || 1.2 + text.length * 0.045;
    for (let t = 0; (quips.talking || this.asked(long)) && turn === this.turn; t += 0.1) {
      if (t > patience) this.turn++;
      else await pause(0.1);
    }
    if (turn !== this.turn) return 0;
    this.soon = -1;
    this.now = { who, speech: secs ? cast.say(who, line, null, LOUD) : null };
    this.left = long;
    quips.hush(long);
    this.nod(who, long, text);
    return long;
  }

  /** Whoever is talking stops. */
  public hush(): void {
    this.turn++;
    this.left = 0;
    if (!this.now) return;
    this.now.speech?.stop();
    this.nod(this.now.who, 0, '');
    this.now = null;
  }

  /** The player taps somebody. */
  public poke(who: string): void {
    void this.say(who, `poke${next(`${who}.poke`, TROUPE_VOICES[who].poke.length)}`);
  }

  /** Is there something they have never said to the player? */
  public news(who: string): boolean {
    return heard(`${who}.poke`) < TROUPE_VOICES[who].poke.length;
  }

  /** Would a line of so many seconds run into the question of the song, or into its answer? */
  private asked(long: number): boolean {
    const b = this.scene?.beat;
    return this.reply > 0 || (b?.id === 'song' && b.at + long / BEAT > ASKS.hush && b.at < ASKS.hit);
  }

  /** The song is over, and Henk needs a moment. */
  public get thinks(): string | null {
    return this.reply > 0 && this.reply < REPLY * BEAT ? 'Henk' : null;
  }

  /** Every frame at home: whoever has something to say by themselves. */
  public update(dt: number, scene: Scene): void {
    if (scene.where !== this.scene?.where) this.after = 0;
    this.scene = scene;
    this.left = Math.max(0, this.left - dt);
    this.guilt -= dt;
    const { beat: b, where } = scene;
    if (b?.id === 'song' && b.at > ASKS.hush && b.at < ASKS.hit) {
      if (!this.reply) this.sound.quips.hush((ASKS.hit + REPLY + 4 - b.at) * BEAT);
      this.reply = (ASKS.hit + REPLY - b.at) * BEAT;
    } else if (this.reply > 0 && (this.reply -= dt) <= 0) {
      this.reply = 0;
      this.guilt = GUILT;
      if (where && scene.sees('Henk')) void this.say('Henk', where === 'station' ? 'poke0' : this.excuse(), 0.3);
    }
    if (!scene.ready || !options.quips || this.talking || this.reply || this.sound.quips.talking) return;
    this.felt = scene.watched ? this.felt + dt : 0;
    if (this.felt > FELT && this.guilt <= 0) {
      this.guilt = GUILT;
      this.wait = Math.max(this.wait, FIRST);
      if (scene.sees('Henk')) void this.say('Henk', this.excuse());
      return;
    }
    if (this.said >= PARADE.length * 3 || (this.wait -= dt) > 0) return;
    // Whoever cannot be seen is out of luck.
    for (const _ of PARADE) {
      const n = next('circus', PARADE.length * 3);
      const who = PARADE[n % PARADE.length];
      if (!scene.sees(who)) continue;
      this.said++;
      this.wait = REST * (0.8 + Math.random() * 0.5);
      return void this.say(who, `idle${Math.floor(n / PARADE.length)}`);
    }
    this.wait = FIRST;
  }

  private excuse(): string {
    return `turn${next('Henk.turn', TROUPE_VOICES.Henk.turn!.length)}`;
  }

  /** They throw the lifter in so many seconds: a shout that falls on the same beat. While somebody talks, there is none. */
  public cheer(big: boolean, seconds: number): void {
    const b = this.scene?.beat;
    const song = b?.id === 'song';
    if (big && !song) this.after++;
    const loud = song ? (b.at < ROOM - 1 ? 0.5 : 1) : 1 - this.after / (ROUNDS + 1);
    if (loud <= 0 || this.talking || this.reply || this.sound.quips.talking) return;
    const word = big ? 'hooray' : 'hip';
    const { now, cast } = this.sound;
    const at = b ? b.zero + Math.round((now + seconds - b.zero) / b.long) * b.long : now + seconds;
    // There are two of each.
    cast.shout(CROWD, `${word}${this.shouts++ % 2}`, at - HEART[word], loud * SHOUT);
  }
}
