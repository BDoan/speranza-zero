const KEY = 'sz_town_v1';

function turns(): Record<string, number> {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number> | null) ?? {};
  } catch {
    return {};
  }
}

/** How many of them were heard so far. */
export const heard = (what: string): number => (turns()[what] ?? -1) + 1;

/** Which of so many lines comes next, by who says them and about what. Goes on from one visit to the next, so that all of them are heard. */
export function next(what: string, many: number): number {
  const all = turns();
  const n = (all[what] ?? -1) + 1;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all, [what]: n }));
  } catch {
    // Without a memory they begin with the same story every time.
  }
  return n % many;
}
