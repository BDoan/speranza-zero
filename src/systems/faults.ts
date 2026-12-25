/**
 * Keeps what went wrong, for a player who has no computer to look inside with. Nothing is sent anywhere: the report is
 * copied with a button and pasted into the chat.
 */
interface Fault {
  text: string;
  times: number;
  at: string;
}

const KEY = 'llo_faults_v1';
const LIVE = 'llo_live_v1';
const MOST = 10;

const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string | null): void => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    // Without storage the list lives as long as the page.
  }
};

let list: Fault[] = [];
let tell: (() => void) | null = null;
try {
  const old = JSON.parse(get(KEY) ?? '[]') as Fault[];
  if (Array.isArray(old)) list = old.filter((f) => typeof f?.text === 'string').slice(0, MOST);
} catch {
  // An unreadable list starts empty.
}

/** An error in words: what, and the first places it came from. */
export function words(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const from = (e.stack ?? '')
    .split('\n')
    .filter((l) => /:\d+:\d+/.test(l))
    .slice(0, 4)
    .map((l) => l.trim().replace(/^at /, '').replace(/https?:\S*\//g, ''));
  return `${e.name}: ${e.message}${from.length ? ` [${from.join(' < ')}]` : ''}`;
}

/** Notes a fault. The same one again only counts up, because a broken picture comes 60 times a second. */
export function fault(text: string, quiet = false): void {
  const t = text.trim().slice(0, 700);
  const same = list.find((f) => f.text === t);
  if (same) {
    same.times++;
    return;
  }
  list.push({ text: t, times: 1, at: new Date().toISOString().slice(5, 16).replace('T', ' ') });
  // The first one is often the cause of the others, so it stays.
  if (list.length > MOST) list.splice(1, 1);
  put(KEY, JSON.stringify(list));
  if (!quiet) tell?.();
}

/** The list for the report. */
export function faultText(): string {
  if (!list.length) return 'Faults: none';
  return ['Faults:', ...list.map((f) => `- ${f.at}${f.times > 1 ? `, ${f.times} times` : ''}: ${f.text}`)].join('\n');
}

/** After the report was copied the list starts again. */
export function faultsTold(): void {
  list = [];
  put(KEY, null);
}

/** Listens for faults. `now` says what the game is doing, `onNew` tells the player. */
export function watchFaults(now: () => string, onNew: () => void): void {
  tell = onNew;
  // Other scripts can run in the same page (extensions, a page host). Their faults are only written down.
  const others = (e: unknown, file = ''): boolean => !/index-[\w-]+\.js|\/src\//.test(`${file} ${(e as Error | null)?.stack ?? ''}`);
  window.addEventListener('error', (e) => {
    if (!e.message || /ResizeObserver loop/.test(e.message)) return;
    fault(e.error ? words(e.error) : `${e.message} [${e.filename.replace(/^.*\//, '')}:${e.lineno}]`, others(e.error, e.filename));
  });
  window.addEventListener('unhandledrejection', (e) => fault(`Not caught: ${words(e.reason)}`, others(e.reason)));
  // A page that the phone shuts while it is on the screen cannot say so. The next start finds the note it left.
  const last = get(LIVE);
  if (last) fault(`The page ended without warning while: ${last}`, true);
  const beat = (): void => put(LIVE, document.visibilityState === 'visible' ? now() || null : null);
  beat();
  setInterval(beat, 3000);
  document.addEventListener('visibilitychange', beat);
  window.addEventListener('pagehide', () => put(LIVE, null));
}
