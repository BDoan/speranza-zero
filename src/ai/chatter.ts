import * as THREE from 'three';
import type { Sound } from '../audio/sound';
import type { Speech } from '../audio/voices';
import { Line, script, STAFF_VOICES, voiceOf, VOICES } from '../config/lines';
import { nextNames } from '../config/names';
import type { HudState } from '../engine/hud';
import type { Solids } from '../world/solids';
import type { Rival, Squad } from './rival';

interface Rule {
  /** The heavier line is heard first, and somebody breaks off a lighter one for it. */
  weight: number;
  /** Seconds until the same person says it again; `ONCE`: not again in this raid. */
  rest: number;
  /** For how many seconds it still makes sense, when somebody else is talking. */
  late: number;
  /** Does not wait until others have finished. */
  rude?: boolean;
}

const ONCE = Infinity;
const RULES: Record<Line, Rule> = {
  won: { weight: 8, rest: ONCE, late: 1, rude: true },
  yes: { weight: 7, rest: ONCE, late: 4 },
  no: { weight: 7, rest: 8, late: 4 },
  last: { weight: 7, rest: ONCE, late: 0.3, rude: true },
  cross: { weight: 6, rest: ONCE, late: 1.5, rude: true },
  boom: { weight: 5, rest: 9, late: 0.6, rude: true },
  meet: { weight: 5, rest: ONCE, late: 5 },
  mate: { weight: 4, rest: ONCE, late: 5 },
  fight: { weight: 4, rest: 45, late: 1.5 },
  robot: { weight: 4, rest: 45, late: 2 },
  hurt: { weight: 3, rest: 40, late: 1 },
  lost: { weight: 3, rest: 45, late: 2.5 },
  load: { weight: 2, rest: 50, late: 0.6 },
  look: { weight: 2, rest: 30, late: 1 },
  push: { weight: 2, rest: 40, late: 0.8 },
  flank: { weight: 2, rest: 40, late: 0.8 },
  chat0: { weight: 1, rest: ONCE, late: 1 },
  chat1: { weight: 1, rest: ONCE, late: 1 },
  back: { weight: 1, rest: ONCE, late: 3 }
};

/** Farther away nobody is understood, and what they say is not written on the screen either. */
const EARSHOT = 40;
/** Those who are unwatched are overheard from this far. */
const EAVESDROP = 30;
/** From how far one gets to know somebody. */
const SIGHT = 34;
/** Quiet after a line, before the next one that can wait. */
const BREATH = 1.2;
const LOUD = 2.6;

const v0 = new THREE.Vector3();
const between = (a: number, b: number): number => a + Math.random() * (b - a);

/**
 * What the rivals say, to you and to each other. Everybody has lines and a voice of their own; here it is decided who
 * gets a word in: never two at once unless it cannot wait, and nobody tells the same joke twice.
 */
export class Chatter {
  private time = 0;
  private talking: { who: Rival; line: Line; end: number; speech: Speech | null }[] = [];
  private waiting: { who: Rival; line: Line; until: number }[] = [];
  /** When somebody last said a line, or began to. */
  private said = new Map<string, number>();
  private quiet = 0;
  private chatWait = between(3, 8);
  private answer: { who: Rival; at: number } | null = null;
  /** Whose card has been shown, and since when somebody without one is in view. */
  private shown = new Set<Rival>();
  private seen = new Map<Rival, number>();
  private cardWait = 0;
  private turn = 0;
  private round = 0;
  private eye: THREE.PerspectiveCamera | null = null;

  constructor(
    private sound: Sound,
    private hud: HudState,
    private solids: Solids,
    private ear: THREE.Vector3,
    /** Those who have been met in earlier raids, and what to do when somebody new comes along. */
    private known: ReadonlySet<string>,
    private onMeet: (name: string) => number
  ) {}

  public say(who: Rival, line: Line): void {
    // "Who are you?" makes sense once. After that they get to the point.
    if (line === 'meet' && this.ago(who, 'meet') < ONCE) line = 'fight';
    const rule = RULES[line];
    if (this.ago(who, line) < rule.rest || !script(who.call)[line]) return;
    if (line !== 'won' && who.pos.distanceTo(this.ear) > EARSHOT) return;
    this.waiting = this.waiting.filter((w) => w.who !== who || RULES[w.line].weight > rule.weight);
    this.waiting.push({ who, line, until: this.time + rule.late });
    this.next();
  }

  private ago(who: Rival, line: Line): number {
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
  private free(who: Rival, line: Line): boolean {
    const { weight, rude } = RULES[line];
    let others = 0;
    for (const t of this.talking) {
      if (t.who === who) {
        if (RULES[t.line].weight >= weight) return false;
      } else {
        others++;
        // A pair never talks at the same time, except in need.
        if (!rude && (weight < 5 || t.who.squad === who.squad)) return false;
      }
    }
    if (rude) return others < 3;
    return others < 2 && !this.sound.quips.talking && (weight >= 5 || this.time > this.quiet);
  }

  private speak(who: Rival, line: Line): void {
    const own = this.talking.find((t) => t.who === who);
    if (own) this.hush(own);
    this.said.set(`${who.call}/${line}`, this.time);
    const text = script(who.call)[line];
    const { cast } = this.sound;
    const secs = cast.long(who.call, line);
    // Without their voice one hears that somebody speaks into a radio, and reads what.
    if (!secs) this.sound.play('radio', who.pos, 0.6, between(0.85, 1.15));
    const long = secs || 1.2 + text.length * 0.045;
    this.talking.push({ who, line, end: this.time + long, speech: secs ? cast.say(who.call, line, who.pos, LOUD) : null });
    this.quiet = Math.max(this.quiet, this.time + long + BREATH);
    if (who.pos.distanceTo(this.ear) < EAVESDROP) this.sound.quips.hush(long);
    who.person.talk(long);
    this.hud.caption(who, text, long);
    if (line === 'meet' && this.watched(who)) this.card(who);
  }

  private hush(t: { who: Rival; speech: Speech | null }): void {
    t.speech?.stop();
    t.who.person.talk(0);
    this.talking = this.talking.filter((x) => x !== t);
  }

  /** `real`: seconds, also while the world holds its breath. */
  public update(real: number, squads: readonly Squad[], camera: THREE.PerspectiveCamera, awake: boolean): void {
    this.time += real;
    for (const t of [...this.talking]) {
      if (this.time > t.end) this.talking.splice(this.talking.indexOf(t), 1);
      else if (!t.who.alive && t.line !== 'last') this.hush(t);
    }
    this.next();
    this.eye = camera;
    this.fetch(squads);
    if (!awake) return;
    this.chat(real, squads);
    this.look(real, squads, camera.position);
  }

  /** The voices of those who are here, and of those who come next. One name in every picture. */
  private fetch(squads: readonly Squad[]): void {
    const names = [...squads.flatMap((q) => q.members.map((m) => m.call)), ...nextNames(3)];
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
      if (!two || !one.idle || !two.idle || one.pos.distanceTo(two.pos) > 9 || one.pos.distanceTo(this.ear) > EAVESDROP) continue;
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
  private look(real: number, squads: readonly Squad[], from: THREE.Vector3): void {
    this.cardWait -= real;
    const all = squads.flatMap((q) => q.alive());
    if (!all.length) return;
    // One of them in every picture is enough.
    const r = all[this.turn++ % all.length];
    const d = r.pos.distanceTo(this.ear);
    if (d > SIGHT || (this.shown.has(r) && r.team !== 'neutral')) return;
    if (r.team === 'neutral' && r.idle && !r.squad.truce && d < 13 && this.ago(r, 'meet') === Infinity && this.clear(from, r)) this.say(r, 'meet');
    if (this.shown.has(r)) return;
    const inView = this.watched(r);
    const since = inView ? (this.seen.get(r) ?? this.time) : Infinity;
    if (inView) this.seen.set(r, since);
    else this.seen.delete(r);
    if (this.time - since > 0.3 && this.cardWait <= 0 && !this.hud.meeting) this.card(r);
  }

  /** Whether the player sees this face, big enough to be curious. */
  private watched(who: Rival): boolean {
    const camera = this.eye;
    if (!camera) return false;
    who.eye(v0);
    if (v0.distanceTo(camera.position) > SIGHT * (50 / camera.fov)) return false;
    v0.project(camera);
    return v0.z < 1 && Math.abs(v0.x) < 0.9 && Math.abs(v0.y) < 0.85 && this.clear(camera.position, who);
  }

  private clear(from: THREE.Vector3, who: Rival): boolean {
    who.eye(v0);
    return this.solids.clear(from.x, from.y, from.z, v0.x, v0.y, v0.z);
  }

  private card(who: Rival): void {
    const voice = voiceOf(who.call);
    if (this.shown.has(who) || !voice) return;
    this.shown.add(who);
    const job = STAFF_VOICES[who.call]?.job;
    const first = !job && !this.known.has(who.call);
    const n = first ? this.onMeet(who.call) : 0;
    const long = first || job ? 4 : 2.8;
    this.cardWait = long + 0.5;
    this.hud.meeting = { who, name: who.call, tag: voice.tag, note: job ?? (first ? `NEW FACE · ${n} OF ${Object.keys(VOICES).length}` : 'YOU AGAIN'), age: 0, long, room: null };
  }

  public dispose(): void {
    for (const t of [...this.talking]) if (t.line !== 'won') this.hush(t);
    this.waiting = [];
  }
}
