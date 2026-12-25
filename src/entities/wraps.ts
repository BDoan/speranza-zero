import { WeaponPlatformId } from '../types/game';
import { Brush, HIGH, LANE, LONG, PLANS } from './brush';
import { dice } from './look';
import { Motif } from './motifs';

/** Black and cream, for lines and letters. */
const K = '#17181b';
const W = '#f3ecdc';

/**
 * How the gun of each rival is painted: in the colours they wear, and with what they are known for. Whose gun is which, and
 * what it is called: `src/config/ownguns.ts`.
 */
const ART: Record<string, (b: Brush) => void> = {
  // Tally marks: what others still owe.
  mara: (b) => {
    b.all('#a8492f').on('body', () => b.all('#e9d7b4').bands(-14, 9.1, '', 0.25, '#2fa7a0', 0.6, '', 0.12, '#2fa7a0'));
    b.on('stock guard', () => {
      for (let i = 0; i < 19; i++) for (const y of [-6.4, -1.6, 3.1]) tally(b, -32 + i * 4.9, y, '#f1e3c4');
    });
    b.on('mag', () => b.all('#2fa7a0'));
    b.name('UNPAID TAB', { font: 'saloon', color: '#8f3520' });
  },
  // Ice, snow, and numbers for those who cannot count along.
  ilse: (b) => {
    b.all('#7fb2c6').bands(-2.2, 20, '#f1ede2').zigzag('#e2542e', -2.4, 1.2, 2.4, 0.5);
    b.strewn(['snow'], ['#ffffff', '#5b93aa'], 2.8, 4, { turn: 30 });
    b.on('mag', () => b.all('#e2542e').strewn(['snow'], ['#f1ede2'], 2.4, 3.4));
    b.at('stock', (x, y) => count(b, '1', x + 0.6, y, 3));
    b.at('guard', (x, y, r) => count(b, '2', x - r * 2.2, y, r * 0.95) && count(b, '3', x + r * 2, y, r * 1.15, '#e2542e'));
    b.name('Count to Three', { font: 'crayon', color: '#e2542e', plate: '#f1ede2', edge: '#35485c' });
  },
  // Like the vest, and like the sign.
  osk: (b) => {
    b.all('#ee6a1e').on('body', () => b.all('#f2c62a').stripes(K, 3.4, 1.7, 32));
    b.on('guard', () => b.stripes('#dfe4e4', 5.4, 2.4));
    b.on('mag', () => b.all('#dfe4e4').stripes('#ee6a1e', 5, 2.5, 90));
    b.name('WET FLOOR', { font: 'stencil', color: K, plate: '#f2c62a', edge: K });
  },
  // A shirt for a beach that is not there.
  ludo: (b) => {
    b.fade(-34, 42, '#12869b', '#1b9db1', '#f6a34a', '#ee5f6a');
    b.strewn(['palm', 'flower', 'sun'], ['#f6d350', '#ffffff', '#ee5f6a'], 4.4, 4.4, { turn: 24 });
    b.name('Holiday Snaps', { font: 'script', color: '#ffffff', line: '#0d5a69', shadow: '#0d5a69' });
  },
  // Line 0 to nowhere. All seats are taken by pumpkins.
  petra: (b) => {
    b.all('#e8b024').bands(-0.6, 0.9, '#2f4a5a', 0.4, '', 0.25, '#2f4a5a');
    b.on('stock guard', () => {
      for (let i = 0; i < 18; i++) {
        const x = -31.4 + i * 4.7;
        for (const y of [-2.4, -6.2]) {
          b.plate(x, y, 3.9, 2.3, '#24394a', '#f7e2a4', 0, 0.5);
          if (i % 3) b.ball('#e07a26', x - 0.3, y + 0.55, 0.85).line('#4f6a3c', 0.3, x - 0.3, y - 0.3, x + 0.1, y - 0.7);
          b.line('#7fa6b8', 0.3, x + 0.8, y + 0.8, x + 1.5, y - 0.8);
        }
      }
      for (const [x, y] of [[-27.4, 3], [26, -0.2], [36.6, -0.2]]) b.ball(K, x, y, 2.1).ball('#c9ccc8', x, y, 1.1).ball(K, x, y, 0.35);
    });
    b.on('body', () => b.all('#2f4a5a').bands(-0.2, 3, '#e8b024'));
    b.on('mag', () => b.all('#e5482d'));
    b.name('NOWHERE', { font: 'pixel', color: '#ffb02e', plate: '#121416', edge: '#e8b024' });
  },
  // It has happened before.
  anselm: (b) => {
    b.all('#6d2233').strewn(['star'], ['#d8b56a', '#8d3a4a'], 1.2, 2.6);
    b.on('stock guard', () => {
      for (let i = 0; i < 9; i++) clock(b, -28 + i * 7.6 + (i > 3 ? 7 : 0), i > 3 ? -3.5 : 0.2, i > 3 ? 2 : 3 - i * 0.55, 10 + i, 8);
    });
    b.on('mag', () => b.all('#d8b56a').strewn(['hourglass'], ['#6d2233'], 2.4, 3.6, { turn: 40 }));
    b.name('DÉJÀ VU DÉJÀ VU', { font: 'theatre', color: '#f0dfae' });
  },
  // The poncho went into a gun.
  joss: (b) => {
    b.all('#c9a26a').zigzag('#7a3b26', -12, 1.5, 3, 0.8, 5.2, 7).zigzag('#2c8f8a', -10.7, 1.5, 3, 0.5, 5.2, 7).zigzag('#f0e0bc', -9.6, 1.5, 3, 0.35, 5.2, 7);
    b.at('stock', (x, y, r) => b.pic('cactus', x, y, r * 2.2, '#2f6b4f', { line: '#f0e0bc', thick: 0.1 }));
    b.on('body', () => b.all('#7a3b26').zigzag('#c9a26a', -6.8, 1.1, 2.2, 0.35));
    b.name('PLUS ONE', { font: 'saloon', color: '#f0e0bc' });
  },
  // Hearts, thumbs, fame.
  nico: (b) => {
    b.all('#a8d22e').strewn(['heart', 'thumb', 'chat'], ['#23282c', '#ee4f92', '#ffffff'], 2.7, 3, { turn: 22 });
    b.on('mag', () => b.all('#ee4f92'));
    b.at('guard', (x, y) => b.plate(x, y, 8, 2.6, '#e2202c', '#fff', 0, 0.7) && b.ball('#fff', x - (b.left ? -2.6 : 2.6), y, 0.55) && b.words('LIVE', x + (b.left ? -0.8 : 0.8), y, 1.5, { font: 'comic' }));
    b.name('GOING VIRAL', { font: 'marker', color: '#d9ff4a', plate: '#23282c' });
  },
  // Red wool.
  vik: (b) => {
    knit(b, '#f1e7d6', '#c3262d', '#2c2c30', ['x...x...', '.x.x.x.x', '..x...x.', '.x.x.x.x', 'x...x...', '........', 'xx.xx.xx', '........']);
    b.on('mag', () => b.all('#c3262d'));
    b.at('stock', (x, y, r) => b.ball('#f1e7d6', x, y, r * 0.98).pic('yarn', x, y, r * 2.2, '#c3262d'));
    b.name('FAMILY TIES', { font: 'slab', color: '#f1e7d6', plate: '#c3262d', edge: '#f1e7d6' });
  },
  // The jaws of a plane, and the plasters of its pilot.
  sanna: (b) => {
    b.all('#8b8f88').bands(-14, 11.6, '#5b5a4a');
    for (let x = -46; x < 78; x += 9) b.line('#4a4c46', 0.12, x, -14, x, 18).line('#b9bdb4', 0.08, x + 0.15, -14, x + 0.15, 18);
    b.on('stock', () => b.stripes('#d8402f', 60, 4, 18, -16).stripes('#ead9b8', 60, 1.2, 18, -11.6));
    b.on('body', () => b.all('#d8402f').bands(-14, 9.3, '#5b5a4a'));
    b.on('guard', () => jaws(b, 22.4, 41, -4.9, -2.7));
    b.at('stock', (x, y, r) => b.pic('bandage', x, y, r * 1.9, '#e2b48c', { turn: -20, line: '#7a4e2c', thick: 0.06 }));
    b.on('mag', () => b.all('#d8402f'));
    b.name('ROUGH LANDING', { font: 'stencil', color: '#fff3d6' });
  },
  // Breathe in. Breathe out. Aim.
  amaya: (b) => {
    b.fade(-34, 55, '#3b2766', '#5d3f8c', '#b0567f', '#e39a4a', '#f3cf63');
    b.waves('rgba(255,236,190,.18)', -3.5, 2.4, 16).waves('rgba(59,39,102,.35)', -1, 2.2, 13, 5).waves('rgba(59,39,102,.45)', 1.6, 2, 17, 2);
    b.at('stock', (x, y, r) => {
      for (let i = 4; i; i--) b.ball('', x, y, r * 0.42 * i, i % 2 ? '#e3b93f' : '#f6e6bd', 0.16);
      b.pic('lotus', x, y, r * 1.5, '#f6e6bd');
    });
    b.on('guard', () => {
      for (let i = 0; i < 6; i++) b.pic('lotus', 27 + i * 5, -3.4, 3, i % 2 ? '#fff3cf' : '#5d3f8c');
    });
    b.on('mag', () => b.all('#4fd0c0').waves('#3aa79a', 6, 1.4, 6).waves('#2c857c', 11, 1.4, 6, 3));
    b.name('Inner Peace', { font: 'script', color: '#fff3cf' });
  },
  // From one end to the other, louder and louder.
  zuri: (b) => {
    b.all('#16122e');
    const high = [2, 3, 5, 4, 7, 5, 8, 6, 3, 5, 9, 7, 4, 6, 8, 10, 7, 9, 5, 8, 11, 6, 9, 7, 10];
    for (let i = 0; i < 78; i++) {
      const n = high[(i * 7) % 25];
      for (let j = 0; j < n + i / 14; j++) {
        b.c.fillStyle = `hsl(${(185 + i * 3.4) % 360} 95% ${58 - j}%)`;
        b.c.fillRect(-34 + i * 1.25, 4 - j * 0.85, 0.95, 0.6);
      }
    }
    b.at('stock', (x, y, r) => b.ball(K, x, y, r * 1.1, '#2fc6da', 0.24).pic('vinyl', x, y, r * 2, '#ee429a'));
    b.on('mag', () => b.all('#ee429a').bands(4, 0.5, '#efe03a', 2, '', 0.5, '#efe03a', 2, '', 0.5, '#efe03a', 2, '', 0.5, '#efe03a'));
    b.name('BASS DROP', { font: 'neon', color: '#efe03a', plate: '#16122e', edge: '#2fc6da' });
  },
  // The bank always wins, and Yun is the bank.
  yun: (b) => {
    b.all('#f7f1e3');
    b.on('body', () => b.all('#1f6b52').checks('rgba(255,255,255,.07)', 1.1, 45));
    b.on('guard', () => {
      for (let i = 0; i < 4; i++) b.pic((['spade', 'heart', 'club', 'diamond'] as const)[i], 21.4 + i * 3.5, -3.4, 2.9, i % 2 ? '#d0202a' : K);
    });
    b.on('mag', () => b.all('#d0202a').checks('#f7f1e3', 1, 45));
    b.at('body', (x, y) => {
      if (!b.left) for (const [i, m] of (['club', 'diamond', 'spade'] as const).entries()) b.plate(x + i * 1.7, y + 0.1, 2.5, 3.4, '#fffaf0', '#8a8474', -14 + i * 14, 0.35, 0.1).pic(m, x + i * 1.7, y + 0.1, 1.7, i === 1 ? '#d0202a' : K, { turn: -14 + i * 14 });
    });
    b.name('HOUSE RULES', { font: 'saloon', color: '#f3cf63' });
  },
  // Everybody gets one.
  oona: (b) => {
    b.all('#f4f0ea').stripes('#e996ac', 4, 2, 30);
    b.on('stock guard', () => b.strewn(['medal', 'star', 'trophy'], ['#f0c94a'], 4.2, 5.8, { turn: 16, line: '#a83a4a', thick: 0.12 }));
    b.on('mag', () => b.all('#4a5f9a').strewn(['star'], ['#f0c94a'], 1.8, 2.8));
    b.name('PARTICIPATION TROPHY', { font: 'comic', color: '#f0c94a', plate: '#4a5f9a', edge: '#f0c94a' });
  },
  // Too much is a good start.
  dalia: (b) => {
    leopard(b, '#f0a3bd', '#d9527f', '#2a1620');
    b.on('mag', () => b.all('#c9a24a'));
    b.on('guard', () => b.all('#e8dfcc').stripes('#c9a24a', 2.2, 0.5, 20));
    b.at('guard', (x, y, r) => lips(b, x, y, r * 1.5, '#c8102e'));
    b.name('Makeover', { font: 'script', color: '#fff6e2', line: '#8f1f4a', shadow: '#5a1030' });
  },
  // There is no gun here. Go away.
  suri: (b) => {
    b.all('#4f6a3c').patches(5, '#26331f', '#6f8a4c', '#3c2f22', '#8aa35c');
    b.strewn(['leaf'], ['#26331f', '#7f9a55', '#5d7a42'], 3, 2.4);
    b.on('stock guard', () => b.strew(8.6, (x, y) => b.ball('#0f140c', x, y, 1.7).ball(W, x - 0.75, y, 0.62).ball(W, x + 0.75, y, 0.62).ball(K, x - 0.6, y + 0.1, 0.26).ball(K, x + 0.9, y + 0.1, 0.26)));
    b.name('NOBODY HERE', { font: 'stencil', color: '#a9bd78' });
  },
  // Fall in!
  imani: (b) => {
    b.all('#6e2f5a').bands(-0.4, 20, '#4f7d3a');
    b.on('stock guard', () => {
      for (let i = 0; i < 26; i++) gnome(b, -31 + i * 2.9, i > 17 && i % 2 ? -4.6 : 0.5, 3.3, ['#cf302b', '#2458cc', '#e8b024'][i % 3]);
    });
    b.on('body', () => b.all('#6e2f5a').bands(-4.7, 0.3, '#f0c24a', 3.95, '', 0.3, '#f0c24a'));
    b.on('mag', () => b.all('#f0c24a').bands(1, 3, '#6e2f5a', 1, '', 3, '#6e2f5a', 1, '', 3, '#6e2f5a', 1, '', 3, '#6e2f5a'));
    b.name('THE WHOLE SQUAD', { font: 'stencil', color: '#f0c24a' });
  },
  // Handle with care. Somebody else.
  mei: (b) => {
    b.all('#c39a63').stripes('rgba(110,74,34,.16)', 0.9, 0.35);
    b.on('stock', () => b.stripes('#e3cf9a', 60, 3.4, 0, -17));
    b.at('stock', (x, y) => b.plate(x - 5.6, y + 0.4, 6.6, 4.6, W, '#8a6a3a', -5).words('FRAGILE', x - 5.6, y - 0.8, 1.3, { font: 'stencil', color: '#cf302b', turn: b.left ? 5 : -5, width: 5.6 }) && bars(b, x - 7.8, y + 0.6, 4.4, 1.6));
    b.on('guard', () => {
      b.all('#cf302b');
      for (let i = 0; i < 5; i++) b.pic('arrow', 27 + i * 3.2, -0.8, 2.8, '#efebe2');
    });
    b.on('body', () => b.all('#cf302b').stripes('#dd5a50', 60, 2.4, 24, 6).stripes('#dd5a50', 60, 0.9, 24, 9.4));
    b.name('EXPRESS DELIVERY', { font: 'stencil', color: '#efebe2' });
  },
  // All rise.
  ngozi: (b) => {
    b.all('#5b2a6a').strewn(['gavel', 'scales'], ['#e2a43a'], 3.1, 4.6, { turn: 14 });
    b.on('guard', () => b.all('#e07a26').stripes('#f4d9a0', 2.2, 0.7));
    b.on('body', () => b.all('#3a1a46').bands(-6.6, 0.8, '', 0.3, '#e2a43a').bands(-0.15, 0.3, '#e2a43a'));
    b.name('CONTEMPT OF COURT', { font: 'slab', color: '#f0c060' });
  },
  // First the ice, then the sun cream.
  runa: (b) => {
    b.fade(-34, 42, '#d9e1e4', '#8fc7e4', '#f7d58a', '#f4902a', '#e0402a');
    b.on('stock', () => b.strewn(['snow'], ['#3a8fd0', '#ffffff'], 3, 3.6));
    b.on('guard', () => {
      for (let i = 0; i < 4; i++) b.pic('flame', 25 + i * 4.8, -3.2 - (i % 2), 5.4 + (i % 2), i % 2 ? '#ffd23a' : '#fff2b0');
    });
    b.on('mag', () => b.all('#f46a2a').strewn(['sun'], ['#ffe27a'], 2.8, 3.6));
    b.name('Heat Wave', { font: 'script', color: '#ffffff', line: '#2a6fa8', shadow: '#b8351c' });
  },
  // It all hangs together. Mostly by a thread.
  vesna: (b) => {
    b.all('#b98a56').dots('rgba(90,56,24,.35)', 1.1, 0.2).dots('rgba(250,225,180,.25)', 1.7, 0.16);
    b.on('stock guard', () => notes(b));
    b.on('mag', () => foil(b));
    b.on('body', () => b.all('#76775a').patches(4, '#43432f', '#8f9070'));
    b.name('EXHIBIT A', { font: 'typed', color: K, plate: '#efe6cc', edge: '#c94a2a' });
  },
  // Third today.
  kofi: (b) => {
    b.all('#2458cc').stripes('#ffffff', 60, 1.2, 28, -22).stripes('#f28a24', 60, 3.6, 28, -20.4);
    b.on('body', () => b.all('#2458cc').stripes('#f28a24', 60, 3, 28, 4).stripes('#ffffff', 60, 0.8, 28, 7.8));
    b.on('guard', () => b.all('#ffffff').checks(K, 1.5));
    b.on('mag', () => b.all('#f28a24').strewn(['sneaker'], ['#ffffff'], 3, 4, { turn: 8 }));
    b.name('PERSONAL BEST', { font: 'slab', color: '#ffffff', line: '#142f78' });
  },
  // The bath is still running.
  haru: (b) => {
    b.all('#e9e2d0');
    for (let i = 0; i < 48; i++) for (let j = 0; j < 12; j++) b.plate(-46.7 + i * 2.7, -12.6 + j * 2.7, 2.45, 2.45, (i * 5 + j * 3) % 7 ? '#dfe9ea' : '#2e3a78', '', 0, 0.25);
    b.waves('rgba(60,140,200,.75)', 0.2, 1.1, 7).waves('rgba(38,96,170,.75)', 2, 1, 5, 2);
    b.on('stock guard', () => b.strew(3.4, (x, y) => b.ball('rgba(255,255,255,.55)', x, y, 0.35 + b.roll() * 0.6, '#ffffff', 0.12)));
    b.at('stock', (x, y, r) => bathDuck(b, x, y, r * 0.9));
    b.on('mag', () => b.all('#2e3a78').strewn(['duck'], ['#8fc7e4'], 3, 4, { turn: 12 }));
    b.name('DRIPPING TAP', { font: 'wet', color: '#2e62b8', plate: '#f4f7f7', edge: '#2e3a78' });
  },
  // See me after the raid.
  emil: (b) => {
    b.all('#f7f3e4');
    for (let i = -48; i < 80; i += 0.8) b.line('rgba(90,150,200,.35)', 0.06, i, -14, i, 18);
    for (let j = -14; j < 18; j += 0.8) b.line('rgba(90,150,200,.35)', 0.06, -48, j, 80, j);
    scrawl(b, '#39404c');
    b.on('stock', () => b.line('#d0202a', 0.35, -14.5, -14, -14.5, 18));
    b.at('stock', (x, y, r) => b.words('4/10', x + 0.5, y, r * 0.86, { font: 'crayon', color: '#d0202a', turn: -10 }).ball('', x + 0.5, y, r * 1.06, '#d0202a', 0.3));
    b.at('guard', (x, y) => b.words('SEE ME!', x, y, 2, { font: 'marker', color: '#d0202a', turn: -4 }));
    b.name('From One to Ten', { font: 'crayon', color: '#24344c', plate: '#f7f3e4' }).line('#d0202a', 0.25, -5, -0.35, 15, -0.55);
  },
  // To be continued.
  idris: (b) => {
    b.all('#1d1d21');
    b.on('stock guard', () => {
      for (let i = 0; i < 26; i++) {
        const x = -33 + i * 4.4;
        b.plate(x, -2, 3.8, 3.4, i % 2 ? '#c99a3a' : '#8c6a26', '', 0, 0.3);
        for (const y of [-4.7, 0.7, 3.4, -7.4]) for (const q of [0, 1.47, 2.93]) b.plate(x - 1.5 + q, y, 0.72, 0.86, W, '', 0, 0.2);
        b.pic((['skull', 'boom', 'eyes', 'heart', 'run', 'cat'] as const)[i % 6], x, -2, 2.6, '#1d1d21', { read: true });
      }
    });
    b.on('mag', () => b.all('#c99a3a'));
    b.name('CLIFFHANGER', { font: 'theatre', color: '#e8c05a' });
  },
  // The tablecloth was the best part.
  tadeo: (b) => {
    b.all('#f4efe4').plaid(3.2, ['#c8362c', 0, 0.5, 0.55]);
    b.on('body', () => {
      b.all('#40546a');
      if (!b.left) for (let i = 0; i < 5; i++) b.pic('star', -4.6 + i * 4.4, -4.6, 2.7, '#33455a', { line: '#f0dcb8', thick: 0.09 });
    });
    b.at('stock', (x, y, r) => b.pic('fork', x + 0.4, y, r * 2, K, { line: '#f4efe4', thick: 0.12 }));
    b.name('ZERO STARS', { font: 'theatre', color: '#f0dcb8' });
  },
  // Everything must go. You first.
  baptiste: (b) => {
    b.all('#7a1f3a').stripes('#92304c', 2.4, 1.2, 45);
    b.on('stock guard mag', () => b.strew(5.4, (x, y, n) => b.burst(n % 2 ? '#ffd23a' : '#ff5a2a', x, y, 2.4).words(['-50%', '2 FOR 1', 'NEW!', '-99%'][n % 4], x, y, 1.15, { font: 'comic', color: n % 2 ? '#a31621' : '#ffffff', turn: b.left ? 10 : -10, width: 3.7 })));
    b.name('BUY ONE, GET ONE', { font: 'comic', color: '#a31621', plate: '#ffd23a', edge: '#ffffff' });
  },
  // Please wait. Please wait. Please w
  jin: (b) => {
    b.all('#23262b');
    blocks(b, ['#8a9096', '#43484f', '#f45030', '#2fe0d0', '#e8e8e8', '#5a6068']);
    b.on('mag', () => b.all('#f45030'));
    for (const [d, k] of [[-0.35, '#2fe0d0'], [0.35, '#ff3060'], [0, '#ffffff']] as const) b.c.save(), b.c.translate(d, 0), b.name('LAG LAG LAG', { font: 'pixel', color: k }), b.c.restore();
  },
  // Ice, fresh from the glacier. Large ones at an extra price.
  ulf: (b) => {
    b.all('#c8d0cc');
    const r = dice('ice');
    for (let i = 0; i < 40; i++) for (let j = 0; j < 10; j++) b.plate(-46 + i * 3.4 + (j % 2) * 1.7, -12.4 + j * 3.2, 3.2, 3, ['#e6f1f3', '#b9dbe6', '#9ccbdd', '#d3e8ee'][Math.floor(r() * 4)], '#f7fcfd', 0, 0.5).line('#ffffff', 0.22, -47 + i * 3.4 + (j % 2) * 1.7, -12.4 + j * 3.2, -46.2 + i * 3.4 + (j % 2) * 1.7, -13.3 + j * 3.2);
    b.on('guard', () => awning(b, 23, 55, -7, 3.6));
    b.on('stock', () => awning(b, -34, -9, -7, 3.6));
    b.at('stock', (x, y) => b.plate(x, y + 1.6, 7.4, 4, '#8a4a2a', '#3a2a22', -4).words('ICE 9.-', x, y + 1.6, 2.1, { font: 'marker', color: '#ffffff', turn: b.left ? 4 : -4, width: 6.4 }));
    b.on('mag', () => b.all('#f06a28'));
    b.name('Small Business', { font: 'crayon', color: '#3a2a22', plate: '#f4efe0', edge: '#8a4a2a' });
  },
  // It goes on on the other side.
  casimir: (b) => {
    b.all('#1d1a1f');
    speech(b, 'AND NOW, AT LAST, YOU SHALL HEAR MY PLAN. IT BEGAN, AS ALL GREAT THINGS DO, WITH A CAT. NO, SIT DOWN. I AM NOT FINISHED. WHERE WAS I? AH YES. THE CAT.', '#b8202f');
    b.on('mag body', () => b.all('#b8202f'));
    b.at('stock', (x, y, r) => b.pic('cat', x, y, r * 2, W, { line: '#1d1a1f', thick: 0.2, read: true }));
    b.name('Monologue', { font: 'gothic', color: W });
  },
  // Wherever this suitcase has been, it was sent back.
  bellhop: (b) => {
    b.all('#a01c2c').dots('#8a1524', 1.2, 0.3);
    b.on('mag', () => b.all('#8a5a32').bands(7.6, 1.5, '#5a3518', 0.22, '#dba83a', 4.4, '', 1.5, '#5a3518', 0.22, '#dba83a'));
    const r = dice('labels');
    b.on('body guard', () => b.strew(3.9, (x, y, n) => {
      const t = (r() - 0.5) * 50;
      if (n % 2) b.ball(['#2f8f8a', '#efe9dd', '#e8a0b0'][n % 3], x, y, 1.7, '#efe9dd', 0.18).pic((['island', 'boat', 'plane', 'tent'] as Motif[])[n % 4], x, y, 2.2, n % 3 === 1 ? '#a01c2c' : '#1d1a1f');
      else b.plate(x, y, 4, 2.4, ['#dba83a', '#efe9dd', '#2f8f8a'][n % 3], '#1d1a1f', t).pic((['anchor', 'bell', 'palm', 'cone'] as Motif[])[(n >> 1) % 4], x, y, 2, '#1d1a1f', { turn: t });
    }));
    b.name('EXCESS BAGGAGE', { font: 'typed', color: '#1d1a1f', plate: '#efe9dd', edge: '#dba83a' });
  },
  // It is acid. She calls it soup.
  tamsin: (b) => {
    b.all('#3f2a5e').strewn(['drop'], ['#59407e', '#33204d'], 2.6, 2.8, { turn: 20 });
    b.on('stock', () => {
      b.strew(5, (x, y) => splash(b, x, y, 1 + b.roll() * 1.5, b.roll() < 0.7 ? '#b7e02a' : '#e8ff8a'));
      drips(b, -5.4, 2.4, '#b7e02a', 1.7);
    });
    b.at('stock', (x, y, r) => b.left && soup(b, x, y, r));
    b.on('guard', () => {
      b.all('#b7e02a');
      b.strew(3, (x, y) => b.ball(b.roll() < 0.5 ? '#d6f56a' : '#8db81a', x, y, 0.3 + b.roll() * 0.5));
      b.bands(-2.5, 9, '#3f2a5e');
      drips(b, -2.6, 1.5, '#b7e02a', 1.5);
    });
    b.name('HOLD MY SOUP', { font: 'marker', color: '#3f2a5e' });
  },
  // Red flannel, and a whole street that owes her.
  wanda: (b) => {
    b.all('#a3231d').plaid(4.2, ['#1a1414', 0, 0.42, 0.62], ['#e9b83a', 0.58, 0.05, 0.75], ['#f1e6d2', 0.82, 0.05, 0.6]);
    b.at('stock', (x, y, r) => b.left && b.plate(x, y, r * 2.5, r * 1.9, '#f1e6d2', '#1a1414', 5, 0.5, 0.26).pic('house', x - r * 0.62, y - r * 0.02, r * 1.15, '#a3231d', { turn: 5 }).words('PAY UP', x + r * 0.55, y, r * 0.62, { font: 'saloon', color: '#1a1414', turn: -5, width: r * 1.2 }));
    b.on('guard', () => {
      b.all('#f1e6d2').bands(-14, 8.75, '', 0.22, '#a3231d', 2.74, '', 0.22, '#a3231d');
      b.bands(-2.1, 9, '#2a2f3c');
      for (let i = 0; i < 7; i++) b.pic('house', 9.6 + i * 2.1, -1.1, 2.1, i % 3 ? '#e9b83a' : '#f1e6d2');
    });
    b.name('RENT IS DUE', { font: 'saloon', color: '#a3231d' });
  },
  // Everybody will hear of this.
  carla: (b) => {
    b.all('#1e8f8c').dots('rgba(255,255,255,.16)', 1.3, 0.34);
    b.strew(4.6, (x, y, n) => {
      const text = ['?!', 'NO!', 'HA HA', 'SHE DID WHAT', '...', 'OH!', 'PSST', 'AND THEN'][n % 8];
      bubble(b, x, y, text.length > 5 ? 5.4 : 3.6, 2.5, text, ['#ffffff', '#f3c53a', '#ffd9e2'][n % 3]);
    });
    b.name('WORD OF MOUTH', { font: 'comic', color: '#f3c53a', plate: '#14403f', edge: '#f3c53a' });
  },
  // One more night in room 13.
  concierge: (b) => {
    b.all('#6b0f1c');
    for (let j = -8; j < 10; j++) for (let i = -30; i < 42; i++) if ((i + j) & 1) b.pic((i + j * 3) % 4 === 1 ? 'crown' : 'spade', i * 1.5, j * 1.5, 1.15, '#8d1f2e');
    b.on('stock', () => b.line('#d8ab4a', 0.3, -30, -2.7, -13, -2.3, -7, -4.6));
    b.on('guard', () => b.all('#8d1f2e').bands(-3.4, 0.3, '#d8ab4a', 2.9, '', 0.3, '#d8ab4a'));
    b.at('stock', (x, y, r) => {
      if (!b.left) b.c.save(), b.c.translate(x + 9.4, y - 2.4), b.c.scale(1.35, 1), b.ball('#d8ab4a', 0, 0, r * 0.62, '#f4dc98', 0.18), b.c.restore(), b.words('13', x + 9.4, y - 2.4, r * 0.66, { font: 'slab', color: '#4a0a14' });
    });
    b.name('Late Checkout', { font: 'script', color: '#f4dc98' });
  },
  // Stand clear.
  corin: (b) => {
    b.all('#b3241c').plaid(4.4, ['#150f10', 0, 0.5, 0.66]);
    b.on('stock', () => b.all('#6d4424').stripes('#8a5a32', 1.3, 0.4, 84));
    b.at('stock', (x, y, r) => b.pic('axe', x, y, r * 1.9, '#f2ead8'));
    b.on('guard', () => b.all('#2f5a3a'));
    b.on('body', () => b.bands(0.05, 6, '#2f5a3a').strew(2.1, (x, y) => y > -1.6 && y < 0.4 && b.pic('pine', x, y, 2.2, '#234a2e')));
    b.name('TIMBER!', { font: 'slab', color: '#f2ead8', line: '#150f10' });
  },
  // Hot metal and tape. Nobody understood the rest.
  goran: (b) => {
    b.fade(-9, 22, '#6d7880', '#7c868c', '#8a8a80', '#c9a04a', '#b0623a', '#7a4a86', '#3f6fb0', '#5fa4c8');
    for (let x = -46; x < 78; x += 0.55) b.ball('#4c555b', x, -6.4 + Math.sin(x * 9) * 0.08, 0.34).ball('#a4adb2', x - 0.08, -6.5, 0.15);
    b.strew(7.5, (x, y) => b.line('rgba(20,24,28,.35)', 0.1, x, y, x + 2.4, y - 0.6));
    b.on('stock guard', () => tape(b, -20, -4, 13, 5, 3));
    b.on('body', () => {
      const [x, y] = b.left ? [11.3, -2.6] : [11.3, -3.35];
      tape(b, x, y, 17.4, b.left ? 3.9 : 4.7, -1.5);
    });
    b.name('MMMF', { font: 'stencil', color: '#23282c' });
  },
  // Everybody jump out on three.
  dario: (b) => {
    b.all('#1b2a6b');
    confetti(b, ['#ff4f8b', '#ffd23a', '#3fe0c5', '#ffffff', '#ff8a2a', '#9b6bff']);
    b.on('stock', () => b.all('#ff4f8b').stripes('#ffd23a', 3, 1.5, 28));
    b.at('stock', (x, y, r) => b.ball('#1b2a6b', x, y, r * 1.02).pic('cake', x, y - 0.1, r * 1.5, '#ffffff'));
    b.on('body', () => b.all('#ffd23a').stripes('#1b2a6b', 2, 1));
    b.name('SURPRISE\nPARTY', { font: 'comic', color: '#ffd23a', line: '#c21f5a', shadow: '#0d1540' });
  },
  // It worked before, and it will work again. Mostly.
  greta: (b) => {
    b.all('#1f6672');
    for (const [i, [x, y, r]] of [[-12.6, 1.4, 2.6], [-26, 3.6, 3], [-15.6, -4, 2.2], [-22, -4.4, 2.4], [-1.4, 3.6, 2.6], [0.8, 7.8, 2.4], [17, 5, 2.6]].entries()) mended(b, x, y, r, ['#e07a2a', '#f0e2c0', '#8fb04a'][i % 3], (b.roll() - 0.5) * 50);
    b.strewn(['bandage'], ['#f0c6a0'], 2.6, 6.4, { turn: 60, line: '#8a5a3a', thick: 0.06 });
    b.on('stock', () => b.line('#f0e2c0', 0.22, -29, 5, -29, -4));
    b.on('body', () => {
      b.all('#e07a2a').bands(0.0, 4, '#1f6672');
      if (!b.left) b.pic('robot', -5.3, -3.4, 3.8, '#f0e2c0', { turn: -8, line: '#1f3a42', thick: 0.1 }).pic('heart', 1.2, -3.2, 2.6, '#f0e2c0');
    });
    b.name('SECOND CHANCE', { font: 'slab', color: '#f0e2c0', line: '#17434c' });
  },
  // Turn it up.
  rike: (b) => {
    b.all('#141216');
    fire(b, -29.4, -12, ['#ff2f92', '#ff8a2a', '#ffe14a']);
    b.on('body', () => {
      b.all('#ff2f92').shape('#141216', -9, 1.4, -6, -0.9, 0, -0.2, 6, -1.5, 13, 0, 13, 3, -9, 3);
      for (let i = 0; i < 6; i++) b.line('#f6e8c8', 0.09, -9, -5.9 + i * 0.55, 13, -5.9 + i * 0.55);
      if (!b.left) b.plate(-1.6, -4.5, 5.6, 1.3, '#141216', '#c9ccd2').plate(-1.6, -2.9, 5.6, 1.1, '#141216', '#c9ccd2').pic('bolt', 10.6, -3, 3.4, '#ffe14a', { line: '#141216', thick: 0.12 });
    });
    b.name('POWER CHORD', { font: 'neon', color: '#ffe14a', plate: '#141216', edge: '#ff2f92' });
  },
  // The fish was this long. No, longer.
  otto: (b) => {
    b.all('#1c3a66').waves('#2d5f94', -7.5, 1.3, 7).waves('#1c3a66', -6.6, 1.3, 7).waves('#3f86ad', -2.4, 1.3, 7, 3).waves('#24507f', -1.5, 1.3, 7, 3);
    b.on('body', () => {
      b.ball('#ffd98a', -1.2, -9.6, 1.5);
      longFish(b, -4.6, 8.8, -4.6);
    });
    b.on('mag', () => b.all('#f0e3c4').bands(3.4, 1, '#1c3a66', 9.6, '', 4, '#1c3a66').bands(12.7, 0.35, '#c8402f'));
    b.name('LONG\nSTORY', { font: 'slab', color: '#1c3a66' });
  },
  // Never skip it.
  tove: (b) => {
    b.all('#10837f').stripes('#0c6b69', 3.2, 1.6, 30);
    b.on('body', () => {
      b.bands(-5.6, 0.5, '#f28a24', 0.4, '', 2, '#f28a24', 0.4, '', 0.5, '#f28a24');
      b.pic('barbell', -2.2, -4.1, 3.6, '#ffffff', { line: '#0a4a4a', thick: 0.1 });
      if (b.left) b.pic('barbell', 4.4, -4.1, 5.8, '#ffffff', { line: '#0a4a4a', thick: 0.1 });
      else b.plate(5, -4.1, 4.3, 3, '#ffffff', '#0a4a4a', 0, 0.3).words('+1', 5, -4.1, 2, { font: 'slab', color: '#f28a24' });
    });
    b.on('mag', () => b.all('#f28a24').bands(3, 1.4, '#ffffff', 8.6, '', 3, '#ffffff'));
    b.name('LEG\nDAY', { font: 'marker', color: '#ffffff', line: '#0a4a4a' });
  },
  // Shhh. They are asleep.
  lenz: (b) => {
    b.all('#556b3a').patches(3.4, '#475c30', '#6b8346', '#3b4d2a').dots('rgba(200,220,140,.2)', 1.3, 0.2);
    b.strewn(['bird'], ['#e9dfc4', '#c9743a', '#2b3a22'], 2.9, 4.4, { turn: 10 });
    b.on('guard stock', () => b.strewn(['leaf', 'flower'], ['#8fae5a', '#e9dfc4'], 1.7, 3.2));
    b.name('DO NOT DISTURB', { font: 'theatre', color: '#f3ead2', plate: '#7a2f22', edge: '#e3c98c' });
  },
  // And then he will get up. Really.
  mato: (b) => {
    b.all('#a9c9ea').stripes('#ffffff', 2.6, 1.1).stripes('#5f8cc4', 2.6, 0.22, 0, 0.44);
    b.strewn(['moon', 'star', 'moon'], ['#f6d873', '#ffffff'], 2.5, 4.2, { turn: 24, line: '#4a6fa8', thick: 0.1 });
    b.on('guard', () => {
      for (const [i, h] of [1.4, 1.9, 2.5, 3.1].entries()) b.words('Z', 24.4 + i * 3.3, -2.6 - i * 0.2, h, { font: 'comic', color: '#ffffff', line: '#35528a', turn: b.left ? 12 : -12 });
    });
    b.name('Five More Minutes', { font: 'crayon', color: '#35528a', plate: '#fff8dc', edge: '#5f8cc4' });
  },
  // Last reminder. Then come the rivets.
  signe: (b) => {
    b.all('#efe9d8');
    for (let y = -11.6; y < 14; y += 0.62) {
      const from = -48 + b.roll() * 3;
      for (let x = from; x < 80; x += 6.4) b.line('rgba(40,44,60,.42)', 0.16, x, y, x + 2 + b.roll() * 3.4, y);
    }
    b.on('body', () => {
      b.stripes('#c8302a', 60, 0.8, 24, 33.4);
      b.c.save(), b.c.translate(28.6, -8.5), b.c.rotate(-0.07);
      b.plate(0, 0, 11.4, 2.5, '#efe9d8', '#c8302a', 0, 0.3, 0.34).words('NOT PAID', 0, 0, 1.45, { font: 'typed', color: '#c8302a', width: 10 });
      b.c.restore();
    });
    b.on('mag', () => b.all('#2c5a88').bands(2, 0.4, '#efe9d8'));
    b.at('mag', (x, y, r) => b.pic('mail', x, y + 0.7, r * 1.7, '#efe9d8'));
    b.name('FINAL NOTICE', { font: 'typed', color: '#c8302a', plate: '#efe9d8' });
  },
  // Fifty for coming. The rest for leaving again.
  bruno: (b) => {
    denim(b);
    b.on('body', () => {
      stitches(b, '#f0a83a', -7, -6.6, 37, -9.5);
      stitches(b, '#f0a83a', -7, -4.4, 37, -7.3);
      b.pic('wrench', 23.6, -8.1, 3, '#f0a83a', { turn: 40 }).burst('#ffd23a', 30.6, -8.5, 2.5).words('50.-', 30.6, -8.5, 1.5, { font: 'slab', color: '#a3231d', turn: b.left ? 6 : -6 });
    });
    b.on('mag', () => {
      denim(b, '#24406b');
      b.line('#f0a83a', 0.14, 8.4, 2, 8.4, 9.4, 10.7, 10.8, 13, 9.4, 13, 2);
    });
    b.name('CALL-OUT FEE', { font: 'slab', color: '#ffffff', line: '#1c3355' });
  },
  // Four hours at a low heat.
  hedda: (b) => {
    b.all('#1d3a34');
    b.on('body', () => {
      for (let i = 0; i < 9; i++) b.pic('flower', 1.8 + i * 1.8, -6 + (i % 2) * 0.1, 1.6, ['#e8543a', '#f3b53a', '#f2ead8'][i % 3]);
      for (let i = 0; i < 9; i++) b.pic('leaf', 2.6 + i * 1.8, -0.9 + Math.abs(i - 4) * -0.35, 1.5, '#6fa05a', { turn: i * 40 });
    });
    b.on('guard', () => {
      b.all('#d8402f');
      const [x, y] = [9, -13.6];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.pic('leaf', x + Math.sin(a) * 5.7, y - Math.cos(a) * 5.7, 2.1, i % 2 ? '#1d3a34' : '#f3b53a', { turn: (a * 180) / Math.PI });
        b.ball('#f2ead8', x + Math.sin(a + 0.26) * 4.5, y - Math.cos(a + 0.26) * 4.5, 0.32);
      }
      b.pic('flower', x - 2.9, y - 0.6, 3.6, '#f2ead8').pic('flower', x + 2.9, y - 0.6, 3.6, '#f2ead8').ball('#f3b53a', x - 2.9, y - 0.6, 0.62).ball('#f3b53a', x + 2.9, y - 0.6, 0.62);
    });
    b.on('mag', () => b.all('#f3b53a').strewn(['flower'], ['#d8402f'], 1.9, 2.5));
    b.name('SLOW COOKER', { font: 'creepy', color: '#ffe9a8' });
  },
  // For all legs, from four upwards.
  sven: (b) => {
    b.all('#2b5f9a');
    b.on('body', () => b.zigzag('#f3efe2', -6.3, 0.7, 1.4, 0.2).zigzag('#f3c53a', -1.4, 0.7, 1.4, 0.2));
    b.on('guard', () => {
      b.all('#f3efe2').bands(-22, 5.2, '#2b5f9a').zigzag('#2b5f9a', -16.4, 0.9, 1.8, 0.35);
      const [x, y, r] = [9, -13.2, 4.6];
      b.ball('#f3efe2', x, y, r).pic('bug', x, y, r * 1.6, '#23282c').ball('', x, y, r, '#d8302a', 0.95).line('#d8302a', 0.95, x - r * 0.7, y - r * 0.7, x + r * 0.7, y + r * 0.7);
    });
    b.on('mag', () => b.all('#f3c53a').strewn(['bug'], ['#23282c'], 1.9, 2.6, { turn: 180 }));
    b.name('BUG SPRAY', { font: 'marker', color: '#f3efe2' });
  },
  // Room for one more crown.
  femi: (b) => {
    b.all('#0f7f86');
    b.c.save(), b.c.translate(10.4, -4.8);
    for (let i = 0; i < 18; i++) b.shape(i % 2 ? '#0f7f86' : '#13989c', 0, 0, Math.cos((i / 9) * Math.PI) * 70, Math.sin((i / 9) * Math.PI) * 70, Math.cos(((i + 1) / 9) * Math.PI) * 70, Math.sin(((i + 1) / 9) * Math.PI) * 70);
    b.c.restore();
    b.strewn(['crown', 'star'], ['#f3c53a', '#ffe48a'], 2.4, 4.2, { turn: 16 });
    b.on('guard', () => b.all('#f3c53a'));
    b.name('BIG HEAD', { font: 'comic', color: '#ffe14a', line: '#6a1f5a', shadow: '#083c40' });
  },
  // Turn left at the tower. No, the other tower.
  noor: (b) => {
    chart(b);
    b.on('guard', () => b.all('#e07a2a'));
    b.name('WRONG TURN', { font: 'slab', color: '#c8302a', line: '#f6efdc' });
  }
};

/** Four strokes and one across. */
function tally(b: Brush, x: number, y: number, color: string): void {
  for (let i = 0; i < 4; i++) b.line(color, 0.32, x + i * 0.85, y - 1.6 + (i % 2) * 0.2, x + i * 0.85 + 0.12, y + 1.4);
  b.line(color, 0.32, x - 0.7, y + 0.9, x + 3.3, y - 0.9);
}

/** A number in a ball. */
function count(b: Brush, n: string, x: number, y: number, r: number, color = '#35485c'): Brush {
  return b.ball(color, x, y, r, '#ffffff', 0.3).words(n, x, y, r * 1.15, { font: 'slab', color: '#ffffff' });
}

function clock(b: Brush, x: number, y: number, r: number, hour: number, minute: number): void {
  b.ball('#f0dfae', x, y, r, '#d8b56a', r * 0.16);
  for (let i = 0; i < 12; i++) b.line('#6d2233', r * 0.07, ...[0.74, 0.86].flatMap((k) => [x + Math.sin((i / 6) * Math.PI) * r * k, y - Math.cos((i / 6) * Math.PI) * r * k]));
  for (const [turn, long] of [[hour / 12, 0.45], [minute / 12, 0.68]]) b.line(K, r * 0.11, x, y, x + Math.sin(turn * Math.PI * 2) * r * long, y - Math.cos(turn * Math.PI * 2) * r * long);
}

/** Wool: every stitch is a small V. Eight by eight of them repeat, `x` is the second colour. */
function knit(b: Brush, base: string, color: string, dark: string, rows: string[]): void {
  const w = 0.82;
  const h = 0.66;
  const { a } = b.c.getTransform();
  const tile = document.createElement('canvas');
  tile.width = Math.round(8 * w * Math.abs(a));
  tile.height = Math.round(8 * h * Math.abs(a));
  const c = tile.getContext('2d')!;
  c.scale(tile.width / (8 * w), tile.height / (8 * h));
  c.fillStyle = dark;
  c.fillRect(0, 0, 8 * w, 8 * h);
  c.lineWidth = 0.42;
  c.lineCap = 'round';
  for (const pass of [base, color]) {
    c.strokeStyle = pass;
    c.beginPath();
    for (let j = -1; j < 8; j++)
      for (let i = -1; i < 9; i++) {
        if ((rows[(j + 8) % 8][(i + 8) % 8] === 'x') !== (pass === color)) continue;
        const x = i * w;
        const y = j * h;
        c.moveTo(x + 0.12, y);
        c.lineTo(x + w / 2, y + 0.55);
        c.lineTo(x + w - 0.12, y);
      }
    c.stroke();
  }
  const wool = b.c.createPattern(tile, 'repeat')!;
  wool.setTransform(new DOMMatrix().scale((8 * w) / tile.width, (8 * h) / tile.height));
  b.all(wool);
}

/** The mouth of a shark from `x0` to `x1`: the upper teeth stand at `top`, the lower ones at `low`. */
function jaws(b: Brush, x0: number, x1: number, top: number, low: number): void {
  const mid = (top + low) / 2;
  b.shape('#a3141f', x0, mid, x0 + 2.6, top - 0.5, x1, top - 1.1, x1, low + 1.1, x0 + 2.6, low + 0.5);
  for (let x = x0 + 1.2; x < x1; x += 2.3) {
    const k = Math.min(1, (x - x0) / 3.4);
    b.shape('#ffffff', x, top - 1.1 * k, x + 2.3, top - 1.1 * k, x + 1.15, mid + 0.1 - 0.5 * (1 - k));
    b.shape('#ffffff', x + 1.15, low + 1.1 * k, x + 3.45, low + 1.1 * k, x + 2.3, mid - 0.1 + 0.5 * (1 - k));
  }
  b.ball('#ffffff', x0 + 3.4, top - 1.5, 0.95, K, 0.18).ball(K, x0 + 3.8, top - 1.4, 0.45).line(K, 0.34, x0 + 2, top - 2.8, x0 + 4.7, top - 2.1);
}

/** Spots of a big cat. */
function leopard(b: Brush, base: string, core: string, rim: string): void {
  b.all(base);
  b.strew(2.1, (x, y) => {
    b.ball(core, x, y, 0.62);
    const from = b.roll() * 6;
    b.c.strokeStyle = rim;
    b.c.lineWidth = 0.42;
    for (let i = 0; i < 3; i++) {
      b.c.beginPath();
      b.c.arc(x, y, 0.78, from + i * 2.1, from + i * 2.1 + 1.4);
      b.c.stroke();
    }
  });
}

function lips(b: Brush, x: number, y: number, w: number, color: string): void {
  const { c } = b;
  c.save();
  c.translate(x, y);
  c.scale(w / 10, w / 10);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-10, 0);
  c.bezierCurveTo(-7, -3, -4, -6, -2.4, -5);
  c.quadraticCurveTo(0, -3.6, 2.4, -5);
  c.bezierCurveTo(4, -6, 7, -3, 10, 0);
  c.bezierCurveTo(6, 6.5, -6, 6.5, -10, 0);
  c.fill();
  c.strokeStyle = '#5a0a18';
  c.lineWidth = 0.7;
  c.beginPath();
  c.moveTo(-9, 0);
  c.bezierCurveTo(-4, -1.6, -2, 0.6, 0, 0);
  c.bezierCurveTo(2, 0.6, 4, -1.6, 9, 0);
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.beginPath();
  c.ellipse(-3.2, 2.6, 2.2, 0.6, 0.2, 0, 7);
  c.fill();
  c.restore();
}

/** `y` is where it stands. */
function gnome(b: Brush, x: number, y: number, h: number, coat: string): void {
  b.plate(x, y - h * 0.2, h * 0.5, h * 0.42, coat, '', 0, h * 0.14).ball('#e8b48c', x, y - h * 0.48, h * 0.17);
  b.shape('#f3ecdc', x - h * 0.22, y - h * 0.47, x + h * 0.22, y - h * 0.47, x, y - h * 0.08);
  b.shape('#cf302b', x - h * 0.25, y - h * 0.52, x + h * 0.25, y - h * 0.52, x, y - h * 1.02).ball('#d98a6a', x, y - h * 0.44, h * 0.06);
  b.plate(x - h * 0.13, y - h * 0.01, h * 0.2, h * 0.1, K, '', 0, 0.1).plate(x + h * 0.13, y - h * 0.01, h * 0.2, h * 0.1, K, '', 0, 0.1);
}

/** Black bars as on every parcel. */
function bars(b: Brush, x: number, y: number, w: number, h: number): void {
  const r = dice('bars');
  for (let q = 0; q < w; q += 0.16 + r() * 0.3) b.line(K, 0.09 + r() * 0.12, x + q, y, x + q, y + h);
}

/** Pinned notes with red thread from one to the next. */
function notes(b: Brush): void {
  const at: [number, number][] = [];
  const list = ['duck', 'question', 'eyes', 'robot', 'cone', 'question', 'fish', 'moon'] as Motif[];
  b.strew(5.2, (x, y, n) => {
    const t = (b.roll() - 0.5) * 34;
    b.plate(x + 0.12, y + 0.16, 3.7, 3.1, 'rgba(40,20,0,.35)', '', t).plate(x, y, 3.7, 3.1, ['#f7efd8', '#f3dd7a', '#dfe7e4'][n % 3], '', t, 0.1).pic(list[n % 8], x, y + 0.2, 2.2, '#3a2a1c', { turn: t });
    at.push([x, y - 1.2]);
  });
  at.sort((p, q) => p[0] - q[0]);
  b.line('#c8202a', 0.16, ...at.flat());
  for (const [x, y] of at) b.ball('#c8202a', x, y, 0.34).ball('#ff8a80', x - 0.1, y - 0.1, 0.1);
}

/** Crumpled kitchen foil. */
function foil(b: Brush): void {
  b.all('#b9c0c4');
  for (let i = 0; i < 260; i++) {
    const x = b.roll() * 26;
    const y = b.roll() * 20;
    b.shape(['#e9eef0', '#8f989d', '#d2d9dc', '#a7afb4'][i % 4], ...Array.from({ length: 6 }, (_, k) => (k % 2 ? y : x) + (b.roll() - 0.5) * 3.4));
  }
}

function bathDuck(b: Brush, x: number, y: number, r: number): void {
  b.shape('#f2a01e', x + r * 0.95, y - r * 0.62, x + r * 1.55, y - r * 0.4, x + r * 0.95, y - r * 0.25);
  b.ball('#ffd23a', x - r * 0.2, y + r * 0.35, r * 0.8).ball('#ffd23a', x + r * 0.5, y - r * 0.5, r * 0.56);
  b.shape('#ffd23a', x - r * 0.8, y + r * 0.1, x - r * 1.35, y - r * 0.45, x - r * 0.5, y - r * 0.2).ball(K, x + r * 0.66, y - r * 0.62, r * 0.12).line('#e0a818', r * 0.12, x - r * 0.6, y + r * 0.25, x - r * 0.2, y + r * 0.6, x + r * 0.2, y + r * 0.25);
}

/** Handwriting that nobody can read. */
function scrawl(b: Brush, color: string): void {
  for (let y = -11.2; y < 17; y += 1.6) {
    for (let x = -46; x < 76; ) {
      const word: number[] = [];
      const end = x + 1.5 + b.roll() * 3.5;
      for (; x < end; x += 0.28) word.push(x, y - b.roll() * (b.roll() < 0.18 ? 1.15 : 0.6));
      b.line(color, 0.12, ...word);
      x += 0.8;
    }
  }
}

/** Small writing from end to end. */
function speech(b: Brush, text: string, color: string): void {
  const { c } = b;
  c.save();
  c.font = '700 1.7px "Barlow Condensed", sans-serif';
  c.fillStyle = color;
  if (b.left) c.scale(-1, 1);
  for (let j = 0; j < 17; j++) c.fillText(`${text} ${text} ${text}`, -90 - j * 13, -12 + j * 1.75);
  c.restore();
}

/** Squares of a picture that does not arrive. */
function blocks(b: Brush, colors: string[]): void {
  const { c } = b;
  const r = dice(colors.join());
  for (let j = 0; j < 20; j++)
    for (let i = 0; i < 80; i++) {
      if (r() < 0.45) continue;
      c.fillStyle = colors[Math.floor(r() * r() * colors.length)];
      c.fillRect(i * 1.6 - LANE.back, j * 1.6 - LANE.up, r() < 0.12 ? 9.6 : 1.62, 1.62);
    }
}

/** The striped roof of a market stall. */
function awning(b: Brush, x0: number, x1: number, y: number, h: number): void {
  const w = 2;
  for (let i = 0, x = x0; x < x1; i++, x += w) {
    const k = i % 2 ? '#ffffff' : '#d8362c';
    b.plate(x + w / 2, y + h / 2, w, h, k, '', 0, 0).ball(k, x + w / 2, y + h, w / 2);
  }
}

/** A splash with drops round it. */
function splash(b: Brush, x: number, y: number, r: number, color: string): void {
  const p: number[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const q = r * (i % 2 ? 0.55 : 0.8 + b.roll() * 0.7);
    p.push(x + Math.cos(a) * q, y + Math.sin(a) * q);
    if (i % 4 === 0) b.ball(color, x + Math.cos(a) * r * (1.5 + b.roll() * 0.5), y + Math.sin(a) * r * (1.4 + b.roll() * 0.4), r * (0.08 + b.roll() * 0.12));
  }
  b.shape(color, ...p).ball(color, x, y, r * 0.72);
}

/** Something thick runs down from `y`. */
function drips(b: Brush, y: number, long: number, color: string, step: number): void {
  b.bands(b.top, y - b.top, color);
  for (let x = -LANE.back; x < LANE.front; x += step) {
    const w = step * (0.32 + b.roll() * 0.2);
    const h = long * (0.25 + b.roll());
    b.plate(x, y + h / 2 - 0.3, w, h + 0.6, color, '', 0, w / 2);
  }
}

/** A bowl with something in it that glows and steams. */
function soup(b: Brush, x: number, y: number, r: number): void {
  const { c } = b;
  c.save();
  c.translate(x, y);
  c.scale(r / 10, r / 10);
  c.fillStyle = '#e9543a';
  c.beginPath();
  c.moveTo(-9, 0);
  c.bezierCurveTo(-8, 11, 8, 11, 9, 0);
  c.fill();
  c.fillStyle = '#ffffff';
  c.fillRect(-7.6, 3, 15.2, 1.6);
  c.fillStyle = '#b7e02a';
  c.strokeStyle = '#ffffff';
  c.lineWidth = 1.3;
  c.beginPath();
  c.ellipse(0, 0, 9, 2.6, 0, 0, 7);
  c.fill();
  c.stroke();
  c.strokeStyle = '#e8ff8a';
  c.lineWidth = 1.2;
  c.lineCap = 'round';
  for (const q of [-4, 0, 4]) {
    c.beginPath();
    c.moveTo(q, -3.6);
    c.bezierCurveTo(q - 2.4, -5.6, q + 2.4, -7.4, q, -9.8);
    c.stroke();
  }
  c.restore();
}

/** What somebody says, in a bubble. */
function bubble(b: Brush, x: number, y: number, w: number, h: number, text: string, color: string): void {
  const { c } = b;
  const tail = (): void => void b.shape(color, x - w * 0.24, y + h * 0.3, x - w * 0.34, y + h * 0.86, x + w * 0.02, y + h * 0.4);
  c.save();
  c.translate(x, y);
  c.scale(w / h, 1);
  b.ball(color, 0, 0, h / 2, '#14403f', 0.16);
  c.restore();
  tail();
  b.words(text, x, y, text.length > 5 ? h * 0.4 : h * 0.56, { font: 'comic', color: '#14403f', width: w * 0.82 });
}

/** A strip of silver tape, torn off at both ends. */
function tape(b: Brush, x: number, y: number, w: number, h: number, turn: number): void {
  const { c } = b;
  c.save();
  c.translate(x, y);
  c.rotate((turn * Math.PI) / 180);
  const p: number[] = [-w / 2, -h / 2, w / 2, -h / 2];
  for (let i = 1; i < 8; i++) p.push(w / 2 + (i % 2 ? 0.35 : -0.1), -h / 2 + (i / 8) * h);
  p.push(w / 2, h / 2, -w / 2, h / 2);
  for (let i = 7; i > 0; i--) p.push(-w / 2 - (i % 2 ? 0.35 : -0.1), -h / 2 + (i / 8) * h);
  b.shape('#c4c9cb', ...p);
  for (let i = 0; i < h / 0.3; i++) b.line(i % 3 ? 'rgba(255,255,255,.22)' : 'rgba(60,66,70,.25)', 0.07, -w / 2, -h / 2 + i * 0.3, w / 2, -h / 2 + i * 0.3 + (b.roll() - 0.5) * 0.2);
  c.restore();
}

/** Paper in the air: strips, dots and streamers. */
function confetti(b: Brush, colors: string[]): void {
  b.strew(1.15, (x, y, n) => {
    const k = colors[n % colors.length];
    if (n % 9 === 4) b.line(k, 0.24, ...Array.from({ length: 16 }, (_, i) => (i % 2 ? y + Math.sin(i * 1.1) * 0.55 : x + i * 0.16)));
    else if (n % 3) b.plate(x, y, 0.9, 0.5, k, '', b.roll() * 180, 0.05);
    else b.ball(k, x, y, 0.3);
  });
}

/** A patch, sewn on by hand. */
function mended(b: Brush, x: number, y: number, r: number, color: string, turn: number): void {
  const { c } = b;
  b.plate(x, y, r * 1.5, r * 1.2, color, '', turn, 0.3);
  c.save();
  c.translate(x, y);
  c.rotate((turn * Math.PI) / 180);
  c.setLineDash([0.42, 0.34]);
  c.strokeStyle = color === '#f0e2c0' ? '#c0502a' : '#f0e2c0';
  c.lineWidth = 0.16;
  c.strokeRect(-r * 0.75 + 0.3, -r * 0.6 + 0.3, r * 1.5 - 0.6, r * 1.2 - 0.6);
  c.restore();
}

/** Flames that blow back from the muzzle, one colour in the other. */
function fire(b: Brush, x0: number, x1: number, colors: string[]): void {
  colors.forEach((k, i) => {
    const s = 1 - i * 0.27;
    for (let y = -7; y < 12; y += 2.6) {
      const n = Math.round(y * 7) % 5;
      const long = (x1 - x0) * (0.5 + 0.09 * n) * s;
      const { c } = b;
      c.fillStyle = k;
      c.beginPath();
      c.moveTo(x1 + 5, y - 1.5 * s);
      c.bezierCurveTo(x1 - long * 0.35, y - 2.2 * s, x1 - long * 0.5, y + 1 * s, x1 - long, y - 0.5);
      c.bezierCurveTo(x1 - long * 0.6, y + 2 * s, x1 - long * 0.3, y + 0.8 * s, x1 + 5, y + 1.6 * s);
      c.fill();
    }
  });
}

/** One fish, from here to there, with a ruler under it. */
function longFish(b: Brush, x0: number, x1: number, y: number): void {
  const { c } = b;
  c.fillStyle = '#f08a5a';
  c.beginPath();
  c.moveTo(x1 - 0.6, y);
  c.bezierCurveTo(x1 - 2.4, y - 3.1, x1 - 7, y - 2.2, x0 + 3.4, y - 0.6);
  c.lineTo(x0 + 0.3, y - 2.6);
  c.lineTo(x0 + 1.2, y);
  c.lineTo(x0 + 0.3, y + 2.6);
  c.lineTo(x0 + 3.4, y + 0.6);
  c.bezierCurveTo(x1 - 7, y + 2.6, x1 - 2.4, y + 2.8, x1 - 0.6, y);
  c.fill();
  for (let x = x0 + 4.4; x < x1 - 4; x += 1.1) b.line('#c8502f', 0.16, x, y - 0.9, x + 0.45, y, x, y + 0.9);
  b.ball('#ffffff', x1 - 2.5, y - 0.75, 0.72).ball(K, x1 - 2.3, y - 0.7, 0.34).line('#8a2f1a', 0.18, x1 - 0.7, y + 0.1, x1 - 1.9, y + 0.8);
  b.bands(y + 3.3, 1.3, '#f3d36a');
  for (let i = 0; i < 80; i++) b.line(K, 0.09, x0 + i * 0.5, y + 3.3, x0 + i * 0.5, y + (i % 5 ? 3.8 : 4.2));
}

/** Blue cotton. */
function denim(b: Brush, color = '#33588f'): void {
  b.all(color);
  const { c } = b;
  c.lineWidth = 0.09;
  for (const [k, turn] of [['rgba(255,255,255,.2)', 1], ['rgba(10,20,50,.28)', 1.05]] as const) {
    c.strokeStyle = k;
    c.beginPath();
    for (let x = -80; x < 100; x += 0.3) c.moveTo(x * turn, b.top), c.lineTo(x * turn - 24, b.low);
    c.stroke();
  }
}

/** A double seam. */
function stitches(b: Brush, color: string, x0: number, y0: number, x1: number, y1: number): void {
  const { c } = b;
  c.save();
  c.setLineDash([0.62, 0.4]);
  for (const d of [0, 0.42]) b.line(color, 0.17, x0, y0 + d, x1, y1 + d);
  c.restore();
}

/** A map with a way through it that crosses itself. */
function chart(b: Brush): void {
  b.all('#f0e6c8').patches(5, '#cfe0b0', '#f0e6c8', '#bcd49a');
  b.waves('#8fc4d8', 1.2, 2.4, 19, 4);
  for (let x = -48; x < 80; x += 4) b.line('rgba(120,90,50,.28)', 0.08, x, b.top, x, b.low);
  for (let y = -12; y < 18; y += 4) b.line('rgba(120,90,50,.28)', 0.08, -48, y, 80, y);
  b.line('#ffffff', 0.9, 4, -9, 10, -6.8, 17, -8.2, 24, -5, 31, -7.6, 41, -6).line('#c9a26a', 0.55, 4, -9, 10, -6.8, 17, -8.2, 24, -5, 31, -7.6, 41, -6);
  const { c } = b;
  c.save();
  c.setLineDash([0.9, 0.8]);
  c.strokeStyle = '#c8302a';
  c.lineWidth = 0.42;
  c.beginPath();
  c.moveTo(5, -1);
  c.bezierCurveTo(12, 1, 9, -9, 15, -8.6);
  c.bezierCurveTo(21, -8.2, 12, -0.4, 20, -0.6);
  c.bezierCurveTo(28, -0.8, 24, -9.4, 31, -8.8);
  c.bezierCurveTo(37, -8.4, 30, -1, 39, -0.6);
  c.stroke();
  c.restore();
  b.pic('arrow', 8, -5, 3.4, '#c8302a', { turn: 180 }).pic('question', 36.8, -8.2, 2.4, '#3a2a1c', { read: true }).pic('pine', 21.4, -9, 2, '#5f8a4a').pic('pine', 23, -8.7, 1.7, '#5f8a4a').pic('tent', 28.6, -1.2, 2.2, '#3a2a1c').pic('pin', 14.4, -1.6, 2.6, '#c8302a');
}

export const isWrap = (id: string): boolean => id in ART;
export const WRAPS = Object.keys(ART);

/** The strip for this gun: the right side above, the left side below. `scale`: pixels for a centimetre. `short`: its barrel is a short one. */
export function paintWrap(id: string, gun: WeaponPlatformId, scale = 8, short = false): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = LONG * scale;
  canvas.height = HIGH * 2 * scale;
  const c = canvas.getContext('2d')!;
  const whole = PLANS[gun]!;
  const plan = short && whole.nameShort ? { ...whole, name: whole.nameShort } : whole;
  for (const left of [false, true]) {
    c.save();
    c.beginPath();
    c.rect(0, left ? HIGH * scale : 0, LONG * scale, HIGH * scale);
    c.clip();
    const up = LANE.up + (plan.rise ?? 0);
    if (left) c.setTransform(-scale, 0, 0, scale, LANE.front * scale, (HIGH + up) * scale);
    else c.setTransform(scale, 0, 0, scale, LANE.back * scale, up * scale);
    const b = new Brush(c, plan, left, id).mask();
    ART[id](b);
    b.wear();
    b.bare();
    c.restore();
  }
  return canvas;
}
