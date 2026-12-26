/**
 * The three films that still run in the cinema of Stillwater, drawn with a few shapes on 342 by 180 dots. Each draws
 * itself at a second of its own and says how bright that picture is. Their music is in tools/audio/mix.py (`cinema`).
 */
type G = CanvasRenderingContext2D;

export type Reel = 'love' | 'magnet' | 'slides';

export const INK = { black: '#0b0a09', dark: '#2a2723', grey: '#6b665d', light: '#b4ac9d', white: '#efe8d8' };
const W = 342;
const H = 180;
/** A bar of the waltz: seconds. */
const BAR = 28.08 / 16;

export function paper(g: G, color: string): void {
  g.fillStyle = color;
  g.fillRect(-W, -H, 3 * W, 3 * H);
}

const ease = (k: number): number => ((k = Math.max(0, Math.min(1, k))), k * k * (3 - 2 * k));
const between = (t: number, a: number, b: number): number => ease((t - a) / (b - a));

function disc(g: G, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function box(g: G, x: number, y: number, w: number, h: number, color: string, r = 0): void {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

function heart(g: G, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y + r);
  g.bezierCurveTo(x - 2 * r, y - r * 0.3, x - r, y - 1.5 * r, x, y - r * 0.4);
  g.bezierCurveTo(x + r, y - 1.5 * r, x + 2 * r, y - r * 0.3, x, y + r);
  g.fill();
}

/** Words between the pictures, in a frame with corners. */
function card(g: G, lines: string[], size = 25, sign?: (g: G) => void): number {
  paper(g, INK.black);
  g.strokeStyle = INK.light;
  g.lineWidth = 1.5;
  g.strokeRect(14, 12, W - 28, H - 24);
  g.strokeRect(19, 17, W - 38, H - 34);
  for (const [x, y] of [[14, 12], [W - 14, 12], [14, H - 12], [W - 14, H - 12]]) disc(g, x, y, 5, INK.light);
  g.fillStyle = INK.white;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 ${size}px 'Archivo Wide', 'Barlow Condensed', sans-serif`;
  const gap = size * 1.25;
  lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * gap + (sign ? -16 : 1), W - 56));
  sign?.(g);
  return 0.22;
}

/** Everything goes dark round a place that stays: the end of a scene. `k`: 1 = open. */
function iris(g: G, x: number, y: number, k: number, shape: 'disc' | 'heart' = 'disc'): void {
  if (k >= 1) return;
  g.fillStyle = INK.black;
  g.beginPath();
  g.rect(-10, -10, W + 20, H + 20);
  const r = 230 * k * k;
  if (shape === 'disc') g.arc(x, y, r, 0, Math.PI * 2, true);
  else {
    g.moveTo(x, y + r);
    g.bezierCurveTo(x + 2 * r, y - r * 0.3, x + r, y - 1.5 * r, x, y - r * 0.4);
    g.bezierCurveTo(x - r, y - 1.5 * r, x - 2 * r, y - r * 0.3, x, y + r);
  }
  g.fill('evenodd');
}

// ------------------------------------------------------------------ HEARTS OF TIN

/** He: a tin with a wheel, one eye and a bow tie. `look`: where his eye goes, -1 to 1. */
function tin(g: G, x: number, y: number, s: number, roll: number, look: number, arm = 0): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(0.05 * Math.sin(roll * 2));
  disc(g, 0, -9, 9, INK.dark);
  g.strokeStyle = INK.light;
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = roll + (i * Math.PI) / 3;
    g.moveTo(-8 * Math.cos(a), -9 - 8 * Math.sin(a));
    g.lineTo(8 * Math.cos(a), -9 + 8 * Math.sin(a));
  }
  g.stroke();
  box(g, -13, -54, 26, 38, INK.grey, 3);
  for (const h of [-48, -41, -34, -27]) box(g, -13, h, 26, 1.6, INK.dark);
  box(g, -15, -57, 30, 5, INK.light, 2);
  disc(g, look * 3, -45, 7, INK.white);
  disc(g, look * 6, -45, 3, INK.black);
  g.fillStyle = INK.black;
  g.beginPath();
  g.moveTo(-9, -31);
  g.lineTo(0, -27);
  g.lineTo(9, -31);
  g.lineTo(9, -22);
  g.lineTo(0, -26);
  g.lineTo(-9, -22);
  g.fill();
  if (arm > 0) {
    // What he has brought: a gear on a stalk.
    g.strokeStyle = INK.light;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(12, -34);
    g.lineTo(12 + 16 * arm, -34 - 6 * arm);
    g.stroke();
    const [fx, fy] = [12 + 16 * arm, -46 - 6 * arm];
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(fx, fy + 14);
    g.lineTo(fx, fy);
    g.stroke();
    for (let i = 0; i < 6; i++) disc(g, fx + 5 * Math.cos(i * 1.05), fy + 5 * Math.sin(i * 1.05), 2, INK.white);
    disc(g, fx, fy, 4, INK.white);
    disc(g, fx, fy, 1.6, INK.dark);
  }
  g.restore();
}

/** She: a toaster with lashes. `up`: how far her toast is out, `shut`: her eyes. */
function toaster(g: G, x: number, y: number, s: number, up: number, shut = 0, shake = 0): void {
  g.save();
  g.translate(x + shake * Math.sin(shake * 90), y);
  g.scale(s, s);
  if (up > 0) for (const q of [-8, 4]) box(g, q - 4, -30 - 16 * up, 14, 18, INK.light, 4);
  box(g, -22, -32, 44, 30, INK.white, 10);
  box(g, -18, -31, 36, 3, INK.dark, 1);
  box(g, -20, -4, 6, 4, INK.dark);
  box(g, 14, -4, 6, 4, INK.dark);
  box(g, 21, -26 + 12 * (1 - up), 5, 4, INK.dark, 1);
  g.strokeStyle = INK.black;
  g.lineWidth = 1.6;
  for (const q of [-9, 5]) {
    g.beginPath();
    if (shut) g.arc(q, -18, 4, 0.2, Math.PI - 0.2);
    else {
      disc(g, q, -17, 3.4, INK.black);
      disc(g, q - 1, -18.4, 1.2, INK.white);
    }
    for (const l of [-1, 0, 1]) {
      g.moveTo(q + l * 2.6, shut ? -14 : -21);
      g.lineTo(q + l * 4.4, shut ? -10.5 : -24.6);
    }
    g.stroke();
  }
  g.beginPath();
  g.arc(-2, -12.5, 3, 0.2, Math.PI - 0.2);
  g.stroke();
  g.restore();
}

function night(g: G, moon: [number, number, number], shift = 0): void {
  paper(g, '#38342e');
  for (let i = 0; i < 40; i++) disc(g, (i * 97.3 + shift * 0.2) % W, (i * 53.7) % 100, i % 5 ? 0.7 : 1.3, INK.light);
  disc(g, moon[0], moon[1], moon[2] * 1.25, '#544e45');
  disc(g, moon[0], moon[1], moon[2], INK.white);
  disc(g, moon[0] - moon[2] * 0.3, moon[1] + moon[2] * 0.2, moon[2] * 0.18, INK.light);
  disc(g, moon[0] + moon[2] * 0.35, moon[1] - moon[2] * 0.3, moon[2] * 0.12, INK.light);
}

/** Hills, and the roofs of a town behind them. */
function hills(g: G, shift: number): void {
  for (let i = -1; i < 9; i++) {
    const x = ((i * 47 - shift * 0.35) % 420) + (i * 47 - shift * 0.35 < -60 ? 420 : 0);
    const h = 26 + ((i * 37 + 70) % 23);
    box(g, x, 138 - h, 34, h + 20, INK.dark);
    g.beginPath();
    g.moveTo(x - 4, 139 - h);
    g.lineTo(x + 17, 122 - h);
    g.lineTo(x + 38, 139 - h);
    g.fill();
    if (i % 2) box(g, x + 12, 148 - h, 6, 8, INK.light);
  }
  g.fillStyle = INK.black;
  g.beginPath();
  g.moveTo(-10, H + 10);
  for (let x = -10; x <= W + 10; x += 12) g.lineTo(x, 146 + 5 * Math.sin((x + shift) * 0.021));
  g.lineTo(W + 10, H + 10);
  g.fill();
}

function rain(g: G, t: number): void {
  g.strokeStyle = 'rgba(200,192,176,.55)';
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = (i * 61.7 - t * 60) % W;
    const y = (i * 37.9 + t * 330) % H;
    g.moveTo(x < 0 ? x + W : x, y);
    g.lineTo((x < 0 ? x + W : x) - 2.5, y + 10);
  }
  g.stroke();
}

function love(g: G, t: number): number {
  const bar = t / BAR;
  const at = (a: number, b: number): number => between(bar, a, b);
  if (bar < 1.7) return card(g, ['HEARTS OF TIN'], 31, (q) => heart(q, W / 2, 118, 13 + 2.5 * Math.abs(Math.sin((bar * Math.PI * 3) / 1)), INK.white));
  if (bar < 5) {
    // He rolls home from work, and there she is.
    const go = at(1.7, 4.2) * 190;
    night(g, [270, 46, 24], go);
    hills(g, go);
    const x = 40 + go * 0.5;
    toaster(g, 390 - go * 0.68, 148, 1, 0);
    tin(g, x, 151, 1, go * 0.12, bar > 4.2 ? 1 : 0.4);
    if (bar > 4.25) heart(g, x + 2, 82 - (bar - 4.25) * 14, 5 + 3 * at(4.25, 4.7), INK.white);
    iris(g, W / 2, 110, at(1.7, 2.2));
    return 0.5;
  }
  if (bar < 6.2) return card(g, ['“YOU ARE THE WARMEST', 'PERSON I HAVE EVER MET.”'], 18);
  if (bar < 10) {
    // Rain is bad for both of them.
    const wet = bar > 7.4;
    night(g, [60, 40, 18]);
    hills(g, 190);
    const near = at(6.2, 7.2);
    toaster(g, 232, 150, 1.25, 0, 0, wet && bar < 8.4 ? 1.4 : 0);
    tin(g, 100 + 62 * near + 14 * at(8.2, 8.8), 154, 1.25, near * 9, 1, at(6.6, 7.2) * (1 - at(8.1, 8.4)));
    if (wet) rain(g, t);
    const open = at(8.4, 8.9);
    if (open > 0) {
      // Somebody has to be the umbrella.
      g.strokeStyle = INK.light;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(190, 112);
      g.lineTo(206, 66);
      g.stroke();
      g.fillStyle = INK.black;
      g.beginPath();
      g.ellipse(206, 70, 62 * open, 26 * open, 0, Math.PI, 0);
      g.fill();
    }
    return 0.42;
  }
  if (bar < 11) return card(g, ['“I HAVE TO TELL YOU', 'SOMETHING. I AM …”'], 19);
  if (bar < 11.6) return card(g, ['DING!'], 58);
  if (bar < 15) {
    // Does he kiss the toaster? He does.
    paper(g, '#8d8576');
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 + bar * 0.12;
      g.fillStyle = '#a69d8c';
      g.beginPath();
      g.moveTo(W / 2, 96);
      g.lineTo(W / 2 + 300 * Math.cos(a), 96 + 300 * Math.sin(a));
      g.lineTo(W / 2 + 300 * Math.cos(a + 0.2), 96 + 300 * Math.sin(a + 0.2));
      g.fill();
    }
    const lean = at(12, 13);
    const up = bar < 12 ? 1 : 1 - 0.3 * lean;
    toaster(g, 226 - 14 * lean, 176, 2.5, up, lean > 0.5 ? 1 : 0);
    tin(g, 84 + 42 * lean, 188, 2.3, 0, 1);
    if (bar > 13)
      for (let i = 0; i < 7; i++) {
        const k = (bar - 13 + i * 0.29) % 2;
        heart(g, 170 + 40 * Math.sin(i * 2.4 + k), 90 - 48 * k, 4 + 6 * Math.min(1, k * 2), INK.white);
      }
    iris(g, 170, 92, 1 - at(14, 15), 'heart');
    return 0.75 * (1 - at(14, 15)) + 0.05;
  }
  return card(g, ['FIN'], 44);
}

// ------------------------------------------------------------------ MAGNET

/** It has teeth. `open`: 0 to 1. */
function magnet(g: G, x: number, y: number, s: number, open: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineWidth = 26;
  g.strokeStyle = INK.black;
  g.beginPath();
  g.moveTo(-34, 46);
  g.lineTo(-34, 0);
  g.arc(0, 0, 34, Math.PI, 0);
  g.lineTo(34, 46);
  g.stroke();
  for (const q of [-47, 21]) box(g, q, 40, 26, 16, INK.white);
  for (const q of [-1, 1]) {
    g.fillStyle = INK.white;
    g.beginPath();
    g.moveTo(q * 24, -24);
    g.lineTo(q * 6, -17);
    g.lineTo(q * 20, -10);
    g.fill();
    disc(g, q * 17, -17, 2.4, INK.black);
  }
  const gape = 6 + 18 * open;
  g.fillStyle = INK.white;
  for (let i = 0; i < 6; i++) {
    const tooth = -18 + i * 7.2;
    g.beginPath();
    g.moveTo(tooth, 2);
    g.lineTo(tooth + 3.6, 12);
    g.lineTo(tooth + 7.2, 2);
    g.moveTo(tooth, 14 + gape);
    g.lineTo(tooth + 3.6, 4 + gape);
    g.lineTo(tooth + 7.2, 14 + gape);
    g.fill();
  }
  g.restore();
}

/** Someone small of tin who has reasons to run. */
function citizen(g: G, x: number, y: number, t: number, turn = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.strokeStyle = INK.white;
  g.lineWidth = 2;
  g.beginPath();
  for (const q of [0, Math.PI]) {
    g.moveTo(0, -8);
    g.lineTo(5 * Math.sin(t * 16 + q), 0);
    g.moveTo(0, -15);
    g.lineTo(6 * Math.sin(t * 16 + q), -22);
  }
  g.stroke();
  box(g, -5, -20, 10, 13, INK.light, 2);
  box(g, -4, -28, 8, 7, INK.white, 1);
  g.restore();
}

function horror(g: G, t: number): number {
  if (t < 2) return card(g, ['MAGNET'], 50 + 8 * t);
  if (t < 4) {
    paper(g, INK.light);
    hills(g, t * 8);
    for (let i = 0; i < 6; i++) citizen(g, 30 + i * 52 + t * 14, 152, t * 0.4);
    return 0.62;
  }
  if (t < 6) return card(g, ['AT FIRST NOBODY', 'WAS ATTRACTED TO IT.'], 20);
  if (t < 12) {
    // It comes up behind the roofs, and everybody goes the other way.
    paper(g, '#8f8778');
    disc(g, W / 2, 96, 84, '#bdb4a3');
    const up = between(t, 6, 11);
    magnet(g, W / 2 + 5 * Math.sin(t * 1.3), 190 - 112 * up, 1.25 + 0.25 * up, 0.25 + 0.25 * Math.sin(t * 3));
    hills(g, 40);
    for (let i = 0; i < 9; i++) {
      const lost = t > 9 && i % 3 === 0 ? (t - 9) * 52 : 0;
      const x = W / 2 + (i - 4) * 38 + (i < 4 ? -1 : 1) * (t - 6) * 9;
      citizen(g, x + (W / 2 - x) * Math.min(1, lost / 160), 154 - lost, t, lost / 24);
    }
    return 0.55;
  }
  if (t < 13.5) {
    // Three bites, each closer than the one before.
    const bite = Math.floor((t - 12) / 0.5);
    const k = ((t - 12) % 0.5) / 0.5;
    paper(g, bite % 2 ? INK.light : INK.white);
    magnet(g, W / 2, 82 - 8 * bite, 2.2 + 1.3 * bite + 0.6 * k, 1 - 0.8 * k);
    return 0.95;
  }
  return card(g, t < 14.8 ? ['THE END'] : ['THE END', '(OF YOU)'], 34);
}

// ------------------------------------------------------------------ THE MAYOR'S HOLIDAY

/** The cow of the house of Stillwater. */
function cow(g: G, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  for (const q of [-24, -15, 14, 22]) box(g, q, -18, 5, 18, INK.white);
  box(g, -30, -44, 60, 30, INK.white, 9);
  for (const [a, b, r] of [[-14, -34, 8], [6, -28, 7], [20, -38, 5]]) disc(g, a, b, r, INK.dark);
  box(g, 26, -56, 20, 22, INK.white, 6);
  box(g, 30, -40, 18, 10, INK.light, 4);
  disc(g, 33, -49, 1.8, INK.black);
  disc(g, 41, -49, 1.8, INK.black);
  box(g, 21, -55, 7, 4, INK.dark, 2);
  box(g, 45, -55, 7, 4, INK.dark, 2);
  disc(g, 24, -30, 4, INK.grey);
  g.restore();
}

function mayor(g: G, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  box(g, -13, -44, 26, 46, INK.dark, 8);
  g.strokeStyle = INK.light;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, -42, 13, 0.4, Math.PI - 0.4);
  g.stroke();
  disc(g, 0, -28, 3.4, INK.white);
  disc(g, 0, -54, 10, INK.white);
  box(g, -13, -65, 26, 3, INK.black);
  box(g, -8, -80, 16, 16, INK.black);
  box(g, -7, -51, 14, 4, INK.dark, 2);
  disc(g, -4, -56, 1.3, INK.black);
  disc(g, 4, -56, 1.3, INK.black);
  g.restore();
}

function meadow(g: G): void {
  paper(g, INK.light);
  g.fillStyle = INK.white;
  g.beginPath();
  g.moveTo(-10, 100);
  for (const [x, y] of [[60, 34], [104, 74], [168, 16], [232, 82], [282, 46], [360, 104]]) g.lineTo(x, y);
  g.fill();
  box(g, -10, 98, W + 20, 100, INK.grey);
}

const SLIDES: [string, (g: G) => void][] = [
  ['DAY 1. MY COW.', (g) => (meadow(g), cow(g, 150, 142, 1.35), mayor(g, 262, 144, 1.05))],
  ['DAY 2. MY THUMB.', (g) => (meadow(g), cow(g, 150, 142, 1.35), box(g, 170, 20, 260, 128, '#8b8377', 60), box(g, 176, 42, 74, 84, '#a89f91', 34))],
  [
    'DAY 3. MY COW, ON HER HEAD.',
    (g) => {
      g.save();
      g.translate(W, 150);
      g.rotate(Math.PI);
      meadow(g);
      cow(g, 170, 142, 1.35);
      g.restore();
    }
  ],
  [
    'DAYS 4 TO 19. CHEESE.',
    (g) => {
      paper(g, INK.grey);
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 6; i++) {
          const [x, y] = [30 + i * 58 - (j % 2) * 26, 58 + j * 40];
          box(g, x - 24, y - 16, 48, 30, INK.white, 5);
          for (const [a, b, r] of [[-12, -4, 4], [4, 5, 5], [13, -6, 3]]) disc(g, x + a, y + b, r, INK.light);
        }
      mayor(g, 172, 168, 0.8);
    }
  ]
];

function slides(g: G, t: number): number {
  const k = t % 4;
  const [words, draw] = SLIDES[Math.floor(t / 4) % 4];
  paper(g, INK.black);
  // The next one falls into place, and is sharp only a moment later.
  g.save();
  g.translate(0, k < 0.17 ? -H * (1 - k / 0.17) : 0);
  g.beginPath();
  g.roundRect(20, 6, W - 40, H - 12, 8);
  g.clip();
  draw(g);
  box(g, 20, H - 34, W - 40, 30, INK.black);
  g.fillStyle = INK.white;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 17px 'Barlow Condensed', sans-serif`;
  g.fillText(words, W / 2, H - 20, W - 60);
  g.restore();
  return k < 0.17 ? 0.2 : 0.66;
}

/** What each is called, how long it is in seconds, the colour of its light, and its pictures. */
export const REELS: Record<Reel, { name: string; long: number; tint: string; draw: (g: G, t: number) => number }> = {
  love: { name: 'HEARTS OF TIN', long: 28.08, tint: '#fff1d6', draw: love },
  magnet: { name: 'MAGNET', long: 16, tint: '#ffb3a0', draw: horror },
  slides: { name: "THE MAYOR'S HOLIDAY", long: 16, tint: '#ffe2ae', draw: slides }
};
