import type { Vector3 } from 'three';
import type { Foe } from '../ai/foe';
import { Rival } from '../ai/rival';
import { isGiant, Warden } from '../ai/wardens';
import type { Target } from '../combat/targets';
import type { Raid } from '../engine/raid';
import type { MachineKind } from '../entities/robots';
import { gearKey, isGear, worn } from '../systems/armory';
import type { LootItem, WeaponPlatformId } from '../types/game';
import { About, Line, MOMENTS } from './quips';

/** What he calls them once they lie there. */
const BEATEN: Partial<Record<MachineKind, About>> = { skitter: 'spider', shrike: 'flier', cinder: 'flier', wrecker: 'ball' };
/** Guns that deserve the credit. */
const CREDIT: Partial<Record<WeaponPlatformId, About>> = { bellringer: 'dinner', sawtooth: 'slices', livewire: 'sparks' };

/** What he thinks of a place, the first time he looks round in it. */
const ROOMS: Record<string, Line[]> = {
  'OLD HOUSE': ['curtains'],
  "SHEPHERD'S HOUSE": ['smell'],
  'TURBINE HALL': ['echo'],
  'VALVE HOUSE': ['hide'],
  'HOTEL LOBBY': ['fancy'],
  BALLROOM: ['dance'],
  'HOTEL BAR': ['having'],
  KITCHEN: ['smell', 'stove'],
  OFFICE: ['job'],
  RESTAURANT: ['table'],
  'CARD ROOM': ['allin'],
  'SMOKING ROOM': ['smoking'],
  'FLOOR 1 · THE CAMP': ['camping'],
  'COMMAND POST': ['manager'],
  'FLOOR 2 · BURNT OUT': ['lefton'],
  'FLOOR 3 · THE NEST': ['pets'],
  'FLOOR 4 · THE SUITES': ['service', 'breakfast'],
  'PRESIDENTIAL SUITE': ['myroom'],
  'ROOF GARDEN': ['view']
};
/** Things that he has been waiting for all his life. */
const FINDS: [RegExp, Line][] = [
  [/gold bar/i, 'heavy'],
  [/champagne/i, 'bubbles'],
  [/bathrobe/i, 'robe'],
  [/guest ?book/i, 'guestbook'],
  [/\bbell\b/i, 'ding'],
  [/\bsoap\b/i, 'soap']
];

/** What a good trip is worth, and what is really a lot. */
const RENT = 2500;
const RICH = 6000;
/** Metres to somebody who had no idea. */
const FAR = 40;
/** Rounds out of one belt without a break. */
const BELT = 60;

/** Finds the moments in a raid that are worth a word. What he says then: quips.ts. */
export class Banter {
  /** Seconds since somebody was after the player. */
  private peace = 99;
  private hunted = false;
  /** Seconds until he starts to talk to himself. */
  private thought = 20;
  /** Places and finds that he has had his word on. */
  private seen = new Set<string>();
  /** Beaten one right after the other, when the last one was, and how many of them have been counted out loud. */
  private streak = { n: 0, at: -99, told: 0 };
  /** He has already run after this lift. */
  private begged = false;
  /** Shots without a break, and when the last one was. */
  private burst = { n: 0, at: -99 };
  private was: ReturnType<Banter['look']>;

  constructor(private raid: Raid) {
    this.was = this.look();
  }

  private say(about: About, after = 0, lines?: Line[]): number {
    return this.raid.sound.quips.say(about, after, lines);
  }

  /** Everything that he notices when it changes. */
  private look() {
    const { hud, player: p, left } = this.raid;
    return {
      phase: hud.phase, hp: p.hp, shield: p.shield, bleed: p.bleed, masked: p.masked, reloading: p.isReloading, task: p.task?.label ?? '',
      frost: hud.frost, worth: hud.bag.worth, lift: hud.goal?.state, left
    };
  }

  /** Once a frame, after the screen knows what is going on. */
  public update(dt: number): void {
    const { was } = this;
    const is = (this.was = this.look());
    if (is.phase !== was.phase) this.turn(is.phase);
    if (is.phase !== 'raid') return;
    const p = this.raid.player;
    this.company(dt);
    // Trouble.
    if (was.shield > 0 && is.shield <= 0) this.ouch('broke');
    if (was.hp - is.hp > 18) this.ouch('pain');
    if (was.hp >= 30 && is.hp < 30) this.say('low', 1.1);
    if (!was.bleed && is.bleed) this.say('bleeding', 0.9);
    if (is.hp > was.hp + 9 && !(p.loadout.vest === 'doctor' && this.say('doctor', 0.5))) this.say('healed', 0.5);
    if (was.frost <= 50 && is.frost > 50) this.say('numb', 0.2);
    if (is.reloading && !was.reloading && this.hunted && p.mag < p.stats.magCapacity * 0.35) this.say('reload', 0.15);
    // Good news.
    if (is.masked && !was.masked) this.say('masked', 0.7);
    if (was.worth < RENT && is.worth >= RENT) this.say('rent', 0.9);
    if (is.task !== was.task && /safe/i.test(is.task)) this.say('safe', 0.5);
    this.lift(was.lift, is.lift);
    if (was.left >= 75 && is.left < 75) this.say('hurry');
    this.wander(dt);
  }

  /** Hit hard. Whoever wears a traffic sign can point at it. */
  private ouch(about: About): void {
    if (worn(this.raid.player.loadout).armor !== 'armor:3' || !this.say('sign', 0.3)) this.say(about, 0.3);
  }

  /** The trip goes on to its next part. */
  private turn(to: string): void {
    const { hud, setup } = this.raid;
    if (to === 'raid') this.say(setup.weather === 'hurricane' ? 'storm' : setup.weather === 'cold_snap' ? 'cold' : 'start', 0.3);
    else if (to === 'up') this.say(!hud.bag.worth ? 'poor' : hud.bag.worth >= RICH ? 'rich' : 'home', 0.15);
    else if (to === 'dead') this.say('dead', 3.6);
  }

  /** Is somebody after the player, and is that news? */
  private company(dt: number): void {
    const { foes, hud, player: p } = this.raid;
    const hunted = hud.notices.some((n) => n.fight);
    if (hunted && !this.hunted && this.peace > 9) {
      let who: Foe | null = null;
      for (const f of foes) if (f.alive && f.mode === 'fight' && f.track?.target === p && (!who || f.pos.distanceToSquared(p.pos) < who.pos.distanceToSquared(p.pos))) who = f;
      if (p.quiet < 1) this.say('opening', 0.35);
      else if (who instanceof Rival) this.say('ambush', 0.4);
      // The giants get a word of their own, when they roar.
      else if (who && !isGiant(who)) this.say(p.crouched ? 'sneaking' : 'seen', 0.55);
    }
    this.hunted = hunted;
    this.peace = hunted ? 0 : this.peace + dt;
  }

  private lift(was: string | undefined, is: string | undefined): void {
    const { hud, player: p } = this.raid;
    if (is === 'coming' && !was) this.say('called', 0.5);
    if (is === 'open' && was === 'coming') this.say('ride', 0.4);
    if (is === 'closing' && was !== 'closing') this.say('up');
    if (is !== 'open') this.begged = false;
    else if (!this.begged && hud.goal!.left < 8 && Math.hypot(p.vel.x, p.vel.z) > 3 && (hud.markers.find((m) => m.name === hud.goal!.lift)?.dist ?? 0) > 6) this.begged = this.say('wait') > 0;
  }

  /** Nobody about: a word on the place, or to himself. */
  private wander(dt: number): void {
    const { hud, player: p } = this.raid;
    if (this.peace < 4 || p.calm < 4 || p.quiet < 3) return;
    const about = hud.shelter && !this.seen.has(hud.shelter) && ROOMS[hud.shelter];
    if (about && this.say('room', 0.5, about)) this.seen.add(hud.shelter!);
    this.thought -= dt;
    if (this.thought > 0 || this.peace < 14 || p.calm < 10) return;
    this.thought = 16 + Math.random() * 22;
    // Whoever carries a lunchbox has found the sandwich.
    this.say('idle', 0, p.loadout.weapon.mag === 'lunch' ? MOMENTS.idle.lines.filter((x) => x !== 'lostsandwich') : undefined);
  }

  // ------------------------------------------------------------------ told by the raid

  /** The player has beaten somebody. */
  public beat(who: Target): void {
    const s = this.streak;
    s.n = this.raid.time - s.at < 5 ? s.n + 1 : 1;
    s.at = this.raid.time;
    if (s.n === 1) s.told = 0;
    if (isGiant(who)) this.say(who.kind === 'mauler' ? 'mauled' : 'felled', 0.9);
  }

  /** A moment later, because the next one may already be falling: counts how many went down in a row, or says something nice about the only one. */
  public cheer(who: Target): void {
    const { n, told } = this.streak;
    if (n === told || !this.raid.player.alive) return;
    this.streak.told = n;
    if (n > 1) {
      this.say(n === 2 ? 'two' : n === 3 ? 'three' : n === 4 ? 'four' : 'many');
      return;
    }
    if (isGiant(who)) return;
    if (who.pos.distanceTo(this.raid.player.pos) > FAR && this.say('far')) return;
    const gun = CREDIT[this.raid.player.loadout.weapon.platform];
    const kind = who instanceof Warden ? BEATEN[who.kind] : 'raider';
    if (gun && Math.random() < 0.4 && this.say(gun)) return;
    if (kind && (kind === 'raider' || Math.random() < 0.6) && this.say(kind)) return;
    if (who instanceof Warden) this.say('scrap');
  }

  /** Something went into the bag. */
  public took(item: LootItem): void {
    const line = FINDS.find(([like]) => like.test(item.name))?.[1];
    if (line && !this.seen.has(line) && this.say('find', 0.35, [line])) return void this.seen.add(line);
    if (item.rarity === 'mythic') this.say('jackpot', 0.35);
    else if (isGear(item)) this.say(gearKey(item).startsWith('gun:') ? 'gun' : 'wear', 0.35);
    else if (item.rarity === 'epic') this.say('rare', 0.35);
    else this.say('junk', 0.5);
  }

  /** The player has pulled the trigger and aimed that way. */
  public fired(dir: Vector3): void {
    const { hud, player: p, time } = this.raid;
    if (hud.shelter === 'LIBRARY') this.say('library', 0.3);
    const b = this.burst;
    b.n = time - b.at < 0.5 ? b.n + 1 : 1;
    b.at = time;
    const gun = p.loadout.weapon.platform;
    if (gun === 'cloudburst') this.say('lob', 0.1);
    // Both barrels at the floor: see Arsenal.fired.
    else if (gun === 'twiceshy' && dir.y < -0.8) this.say('whee', 0.2);
    else if (gun === 'millrace' && b.n === BELT) this.say('belt');
  }
}
