import * as THREE from 'three';
import type { Sound } from '../audio/sound';
import type { Speech } from '../audio/voices';
import type { Target } from '../combat/targets';
import { cardOf, Line, script, VOICES } from '../config/lines';
import { nextNames } from '../config/names';
import type { HudState } from '../engine/hud';
import type { Solids } from '../world/solids';
import { Rival, Squad } from './rival';

/** Somebody with a voice of their own: a rival, or a machine with a job. */
export interface Talker extends Target {
  /** Lines, voice and card are found by this name. */
  readonly call: string;
  eye(out: THREE.Vector3): THREE.Vector3;
  /** The mouth, or whatever they have got instead, moves for so many seconds. 0: they break off. */
  talk?(seconds: number): void;
  /** How high their voice is just now: 1 as it was recorded. */
  readonly pitch?: number;
}

export const talks = (t: Target | null): t is Talker => !!t && 'call' in t;

interface Rule {
  /** The heavier line is heard first, and somebody breaks off a lighter one for it. */
  weight: number;
  /** Seconds until the same person says it again; `ONCE`: not again in this raid. */
  rest: number;
  /** For how many seconds it still makes sense, when somebody else is talking. */
  late: number;
  /** Does not wait until others have finished. */
  rude?: boolean;
  /** Whoever is too far away hears it from the loudspeakers in the ceiling. */
  everywhere?: boolean;
}

/** What the raid knows about those who talk, and what it does about it. */
export interface Ties {
  /** Those who have been met in earlier raids. */
  known: ReadonlySet<string>;
  /** Somebody new has come along. Returns how many that makes. */
  onMeet(name: string): number;
  /** The player walks about with the gun that is this one's alone. */
  owes(name: string): boolean;
  /** They have seen that, and need so many seconds to say so. */
  onMine(who: Talker, seconds: number): void;
  /** Whose clothes the player wears, if not their own. */
  clothes: string | null;
}

const ONCE = Infinity;
const RULES: Record<Line, Rule> = {
  won: { weight: 8, rest: ONCE, late: 1, rude: true },
  yes: { weight: 7, rest: ONCE, late: 4 },
  no: { weight: 7, rest: 8, late: 4 },
  last: { weight: 7, rest: ONCE, late: 0.3, rude: true },
  cross: { weight: 6, rest: ONCE, late: 1.5, rude: true },
  boom: { weight: 5, rest: 9, late: 0.6, rude: true },
  wise: { weight: 5.6, rest: ONCE, late: 2.5, rude: true },
  caught: { weight: 5.5, rest: ONCE, late: 3.5 },
  fooled: { weight: 5.5, rest: ONCE, late: 3 },
  mine: { weight: 5.4, rest: ONCE, late: 5 },
  twin: { weight: 5.4, rest: ONCE, late: 5 },
  slip: { weight: 5.2, rest: ONCE, late: 2.5 },
  thaw: { weight: 5.2, rest: ONCE, late: 3 },
  dance: { weight: 5, rest: ONCE, late: 5 },
  meet: { weight: 5, rest: ONCE, late: 5 },
  mate: { weight: 4, rest: ONCE, late: 5 },
  fight: { weight: 4, rest: 45, late: 1.5 },
  robot: { weight: 4, rest: 45, late: 2 },
  hurt: { weight: 3, rest: 40, late: 1 },
  lost: { weight: 3, rest: 45, late: 2.5 },
  load: { weight: 2, rest: 50, late: 0.6 },
  look: { weight: 2, rest: 30, late: 1 },
  angry: { weight: 6.5, rest: 60, late: 1.5, rude: true },
  vault: { weight: 6.5, rest: ONCE, late: 3, rude: true, everywhere: true },
  count: { weight: 6, rest: 20, late: 1.5, rude: true },
  bare: { weight: 6, rest: 20, late: 2, rude: true },
  stray: { weight: 6, rest: 15, late: 0.8, rude: true },
  power: { weight: 5, rest: ONCE, late: 6, everywhere: true },
  hat: { weight: 5, rest: ONCE, late: 5 },
  push: { weight: 2, rest: 40, late: 0.8 },
  flank: { weight: 2, rest: 40, late: 0.8 },
  chat0: { weight: 1, rest: ONCE, late: 1 },
  chat1: { weight: 1, rest: ONCE, late: 1 },
  back: { weight: 1, rest: ONCE, late: 3 },
  wear: { weight: 1, rest: ONCE, late: 1 },
  idle0: { weight: 1, rest: 180, late: 1 },
  idle1: { weight: 1, rest: 180, late: 1 },
  idle2: { weight: 1, rest: 180, late: 1 },
  idle3: { weight: 1, rest: 180, late: 1 }
};

/** What somebody says who sees the player for the first time. */
const HELLO: readonly Line[] = ['meet', 'mine', 'twin', 'fooled'];

/** Farther away nobody is understood, and what they say is not written on the screen either. */
const EARSHOT = 40;
/** Those who are unwatched are overheard from this far. */
const EAVESDROP = 30;
/** From how far one gets to know somebody of the size of a person. */
const SIGHT = 34;
const PERSON = 1.25;
/** Quiet after a line, before the next one that can wait. */
const BREATH = 1.2;
const LOUD = 2.6;
/** Up to this weight a line is small talk. */
const SMALL = 1;

const v0 = new THREE.Vector3();
const between = (a: number, b: number): number => a + Math.random() * (b - a);
const pair = (a: Talker, b: Talker): boolean => a instanceof Rival && b instanceof Rival && a.squad === b.squad;

/**
 * What the rivals say, to you and to each other, and what a machine with a job has to say about that. Everybody has lines
 * and a voice of their own; here it is decided who gets a word in: never two at once unless it cannot wait, and nobody
 * tells the same joke twice.
 */
export class Chatter {
  private time = 0;
  /** Everybody in the valley who has a voice. */
  private here: Talker[] = [];
  private talking: { who: Talker; line: Line; end: number; speech: Speech | null }[] = [];
  private waiting: { who: Talker; line: Line; until: number }[] = [];
  /** When somebody last said a line, or began to. */
  private said = new Map<string, number>();
  private quiet = 0;
  private chatWait = between(3, 8);
  private answer: { who: Rival; at: number } | null = null;
  /** Whose card has been shown, and since when somebody without one is in view. */
  private shown = new Set<Talker>();
  private seen = new Map<Talker, number>();
  private cardWait = 0;
  private turn = 0;
  private round = 0;
  private eye: THREE.PerspectiveCamera | null = null;

  constructor(
    private sound: Sound,
    private hud: HudState,
    private solids: Solids,
    private ear: THREE.Vector3,
    private ties: Ties
  ) {}

  public say(who: Talker, line: Line): void {
    if (line === 'meet') line = this.hello(who);
    const rule = RULES[line];
    if (this.ago(who, line) < rule.rest || !script(who.call)[line]) return;
    if (line !== 'won' && !rule.everywhere && who.pos.distanceTo(this.ear) > EARSHOT) return;
    this.waiting = this.waiting.filter((w) => w.who !== who || RULES[w.line].weight > rule.weight);
    this.waiting.push({ who, line, until: this.time + rule.late });
    this.next();
  }

  /** That is their gun, or those are their clothes, or the clothes of somebody they know: that comes first. */
  private hello(who: Talker): Line {
    const { owes, clothes } = this.ties;
    const { call } = who;
    const never = (line: Line): boolean => this.ago(who, line) === Infinity;
    if (owes(call) && never('mine')) return 'mine';
    if (clothes === call && never('twin')) return 'twin';
    // "Who are you?" makes sense once. After that they get to the point.
    if (!never('meet')) return 'fight';
    return clothes && who.team === 'neutral' && VOICES[call] ? 'fooled' : 'meet';
  }

  private ago(who: Talker, line: Line): number {
    const at = this.said.get(`${who.call}/${line}`);
    return at === undefined ? Infinity : this.time - at;
  }

  private next(): void {
    this.waiting.sort((a, b) => RULES[b.line].weight - RULES[a.line].weight);
    for (const w of [...this.waiting]) {
      const over = this.time > w.until || (!w.who.alive && w.line !== 'last');
      const now = !over && this.free(w.who, w.line);
      if (over || now) this.waiting.splice(this.waiting.indexOf(w), 1);
      if (now) this.speak(w.who, w.line);
    }
  }

  /** Whether somebody can say this now. */
  private free(who: Talker, line: Line): boolean {
    const { weight, rude } = RULES[line];
    let others = 0;
    for (const t of this.talking) {
      if (t.who === who) {
        if (RULES[t.line].weight >= weight) return false;
      } else {
        others++;
        // A pair never talks at the same time, except in need. But small talk ends when something happens.
        if (!rude && (weight < 5 || (pair(t.who, who) && RULES[t.line].weight > SMALL))) return false;
      }
    }
    if (rude) return others < 3;
    return others < 2 && !this.sound.quips.talking && (weight >= 5 || this.time > this.quiet);
  }

  private speak(who: Talker, line: Line): void {
    const { weight } = RULES[line];
    for (const t of [...this.talking]) if (t.who === who || (weight >= 5 && RULES[t.line].weight <= SMALL && pair(t.who, who))) this.hush(t);
    const hello = HELLO.includes(line);
    for (const l of hello ? [line, 'meet'] : [line]) this.said.set(`${who.call}/${l}`, this.time);
    const text = script(who.call)[line];
    const { cast } = this.sound;
    const pitch = who.pitch ?? 1;
    const secs = cast.long(who.call, line) / pitch;
    // Without their voice one hears that somebody speaks into a radio, and reads what.
    if (!secs) this.sound.play('radio', who.pos, 0.6, between(0.85, 1.15));
    const long = secs || 1.2 + text.length * 0.045;
    const near = who.pos.distanceTo(this.ear) < EAVESDROP;
    const above = !near && !!RULES[line].everywhere;
    this.talking.push({ who, line, end: this.time + long, speech: secs ? cast.say(who.call, line, above ? null : who.pos, above ? 0.8 : LOUD, pitch) : null });
    this.quiet = Math.max(this.quiet, this.time + long + BREATH);
    if (near || above) this.sound.quips.hush(long);
    who.talk?.(long);
    this.hud.caption(who, text, long);
    if (hello && this.watched(who)) this.card(who, line === 'fooled');
    if (line === 'mine') this.ties.onMine(who, long);
  }

  private hush(t: { who: Talker; speech: Speech | null }): void {
    t.speech?.stop();
    t.who.talk?.(0);
    this.talking = this.talking.filter((x) => x !== t);
  }

  /** `real`: seconds, also while the world holds its breath. */
  public update(real: number, all: readonly Target[], squads: readonly Squad[], camera: THREE.PerspectiveCamera, awake: boolean): void {
    this.time += real;
    for (const t of [...this.talking]) {
      if (this.time > t.end) this.talking.splice(this.talking.indexOf(t), 1);
      else if (!t.who.alive && t.line !== 'last') this.hush(t);
    }
    this.next();
    this.eye = camera;
    this.here = all.filter((t): t is Talker => t.alive && talks(t));
    this.fetch();
    if (!awake) return;
    this.chat(real, squads);
    this.look(real, camera.position);
  }

  /** The voices of those who are here, and of those who come next. One name in every picture. */
  private fetch(): void {
    const names = [...this.here.map((t) => t.call), ...nextNames(3)];
    void this.sound.cast.fetch(names[this.round++ % names.length]);
  }

  /** Two who feel unwatched pass the time. */
  private chat(real: number, squads: readonly Squad[]): void {
    const a = this.answer;
    if (a && this.time > a.at) {
      this.answer = null;
      if (a.who.idle) this.say(a.who, 'back');
    }
    this.chatWait -= real;
    if (this.chatWait > 0 || a || this.talking.length || this.waiting.length || this.sound.quips.talking) return;
    this.chatWait = 1;
    for (const q of squads) {
      const [one, two] = q.alive();
      // Whoever has somebody to say hello to has no time for that.
      if (q.mixup.on || !two || !one.idle || !two.idle || one.pos.distanceTo(two.pos) > 9 || one.pos.distanceTo(this.ear) > EAVESDROP) continue;
      const [who, other] = this.ago(one, 'chat0') < this.ago(two, 'chat0') ? [two, one] : [one, two];
      const line = (['chat0', 'chat1'] as const).find((l) => this.ago(who, l) === Infinity);
      if (!line) continue;
      this.say(who, line);
      const t = this.talking.find((x) => x.who === who);
      if (!t) continue;
      if (this.ago(other, 'back') === Infinity) this.answer = { who: other, at: t.end + 0.35 };
      this.quiet = t.end;
      this.chatWait = between(16, 26);
      return;
    }
  }

  /** Those who mean well say hello first, and whoever comes into view for the first time gets a card. */
  private look(real: number, from: THREE.Vector3): void {
    this.cardWait -= real;
    if (!this.here.length) return;
    // One of them in every picture is enough.
    const r = this.here[this.turn++ % this.here.length];
    const d = r.pos.distanceTo(this.ear);
    if (d > this.sight(r) || (this.shown.has(r) && r.team !== 'neutral')) return;
    if (r instanceof Rival && r.team === 'neutral' && r.idle && !r.absorbed && !r.squad.truce && d < 13 && this.ago(r, 'meet') === Infinity && this.clear(from, r)) this.say(r, 'meet');
    if (this.shown.has(r)) return;
    const inView = this.watched(r);
    const since = inView ? (this.seen.get(r) ?? this.time) : Infinity;
    if (inView) this.seen.set(r, since);
    else this.seen.delete(r);
    if (this.time - since > 0.3 && this.cardWait <= 0 && !this.hud.meeting) this.card(r);
  }

  /** The bigger, the farther. */
  private sight(who: Talker): number {
    return SIGHT * Math.min(1.5, Math.max(1, who.reach / PERSON));
  }

  /** Whether the player sees this face, big enough to be curious. */
  private watched(who: Talker): boolean {
    const camera = this.eye;
    if (!camera) return false;
    who.eye(v0);
    if (v0.distanceTo(camera.position) > this.sight(who) * (50 / camera.fov)) return false;
    v0.project(camera);
    return v0.z < 1 && Math.abs(v0.x) < 0.9 && Math.abs(v0.y) < 0.85 && this.clear(camera.position, who);
  }

  private clear(from: THREE.Vector3, who: Talker): boolean {
    who.eye(v0);
    return this.solids.clear(from.x, from.y, from.z, v0.x, v0.y, v0.z);
  }

  /** `twice`: also if theirs has been shown, because they are somebody else to the player now. */
  private card(who: Talker, twice = false): void {
    const card = cardOf(who.call);
    const old = this.shown.has(who);
    if (!card || (old && !twice)) return;
    this.shown.add(who);
    const { tag, job } = card;
    const first = !job && !old && !this.ties.known.has(who.call);
    const n = first ? this.ties.onMeet(who.call) : 0;
    const long = first || job ? 4 : 2.8;
    this.cardWait = long + 0.5;
    const gun = (who instanceof Rival && who.own?.name) || '';
    const { owes, clothes } = this.ties;
    const again = owes(who.call) ? 'WANTS THAT GUN BACK' : clothes === who.call ? 'WORE IT FIRST' : clothes && who.team === 'neutral' ? 'TAKES YOU FOR A FRIEND' : 'YOU AGAIN';
    this.hud.meeting = { who, name: who.call, tag, gun, note: job ?? (first ? `NEW FACE · ${n} OF ${Object.keys(VOICES).length}` : again), age: 0, long, room: null };
  }

  public dispose(): void {
    for (const t of [...this.talking]) if (t.line !== 'won') this.hush(t);
    this.waiting = [];
  }
}
