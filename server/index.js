import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Store, resolveRoot } from './store.js';
import { allowedHostnames, hostGuard, isLoopback, mediaHeaders, originGuard, passcodeGuard, securityHeaders } from './security.js';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 5173;
const HOST = process.env.HOST || '127.0.0.1';
const PASSCODE = process.env.OPENBOARD_PASSCODE || '';
const root = resolveRoot(process.env.OPENBOARD_DIR || process.env.MOODBOARD_DIR || path.join(appDir, 'board'));

// OpenBoard can move and trash files, so it never listens on the network without a passcode.
if (!isLoopback(HOST) && !PASSCODE) {
  console.error(
    `Refusing to listen on ${HOST} without a passcode.\n` +
      'Set OPENBOARD_PASSCODE in .env (see "Hosting" in README.md), or keep HOST=127.0.0.1 and use Tailscale.',
  );
  process.exit(1);
}

const store = new Store(root);
await store.init();

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && res.json(out), next);
const hosts = allowedHostnames({ host: HOST, extra: process.env.OPENBOARD_ALLOWED_HOSTS });

app.use(hostGuard(hosts));
app.use(securityHeaders({ isProd }));
app.use(passcodeGuard(PASSCODE));
app.use('/api', originGuard(hosts), express.json({ limit: '5mb' }));

app.get('/api/state', wrap(() => store.state()));

app.post(
  '/api/upload',
  express.raw({ type: () => true, limit: '200mb' }),
  wrap((req) => {
    const name = decodeURIComponent(req.get('x-filename') || '');
    const tags = (req.get('x-tags') || '').split(',').filter(Boolean);
    return store.upload(name, req.body, tags);
  }),
);

app.patch('/api/items', wrap((req) => store.editItems(req.body)));
app.delete('/api/items', wrap((req) => store.trashItems(req.body)));
app.post('/api/tags', wrap((req) => store.createTag(req.body)));
app.patch('/api/tags/:id', wrap((req) => store.updateTag(req.params.id, req.body)));
app.delete('/api/tags/:id', wrap((req) => store.deleteTag(req.params.id)));
app.post('/api/folders', wrap((req) => store.createFolder(req.body)));
app.patch('/api/folders/:id', wrap((req) => store.updateFolder(req.params.id, req.body)));
app.delete('/api/folders/:id', wrap((req) => store.deleteFolder(req.params.id)));
app.put('/api/canvas/:key', wrap((req) => store.setCanvas(req.params.key, req.body.canvas)));
app.delete('/api/canvas/:key', wrap((req) => store.deleteCanvas(req.params.key)));

// Server-sent events: tell open tabs to refetch when files change on disk.
const clients = new Set();
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  res.write('retry: 2000\n\n');
  clients.add(res);
  req.on('close', () => clients.delete(res));
});
setInterval(() => clients.forEach((c) => c.write(': ping\n\n')), 25000).unref();
store.watch(() => clients.forEach((c) => c.write('event: changed\ndata: {}\n\n')));

// Image URLs carry ?v=<mtime>, so a cached copy is never stale.
const immutable = { maxAge: '1y', immutable: true };
app.use('/files', mediaHeaders, express.static(root, { ...immutable, dotfiles: 'deny', index: false, fallthrough: false }));
app.get(
  '/thumbs/*',
  mediaHeaders,
  wrap(async (req, res) => {
    const id = req.params[0];
    try {
      res.sendFile(await store.thumb(id), { ...immutable, dotfiles: 'allow' });
    } catch (e) {
      if (e.status || e.code === 'ENOENT') throw e;
      res.sendFile(store.safe(id), { ...immutable, dotfiles: 'allow' }); // sharp could not read it; send the original
    }
  }),
);

if (isProd) {
  const dist = path.join(appDir, 'dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root: appDir,
    appType: 'spa',
    server: { middlewareMode: true, hmr: { server } },
  });
  app.use(vite.middlewares);
}

app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || (err.code === 'ENOENT' ? 404 : 500);
  if (status >= 500) console.error(err);
  // Expected errors (bad input, not found) explain themselves; unexpected ones don't leak paths or internals.
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server. Check the terminal for details.' : err.message });
});

server.listen(PORT, HOST, () => {
  console.log(`OpenBoard running at http://${['0.0.0.0', '::'].includes(HOST) ? 'localhost' : HOST}:${PORT}`);
  console.log(`Folder: ${root}`);
  if (PASSCODE) console.log('Passcode protection is on.');
});
