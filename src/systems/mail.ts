import { REMARK, REMARKS, Sender, SENDERS } from '../config/mail';
import type { Charge, LifterProfile } from '../types/game';

/** A letter that came after a raid: what was broken, and what it is supposed to cost. */
export interface Mail {
  /** Who wrote it: an id in `SENDERS`. */
  from: string;
  /** The dearest first, what all of it makes, and what was open before that. */
  lines: Charge[];
  today: number;
  before: number;
  /** The first letter from them is 1. */
  nth: number;
  /** The raid was won. */
  won: boolean;
  /** Torn up, with all copies. */
  torn?: boolean;
}

/** More than this does not fit on the paper. */
const MOST = 999_999_999;

/** The bill of a raid as letters, one from everybody who had something broken. What is open is kept with the save. */
export function post(p: LifterProfile, bill: Charge[], won: boolean): Mail[] {
  const owed = (p.hideout.owed ??= {});
  const mail = new Map<string, Mail>();
  for (const c of bill) {
    const from = SENDERS[c.house] ? c.house : 'town';
    const [n, before] = owed[from] ?? [0, 0];
    let m = mail.get(from);
    if (!m) mail.set(from, (m = { from, lines: [], today: 0, before, nth: n + 1, won }));
    // Two houses may have had the same chairs.
    const line = m.lines.find((x) => x.what === c.what);
    if (line) line.n += c.n;
    else m.lines.push({ ...c });
    m.today += c.n * c.price;
  }
  const all = [...mail.values()].filter((m) => m.today > 0);
  for (const m of all) {
    m.lines.sort((a, b) => b.n * b.price - a.n * a.price);
    owed[m.from] = [m.nth, Math.min(MOST, m.before + m.today)];
  }
  return all.sort((a, b) => b.today - a.today);
}

/** Leaves only what can be read in a save. */
export function owedOf(p: LifterProfile): void {
  const whole = (n: unknown): boolean => Number.isFinite(n) && (n as number) >= 0;
  p.hideout.owed = Object.fromEntries(
    Object.entries(p.hideout.owed ?? {})
      .filter(([from, x]) => SENDERS[from] && Array.isArray(x) && x.length === 2 && x.every(whole))
      .map(([from, [n, sum]]) => [from, [Math.floor(n), Math.min(MOST, Math.floor(sum))]])
  );
}

export const senderOf = (m: Mail): Sender => SENDERS[m.from];

/** What stands over it. */
export const headOf = (m: Mail): string => senderOf(m).titles[m.nth - 1] ?? senderOf(m).later + m.nth;

/** The n-th letter gets the n-th of these, and after the last one it begins again. */
export const nthOf = <T>(list: T[], m: Mail): T => list[(m.nth - 1) % list.length];

/** What somebody has to say about the dearest thing. */
export const remarkOn = (m: Mail): string => REMARKS.find(([what]) => m.lines[0].what.startsWith(what))?.[1] ?? nthOf(REMARK, m);
