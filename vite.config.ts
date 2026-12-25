import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(join(dir, e.name)) : [join(dir, e.name)]));

/** Changes whenever a model or picture changes. It is part of their addresses, so browsers can keep them for good. */
function assetVersion(): string {
  const h = createHash('sha256');
  for (const f of filesIn('public/assets').sort()) h.update(f).update(readFileSync(f));
  return h.digest('hex').slice(0, 10);
}

/** Puts a smaller copy (.br) beside every file that shrinks. `server.js` sends that one to browsers that can read it. */
function squeeze(): Plugin {
  let out = 'dist';
  return {
    name: 'squeeze',
    apply: 'build',
    configResolved(c) {
      out = c.build.outDir;
    },
    async closeBundle() {
      const press = promisify(brotliCompress);
      await Promise.all(
        filesIn(out)
          .filter((f) => ['.js', '.css', '.json', '.glb', '.bin', '.svg'].includes(extname(f)))
          .map(async (f) => {
            const whole = readFileSync(f);
            const small = await press(whole, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: whole.length } });
            if (small.length < whole.length * 0.95) writeFileSync(`${f}.br`, small);
          })
      );
    }
  };
}

/** Page hosts may refuse to serve models, sounds and raw data, so a copy for one carries them as text (`loader.ts` turns them back). */
const asText: Plugin = {
  name: 'as-text',
  apply: 'build',
  closeBundle() {
    for (const f of filesIn('dist-page').filter((n) => ['.glb', '.bin', '.ogg'].includes(extname(n)))) {
      writeFileSync(`${f}.txt`, readFileSync(f).toString('base64'));
      rmSync(f);
    }
  }
};

/** What a published copy says about itself, for whoever searches for it. */
const about: Plugin = {
  name: 'about',
  transformIndexHtml: (html) =>
    html.replace(/\s*<link rel="manifest".*?>/, '').replace(
      '</title>',
      '</title>\n    <meta name="claude:search" content="Last Lift Out: a 3D extraction shooter for a phone, played with two thumbs. Ride a cable lift down into a valley with a dam, search cases, fight robots and rivals, then call the lift and get home with what you carry. Third-person view, realistic look, single player." />'
    )
};

export default defineConfig(({ mode }) => ({
  // `npm run build:page` makes a build that runs from any folder, without the cloud save.
  base: mode === 'page' ? './' : '/',
  define: { __ASSETS__: JSON.stringify(assetVersion()) },
  plugins: mode === 'page' ? [about, asText] : [squeeze()],
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  build: {
    outDir: mode === 'page' ? 'dist-page' : 'dist',
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 1300
  }
}));
