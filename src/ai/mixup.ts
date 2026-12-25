import { VOICES } from '../config/lines';
import type { Person } from '../entities/people';
import type { Arena } from './arena';
import type { Rival, Squad } from './rival';

/** Whoever comes this near is greeted, and from farther away than this there is nothing to be seen but clothes: metres. */
const GREET = 17;
const PLAIN = 27;
/** Seconds until they look twice: in between, and after the greeting. */
const LONG = 12;
const SHORT = 1.8;
/** So many seconds they wait for a chance to say hello. */
const PATIENCE = 4;

/**
 * The player wears the clothes of somebody else, and a squad that means harm takes them for an old friend. It lets them
 * come near and says hello, and then it looks twice. That works once with every squad, but not after the first shot, and
 * not when the one whose clothes they are is standing right there.
 */
export class Mixup {
  /** They believe it. */
  public on = false;
  private spent = false;
  private told = false;
  private left = LONG;
  /** Whoever says hello, seconds until that has to have begun, and whether it has. */
  private host: Rival | null = null;
  private wait = PATIENCE;
  private look = 0;
  /** The one who sees the player best. */
  private seer: Rival | null = null;

  constructor(private squad: Squad) {}

  /** They are sure of the player and want to begin. `calm`: nothing has happened yet that they would mind. */
  public begin(A: Arena, calm: boolean): boolean {
    const { squad, spent } = this;
    this.spent = true;
    const { guise } = A;
    if (spent || !calm || !guise || squad.team !== 'hostile' || squad.members.some((m) => m.call === guise || !VOICES[m.call] || A.owes(m.call))) return false;
    this.on = true;
    squad.turn('neutral');
    return true;
  }

  /** Is this one saying hello? */
  public greets(who: Rival): boolean {
    return this.on && this.host === who;
  }

  /** The player is near, and everybody looks. */
  public get near(): boolean {
    return this.on && !!this.host && !!this.seer;
  }

  public update(dt: number, A: Arena): void {
    if (!this.on) return;
    const { squad, host } = this;
    // They have made friends, or somebody has shot at them.
    if (squad.truce || squad.team !== 'neutral') {
      this.on = false;
      return;
    }
    const { pos } = A.player;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.2;
      const near = squad.alive().sort((a, b) => a.pos.distanceTo(pos) - b.pos.distanceTo(pos));
      this.seer = near.find((m) => m.inView()) ?? null;
    }
    const { seer } = this;
    const d = seer ? seer.pos.distanceTo(pos) : Infinity;
    if (!this.told) {
      this.told = true;
      A.mistaken(d < GREET ? 'near' : 'far');
    }
    // Whoever is out of sight is still believed.
    if (!seer || d > PLAIN) return;
    if (host?.alive) {
      // Everybody may finish their sentence.
      if (squad.alive().some((m) => m.speaks > 0)) this.wait = 0;
      else if (this.wait > 0) this.wait -= dt;
      else this.left -= dt;
    } else if (!seer.absorbed && d < GREET) {
      this.host = seer;
      this.left = SHORT;
      A.say(seer, 'fooled');
    } else this.left -= dt;
    if (this.left <= 0) this.end(A);
  }

  /** Somebody looks twice. */
  public end(A: Arena): void {
    if (!this.on) return;
    this.on = false;
    const all = this.squad.alive();
    const who = this.host?.alive ? this.host : (this.seer ?? all[0]);
    if (who) A.say(who, 'wise');
    this.squad.turn('hostile');
    for (const m of all) m.senses.know(A.player, A.player.pos, 40);
    A.mistaken(null);
  }
}

/** The left hand goes up beside the head, and waves. `w`: how much of that, 0 to 1. */
export function wave(p: Person, time: number, w: number): void {
  const { l } = p.reach;
  l.w = w;
  if (!w) return;
  const { size } = p.outfit.dress;
  const s = Math.sin(time * 11);
  l.at.set(0.44 + 0.11 * s, 1.6, 0.16).multiplyScalar(size);
  l.fingers.set(0.25 * s, 1, 0);
  l.palm.set(0, 0.05, 1);
}
