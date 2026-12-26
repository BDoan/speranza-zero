/** How many rounds are left. Some guns never run dry. */
export const roundsLeft = (n: number): string => (n === Infinity ? '∞' : String(n));

/** Makes an element from a tag like "div.card.big" with attributes and children. */
export function el(tag: string, attrs: Record<string, string | boolean | number | ((e: Event) => void)> = {}, ...kids: (Node | string | null)[]): HTMLElement {
  const [name, ...cls] = tag.split('.');
  const e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') e.addEventListener(k, v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false) e.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null) e.append(c);
  return e;
}

/** Text that cannot turn into markup. */
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 12345 -> 12,345 */
export const money = (n: number): string => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export const clock = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Sets things on an element only when they change, so that the browser has nothing to do otherwise. */
export class Live {
  private seen: Record<string, string> = {};
  constructor(public readonly e: HTMLElement) {}
  public text(s: string): void {
    if (this.seen.text === s) return;
    this.seen.text = s;
    this.e.textContent = s;
  }
  public html(s: string): void {
    if (this.seen.html === s) return;
    this.seen.html = s;
    this.e.innerHTML = s;
  }
  public style(k: string, v: string): void {
    if (this.seen[k] === v) return;
    this.seen[k] = v;
    this.e.style.setProperty(k, v);
  }
  public cls(k: string, on: boolean): void {
    const v = on ? '1' : '0';
    if (this.seen[`.${k}`] === v) return;
    this.seen[`.${k}`] = v;
    this.e.classList.toggle(k, on);
  }
}
