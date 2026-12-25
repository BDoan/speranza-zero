import type { Sound } from '../audio/sound';
import type { Speech } from '../audio/voices';
import { script, TOWNSFOLK } from '../config/lines';
import type { TraderId } from '../types/game';

/** As loud as the player's own lifter. */
const LOUD = 1.9;
/** So many seconds they wait for their recordings, and for the lifter to finish. After that the moment is over. */
const PATIENCE = { voice: 1.5, turn: 6 };

const pause = (seconds: number): Promise<void> => new Promise((ok) => setTimeout(ok, seconds * 1000));

/** The people of the town talk to the player: the voice, the nod, and that everybody lets the other one finish. */
export class Gossip {
  /** The player is on the way down or in the valley. */
  public away = false;
  private turn = 0;
  private now: { who: TraderId; speech: Speech | null } | null = null;

  /** `nod`: somebody talks for so many seconds. */
  constructor(
    private sound: Sound,
    private nod: (who: TraderId, seconds: number) => void
  ) {}

  /** Gets their voices while there is time. */
  public prepare(): void {
    for (const name of Object.values(TOWNSFOLK)) void this.sound.cast.fetch(name);
  }

  /** Comes back when they begin, with the seconds it takes to say it; with 0 when they were cut short before that. */
  public async say(who: TraderId, line: string): Promise<number> {
    this.hush();
    if (this.away) return 0;
    const { turn } = this;
    const { cast, quips } = this.sound;
    const name = TOWNSFOLK[who];
    await Promise.race([cast.fetch(name), pause(PATIENCE.voice)]);
    for (let t = 0; quips.talking && turn === this.turn; t += 0.1) {
      if (t > PATIENCE.turn) return 0;
      await pause(0.1);
    }
    if (turn !== this.turn) return 0;
    const secs = cast.long(name, line);
    const long = secs || 1.2 + script(name)[line].length * 0.045;
    this.now = { who, speech: secs ? cast.say(name, line, null, LOUD) : null };
    quips.hush(long);
    this.nod(who, long);
    return long;
  }

  /** Whoever is talking stops. */
  public hush(): void {
    this.turn++;
    if (!this.now) return;
    this.now.speech?.stop();
    this.nod(this.now.who, 0);
    this.now = null;
  }
}
