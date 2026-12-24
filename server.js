import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const distDir = path.join(__dirname, 'dist');

app.disable('x-powered-by');

app.get('/healthz', (_req, res) => {
  res.status(200).json({ ok: true, service: 'speranza-zero', game: 'Last Lift Out' });
});

/** Files whose address changes with their content (Vite's names, `?v=` on models) can stay in the browser for good. */
function keep(req, res, filePath) {
  if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-store');
  else if (req.query.v || /-[\w-]{8}\.(js|css|woff2?)$/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  else res.setHeader('Cache-Control', 'public, max-age=3600');
}

// The build leaves a smaller copy (.br) beside models and scripts.
const squeezed = new Set(
  fs.existsSync(distDir)
    ? fs.readdirSync(distDir, { recursive: true }).filter((f) => f.endsWith('.br')).map((f) => `/${f.split(path.sep).join('/').slice(0, -3)}`)
    : []
);

app.use((req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !squeezed.has(req.path)) return next();
  res.vary('Accept-Encoding');
  if (!req.acceptsEncodings('br')) return next();
  keep(req, res, req.path);
  res.type(path.extname(req.path));
  res.setHeader('Content-Encoding', 'br');
  res.sendFile(path.join(distDir, `${req.path}.br`), { cacheControl: false });
});

app.use(
  express.static(distDir, {
    cacheControl: false,
    setHeaders: (res, filePath) => keep(res.req, res, filePath)
  })
);

app.get('*', (req, res) => {
  // A missing file is an error, not the start page.
  if (path.extname(req.path)) return res.sendStatus(404);
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Last Lift Out runs at http://localhost:${PORT}`);
});
